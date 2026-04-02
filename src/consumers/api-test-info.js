import { DeleteMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import { Consumer } from 'sqs-consumer';
import { deleteRow, upsertRow } from '../crud/api-test-info.js';
import { postToSlackDebugChannel } from '../utils/http-tool.js';
import { isJson } from '../utils/json-tool.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

const API_TEST_INFO_QUEUE_URL = process.env.SQS_API_TEST_INFO_QUEUE;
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

// API Test Info Consumer
const apiTestInfoConsumer = Consumer.create({
  queueUrl: API_TEST_INFO_QUEUE_URL,
  sqs: sqsClient,
  handleMessage: async (message) => {
    logInfo(
      LogCategory.SQS,
      `Received message on ${API_TEST_INFO_QUEUE_URL}: ` + message.Body,
    );

    try {
      // Validate message format
      if (
        !isJson(message.Body) ||
        !Object.hasOwn(JSON.parse(message.Body), 'test_name') ||
        !Object.hasOwn(JSON.parse(message.Body), 'action')
      ) {
        logError(
          LogCategory.SQS,
          `Received an invalid API test info object: '${message.Body}'`,
        );
        postToSlackDebugChannel(
          `[APP] Received an invalid API test info object!`,
        );
        throw new Error('Invalid message format');
      }

      const json = JSON.parse(message.Body);

      if (json['action'] === 'create') {
        await upsertRow(message.Body);
      } else if (json['action'] === 'delete') {
        await deleteRow(json['test_name']);
      } else if (json['action'] === 'update') {
        await upsertRow(message.Body);
      } else {
        logError(
          LogCategory.SQS,
          `Received an invalid CRUD action type for api-test-info: '${message.Body}'`,
        );
        postToSlackDebugChannel(
          `[APP] Received an invalid CRUD action type for api-test-info! '${json['action']}'`,
        );
        throw new Error('Invalid action type');
      }

      logInfo(
        LogCategory.SQS,
        `Successfully processed ${json['action']} for test_name: ${json['test_name']}`,
      );

      // Manually delete the message from the queue
      await sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: API_TEST_INFO_QUEUE_URL,
          ReceiptHandle: message.ReceiptHandle,
        }),
      );

      logInfo(
        LogCategory.SQS,
        `Message deleted from queue for test_name: ${json['test_name']}`,
      );
    } catch (error) {
      logError(LogCategory.SQS, `Error processing message: ${error}`);
      throw error; // Re-throw to let consumer handle it
    }
  },
});

apiTestInfoConsumer.on('started', () => {
  logInfo(LogCategory.SQS, `Listening to ${API_TEST_INFO_QUEUE_URL}`);
});

apiTestInfoConsumer.on('error', (error) => {
  logError(LogCategory.SQS, `on error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

apiTestInfoConsumer.on('processing_error', (error) => {
  logError(LogCategory.SQS, `on processing_error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

export { apiTestInfoConsumer };
