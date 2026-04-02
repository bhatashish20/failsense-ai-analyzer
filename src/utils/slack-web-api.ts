import axios from 'axios';

export type SlackChatPostResult =
  | { ok: true; ts: string }
  | { ok: false; error: string };

/**
 * Slack Web API: chat.postMessage (supports threading via thread_ts).
 * Requires a bot token with chat:write.
 */
export async function slackChatPostMessage(params: {
  token: string;
  channel: string;
  text: string;
  blocks?: Record<string, unknown>[];
  thread_ts?: string;
}): Promise<SlackChatPostResult> {
  const body: Record<string, unknown> = {
    channel: params.channel,
    text: params.text,
  };
  if (params.blocks?.length) body.blocks = params.blocks;
  if (params.thread_ts) body.thread_ts = params.thread_ts;

  const { data } = await axios.post<{
    ok?: boolean;
    ts?: string;
    error?: string;
  }>('https://slack.com/api/chat.postMessage', body, {
    headers: {
      Authorization: `Bearer ${params.token}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    timeout: 20000,
    validateStatus: () => true,
  });

  if (data?.ok === true && typeof data.ts === 'string') {
    return { ok: true, ts: data.ts };
  }
  return {
    ok: false,
    error:
      typeof data?.error === 'string' ?
        data.error
      : `HTTP ${data == null ? '?' : 'slack response'}`,
  };
}
