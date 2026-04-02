import { DeleteMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import { Consumer } from 'sqs-consumer';
import {
  checkForDuplicateFailure,
  insertAPITestResult,
} from '../crud/api-test-results.js';
import { postToSlackDebugChannel } from '../utils/http-tool.js';
import { isJson } from '../utils/json-tool.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

const API_TEST_RESULTS_QUEUE_URL = process.env.SQS_API_TEST_RESULTS_QUEUE;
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

// API Test Results Consumer
const apiTestResultsConsumer = Consumer.create({
  queueUrl: API_TEST_RESULTS_QUEUE_URL,
  sqs: sqsClient,
  handleMessage: async (message) => {
    logInfo(
      LogCategory.SQS,
      `Received message on ${API_TEST_RESULTS_QUEUE_URL}: ` + message.Body,
    );

    try {
      // Validate message format
      if (
        !isJson(message.Body) ||
        !Object.hasOwn(JSON.parse(message.Body), 'testName') ||
        !Object.hasOwn(JSON.parse(message.Body), 'requestPayload')
      ) {
        logError(
          LogCategory.SQS,
          `Received an invalid API test result object: '${message.Body}'`,
        );
        postToSlackDebugChannel(
          `[APP] Received an invalid API test result object!`,
        );
        throw new Error('Invalid message format');
      }

      const resultJson = JSON.parse(message.Body);

      // Post to the DB
      await insertAPITestResult(message.Body);

      // If failed final attempt, try to copy metadata from previous duplicate failure
      if (!resultJson.passed && resultJson.finalAttempt) {
        await checkForDuplicateFailure(message.Body);
      }

      logInfo(
        LogCategory.SQS,
        `Successfully processed test result for testName: ${resultJson['testName']}`,
      );

      // Manually delete the message from the queue
      await sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: API_TEST_RESULTS_QUEUE_URL,
          ReceiptHandle: message.ReceiptHandle,
        }),
      );

      logInfo(
        LogCategory.SQS,
        `Message deleted from queue for testName: ${resultJson['testName']}`,
      );
    } catch (error) {
      logError(LogCategory.SQS, `Error processing message: ${error}`);
      throw error; // Re-throw to let consumer handle it
    }
  },
});

apiTestResultsConsumer.on('started', () => {
  logInfo(LogCategory.SQS, `Listening to ${API_TEST_RESULTS_QUEUE_URL}`);
});

apiTestResultsConsumer.on('error', (error) => {
  logError(LogCategory.SQS, `on error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

apiTestResultsConsumer.on('processing_error', (error) => {
  logError(LogCategory.SQS, `on processing_error: ${error.message}`);
  postToSlackDebugChannel(error.message);
});

export { apiTestResultsConsumer };
