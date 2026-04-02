/**
 * Minimal OpenAI-compatible chat completion client (LiteLLM, OpenAI, etc.).
 */
import axios from 'axios';
import { LogCategory, logError } from '../../utils/log-util.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function chatCompletionJson(
  messages: ChatMessage[],
): Promise<string> {
  const enabled = process.env.LLM_ENABLED === 'true';
  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = process.env.LLM_BASE_URL?.replace(/\/$/, '') || '';
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';
  const timeout = Number(process.env.LLM_TIMEOUT_MS) || 120_000;

  if (!enabled) {
    throw new Error(
      'LLM_ENABLED is not true; enable it in .env to use FailSense AI.',
    );
  }
  if (!apiKey) {
    throw new Error('LLM_API_KEY is not set.');
  }
  if (!baseUrl) {
    throw new Error('LLM_BASE_URL is not set.');
  }

  const url = `${baseUrl}/chat/completions`;

  try {
    const payload: Record<string, unknown> = {
      model,
      messages,
      temperature: 0.2,
    };
    if (process.env.LLM_JSON_RESPONSE_MODE !== 'false') {
      payload.response_format = { type: 'json_object' };
    }

    const { data } = await axios.post(url, payload, {
      timeout,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length === 0) {
      throw new Error('Empty LLM response');
    }
    return content.trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logError(LogCategory.APP, `LLM request failed: ${msg}`);
    throw err;
  }
}

/** Best-effort JSON parse; strips ```json fences if present. */
export function parseLlmJsonObject<T>(raw: string): T {
  let s = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/m.exec(s);
  if (fence) {
    s = fence[1].trim();
  }
  return JSON.parse(s) as T;
}

export function isLlmConfigured(): boolean {
  return (
    process.env.LLM_ENABLED === 'true' &&
    !!process.env.LLM_API_KEY?.trim() &&
    !!process.env.LLM_BASE_URL?.trim()
  );
}
