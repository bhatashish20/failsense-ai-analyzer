import { DeleteMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import { Consumer } from 'sqs-consumer';
import { deleteRow, upsertRow } from '../crud/ui-test-info.js';
import { postToSlackDebugChannel } from '../utils/http-tool.js';
import { isJson } from '../utils/json-tool.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

const UI_TEST_INFO_QUEUE_URL = process.env.SQS_UI_TEST_INFO_QUEUE;
const AWS_REGION = process.env.AWS_REGION;
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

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

// UI Test Info Consumer
const uiTestInfoConsumer = Consumer.create({
  queueUrl: UI_TEST_INFO_QUEUE_URL,
  sqs: sqsClient,
  handleMessage: async (message) => {
    logInfo(
      LogCategory.SQS,
      `Received message on ${UI_TEST_INFO_QUEUE_URL}: ` + message.Body,
    );

    try {
      // Validate message format
      if (
        !isJson(message.Body) ||
        !Object.hasOwn(JSON.parse(message.Body), 'testName') ||
        !Object.hasOwn(JSON.parse(message.Body), 'action')
      ) {
        logError(
          LogCategory.SQS,
          `Received an invalid UI test info object: '${message.Body}'`,
        );
        postToSlackDebugChannel(
          `[APP] Received an invalid UI test info object!`,
        );
        throw new Error('Invalid message format');
      }

      const json = JSON.parse(message.Body);

      if (json['action'] === 'create') {
        await upsertRow(message.Body);
      } else if (json['action'] === 'delete') {
        await deleteRow(json['testName']);
      } else if (json['action'] === 'update') {
        await upsertRow(message.Body);
      } else {
        logError(
          LogCategory.SQS,
          `Received an invalid CRUD action type for ui-test-info: '${message.Body}'`,
        );
        postToSlackDebugChannel(
          `[APP] Received an invalid CRUD action type for ui-test-info! '${json['action']}'`,
        );
        throw new Error('Invalid action type');
      }

      logInfo(
        LogCategory.SQS,
        `Successfully processed ${json['action']} for testName: ${json['testName']}`,
      );

      // Manually delete the message from the queue
      await sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: UI_TEST_INFO_QUEUE_URL,
          ReceiptHandle: message.ReceiptHandle,
        }),
      );

      logInfo(
        LogCategory.SQS,
        `Message deleted from queue for testName: ${json['testName']}`,
      );
    } catch (error) {
      logError(LogCategory.SQS, `Error processing message: ${error}`);
      throw error; // Re-throw to let consumer handle it
    }
  },
});

uiTestInfoConsumer.on('started', () => {
  logInfo(LogCategory.SQS, `Listening to ${UI_TEST_INFO_QUEUE_URL}`);
});

uiTestInfoConsumer.on('error', (error) => {
  logError(LogCategory.SQS, `on error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

uiTestInfoConsumer.on('processing_error', (error) => {
  logError(LogCategory.SQS, `on processing_error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

export { uiTestInfoConsumer };
