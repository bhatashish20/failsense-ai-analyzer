import axios from 'axios';
import { Colors } from './colors.js';

/**
 * Posts the given message to the #sdet-debug Slack channel.
 * @param {*} message the text which is posted to Slack.
 */
export async function postToSlackDebugChannel(message) {
  try {
    await axios
      .post(
        process.env.DEBUG_CHANNEL_WEBHOOK_URL,
        { text: `[sdet-analytics] ${message}` },
        { timeout: 5000 },
      )
      .catch((err) => {
        throw err;
      });

    console.log(
      ` ${Colors.Purple}[SLACK]${Colors.Reset} Posted '${message}' to #sdet-debug`,
    );
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[SLACK]${Colors.Reset} ${Colors.Red}Failed to post${Colors.Reset} '${message}' to #sdet-debug`,
    );
    console.error(error);
  }
}

/**
 * Posts the given message to the test results Slack channel.
 * Uses TEST_RESULTS_CHANNEL_WEBHOOK_URL. No console output.
 * @param {*} message the text which is posted to Slack.
 */
export async function postToSlackTestResults(message) {
  try {
    await axios
      .post(
        process.env.TEST_RESULTS_CHANNEL_WEBHOOK_URL,
        { text: `[sdet-analytics] ${message}` },
        { timeout: 5000 },
      )
      .catch((err) => {
        throw err;
      });

    console.log(
      ` ${Colors.Purple}[SLACK]${Colors.Reset} Posted '${message}' to #sdet-test-results`,
    );
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[SLACK]${Colors.Reset} ${Colors.Red}Failed to post${Colors.Reset} '${message}' to #sdet-test-results`,
    );
    console.error(error);
  }
}

/**
 * Post to an arbitrary Slack Incoming Webhook URL (no channel prefix).
 * @param {string} webhookUrl Full https://hooks.slack.com/services/... URL
 * @param {string} text Message body (Slack may render *bold* as mrkdwn in some configs)
 */
export async function postSlackIncomingWebhook(webhookUrl, text) {
  const url = typeof webhookUrl === 'string' ? webhookUrl.trim() : '';
  if (!url) {
    throw new Error('Slack webhook URL is empty');
  }
  await axios.post(url, { text }, { timeout: 5000 });
}

/**
 * Post Block Kit + optional text fallback to an Incoming Webhook (Slack API shape).
 * @param {string} webhookUrl
 * @param {{ text?: string, blocks?: unknown[] }} body
 */
export async function postSlackIncomingWebhookJson(webhookUrl, body) {
  const url = typeof webhookUrl === 'string' ? webhookUrl.trim() : '';
  if (!url) {
    throw new Error('Slack webhook URL is empty');
  }
  const payload =
    body.text || !body.blocks?.length ?
      { ...body }
    : {
        ...body,
        text: 'FailSense Agent notification',
      };
  await axios.post(url, payload, { timeout: 5000 });
}
