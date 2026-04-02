import {
  DeleteMessageCommand,
  GetQueueAttributesCommand,
  type Message,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import { Consumer } from 'sqs-consumer';
import { postToSlackDebugChannel } from '../../utils/http-tool.js';
import { isJson } from '../../utils/json-tool.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import { upsertRow } from '../db/queries/ui-test-info-v2.js';

const UI_TEST_INFO_2_QUEUE_URL = process.env.SQS_UI_TEST_INFO_2_QUEUE!;
const AWS_REGION = process.env.AWS_REGION!;
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

// Scaling configuration
const MIN_CONSUMERS = 1;
const MAX_CONSUMERS = 5;
const SCALE_UP_THRESHOLD = 100;
const SCALE_DOWN_THRESHOLD = 10;
const ACTIVE_CHECK_INTERVAL_MS = 5_000; // Check every 5s when active
const IDLE_TIMEOUT_MS = 60_000; // Return to idle after 60s of no messages

interface TestInfoMessage {
  momenticUid: string;
  action: 'create' | 'update';
  testName?: string;
  description?: string;
  suite?: string;
  component?: string;
  product?: string;
  path?: string;
  branch?: string;
  labels?: string[];
  active?: boolean;
}

const sqsClient = new SQSClient({
  region: AWS_REGION,
  // Use explicit credentials if env vars are set (production)
  // Otherwise, use SSO credentials (local development)
  credentials:
    AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: AWS_ACCESS_KEY_ID,
          secretAccessKey: AWS_SECRET_ACCESS_KEY,
          sessionToken: AWS_SESSION_TOKEN,
        }
      : fromSSO(),
});

async function processMessage(
  message: Message,
): Promise<{ success: boolean; message: Message; momenticUid?: string }> {
  try {
    logInfo(
      LogCategory.SQS,
      `Processing message on ${UI_TEST_INFO_2_QUEUE_URL}: ${message.Body}`,
    );

    if (!message.Body || !isJson(message.Body)) {
      logError(
        LogCategory.SQS,
        `Received an invalid UI test info v2 object: '${message.Body}'`,
      );
      postToSlackDebugChannel(
        '[APP] Received an invalid UI test info v2 object!',
      );
      throw new Error('Invalid message format');
    }

    const json: TestInfoMessage = JSON.parse(message.Body);

    if (!json.momenticUid || !json.action) {
      logError(
        LogCategory.SQS,
        `Missing required fields momenticUid or action: '${message.Body}'`,
      );
      postToSlackDebugChannel(
        '[APP] Received an invalid UI test info v2 object!',
      );
      throw new Error('Invalid message format');
    }

    if (json.action === 'create' || json.action === 'update') {
      await upsertRow(message.Body);
    } else {
      logError(
        LogCategory.SQS,
        `Received an invalid CRUD action type for ui-test-info-v2: '${message.Body}'`,
      );
      postToSlackDebugChannel(
        `[APP] Received an invalid CRUD action type for ui-test-info-v2! '${json.action}'`,
      );
      throw new Error(`Invalid action type: ${json.action}`);
    }

    logInfo(
      LogCategory.SQS,
      `Successfully processed message for momenticUid: ${json.momenticUid}`,
    );
    return { success: true, message, momenticUid: json.momenticUid };
  } catch (error) {
    logError(LogCategory.SQS, `Error processing message: ${error}`);
    throw error;
  }
}

async function getQueueDepth(): Promise<number> {
  try {
    const response = await sqsClient.send(
      new GetQueueAttributesCommand({
        QueueUrl: UI_TEST_INFO_2_QUEUE_URL,
        AttributeNames: ['ApproximateNumberOfMessages'],
      }),
    );
    return parseInt(
      response.Attributes?.ApproximateNumberOfMessages || '0',
      10,
    );
  } catch (error) {
    logError(LogCategory.SQS, `Failed to get queue depth: ${error}`);
    return 0;
  }
}

class ConsumerManager {
  private consumers: Consumer[] = [];
  private scaleCheckInterval: NodeJS.Timeout | null = null;
  private lastMessageTime: number = 0;
  private isActiveMode: boolean = false;

  start(): void {
    // Start with minimum consumers - no polling until messages arrive
    for (let i = 0; i < MIN_CONSUMERS; i++) {
      this.addConsumer();
    }

    logInfo(
      LogCategory.SQS,
      `Started ${this.consumers.length} consumer(s) for ${UI_TEST_INFO_2_QUEUE_URL} (idle mode - no polling)`,
    );
  }

  stop(): void {
    this.stopPolling();

    for (const consumer of this.consumers) {
      consumer.stop();
    }
    this.consumers = [];
    logInfo(LogCategory.SQS, 'All consumers stopped');
  }

  // Called by consumers after processing a batch
  onBatchProcessed(batchSize: number): void {
    if (batchSize === 0) return;

    this.lastMessageTime = Date.now();

    // Switch to active mode if not already
    if (!this.isActiveMode) {
      this.isActiveMode = true;
      this.startPolling();
      logInfo(
        LogCategory.SQS,
        'Switched to active mode (fast polling enabled)',
      );
    }

    // Trigger immediate scale check
    this.checkAndScale();
  }

  private startPolling(): void {
    if (this.scaleCheckInterval) return;

    this.scaleCheckInterval = setInterval(
      () => this.checkAndScale(),
      ACTIVE_CHECK_INTERVAL_MS,
    );
  }

  private stopPolling(): void {
    if (this.scaleCheckInterval) {
      clearInterval(this.scaleCheckInterval);
      this.scaleCheckInterval = null;
    }
  }

  private addConsumer(): void {
    if (this.consumers.length >= MAX_CONSUMERS) {
      return;
    }

    const id = this.consumers.length + 1;
    const consumer = this.createConsumer(id);
    consumer.start();
    this.consumers.push(consumer);
    logInfo(
      LogCategory.SQS,
      `[Consumer ${id}] Started. Total consumers: ${this.consumers.length}`,
    );
  }

  private removeConsumer(): void {
    if (this.consumers.length <= MIN_CONSUMERS) {
      return;
    }

    const consumer = this.consumers.pop();
    if (consumer) {
      consumer.stop();
      logInfo(
        LogCategory.SQS,
        `Consumer stopped. Total consumers: ${this.consumers.length}`,
      );
    }
  }

  private async checkAndScale(): Promise<void> {
    const queueDepth = await getQueueDepth();
    const currentCount = this.consumers.length;
    const timeSinceLastMessage = Date.now() - this.lastMessageTime;

    // Check if we should switch back to idle mode
    if (
      this.isActiveMode &&
      timeSinceLastMessage > IDLE_TIMEOUT_MS &&
      queueDepth < SCALE_DOWN_THRESHOLD
    ) {
      this.isActiveMode = false;
      this.stopPolling();

      // Scale down to minimum when going idle
      while (this.consumers.length > MIN_CONSUMERS) {
        this.removeConsumer();
      }

      logInfo(LogCategory.SQS, 'Switched to idle mode (polling stopped)');
      return;
    }

    logInfo(
      LogCategory.SQS,
      `Queue depth: ${queueDepth}, Active consumers: ${currentCount}, Mode: ${this.isActiveMode ? 'active' : 'idle'}`,
    );

    if (queueDepth > SCALE_UP_THRESHOLD && currentCount < MAX_CONSUMERS) {
      this.addConsumer();
      logInfo(
        LogCategory.SQS,
        `Scaled up to ${this.consumers.length} consumers (queue depth: ${queueDepth})`,
      );
    } else if (
      queueDepth < SCALE_DOWN_THRESHOLD &&
      currentCount > MIN_CONSUMERS
    ) {
      this.removeConsumer();
      logInfo(
        LogCategory.SQS,
        `Scaled down to ${this.consumers.length} consumers (queue depth: ${queueDepth})`,
      );
    }
  }

  private createConsumer(id: number): Consumer {
    const consumer = Consumer.create({
      queueUrl: UI_TEST_INFO_2_QUEUE_URL,
      sqs: sqsClient,
      batchSize: 10,
      handleMessageBatch: async (messages: Message[]) => {
        logInfo(
          LogCategory.SQS,
          `[Consumer ${id}] Received ${messages.length} messages`,
        );

        const results = await Promise.allSettled(messages.map(processMessage));

        const successfulMessages = results
          .filter(
            (
              result,
            ): result is PromiseFulfilledResult<{
              success: boolean;
              message: Message;
              momenticUid?: string;
            }> => result.status === 'fulfilled' && result.value.success,
          )
          .map((result) => result.value);

        if (successfulMessages.length > 0) {
          await Promise.all(
            successfulMessages.map(async ({ message, momenticUid }) => {
              await sqsClient.send(
                new DeleteMessageCommand({
                  QueueUrl: UI_TEST_INFO_2_QUEUE_URL,
                  ReceiptHandle: message.ReceiptHandle,
                }),
              );
              logInfo(
                LogCategory.SQS,
                `[Consumer ${id}] Message deleted for momenticUid: ${momenticUid}`,
              );
            }),
          );
        }

        const failedCount = results.filter(
          (r) => r.status === 'rejected',
        ).length;
        if (failedCount > 0) {
          logError(
            LogCategory.SQS,
            `[Consumer ${id}] ${failedCount} message(s) failed processing`,
          );
        }

        logInfo(
          LogCategory.SQS,
          `[Consumer ${id}] Batch complete: ${successfulMessages.length} succeeded, ${failedCount} failed`,
        );

        // Notify manager to check scaling
        this.onBatchProcessed(messages.length);

        return successfulMessages.map((r) => r.message);
      },
    });

    consumer.on('error', (error: Error) => {
      logError(LogCategory.SQS, `[Consumer ${id}] error: ${error.message}`);
      postToSlackDebugChannel(error.message);
    });

    consumer.on('processing_error', (error: Error) => {
      logError(
        LogCategory.SQS,
        `[Consumer ${id}] processing_error: ${error.message}`,
      );
      postToSlackDebugChannel(error.message);
    });

    return consumer;
  }

  getConsumerCount(): number {
    return this.consumers.length;
  }
}

export const uiTestInfoV2Consumer = new ConsumerManager();
