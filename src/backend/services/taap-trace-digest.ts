/**
 * Resolves Momentic / TAAP trace ZIP URLs and extracts a text digest from Playwright trace.trace (NDJSON)
 * for FailSense TAAP agent prompts. Matches the same S3 layout as the UI "Open Trace" viewer.
 */
import { strFromU8, unzipSync } from 'fflate';

const TAAP_S3_ORIGIN = 'https://entrata-taap.s3.us-east-1.amazonaws.com/';
const MOMENTIC_S3_MARKER = 's3://entrata-taap/';

export function isFailSenseTraceFetchEnabled(): boolean {
  const v = process.env.FAILSENSE_TRACE_FETCH?.trim().toLowerCase();
  if (v === 'false' || v === '0' || v === 'no') return false;
  return true;
}

function traceFetchTimeoutMs(): number {
  const n = Number(process.env.FAILSENSE_TRACE_TIMEOUT_MS ?? '15000');
  return Number.isFinite(n) && n >= 3000 && n <= 120_000 ? n : 15_000;
}

function traceMaxZipBytes(): number {
  const mb = Number(process.env.FAILSENSE_TRACE_MAX_ZIP_MB ?? '48');
  const m = Number.isFinite(mb) && mb > 0 && mb <= 128 ? mb : 48;
  return Math.floor(m * 1024 * 1024);
}

/**
 * HTTP URL to the trace ZIP (same encoding as ui-test-results-v2 / TestDetails trace viewer).
 */
export function resolveTaapTraceZipHttpUrl(
  momenticUrl: string | null | undefined,
  traceUrlDb: string | null | undefined,
): string | null {
  if (momenticUrl && typeof momenticUrl === 'string') {
    const i = momenticUrl.indexOf(MOMENTIC_S3_MARKER);
    if (i !== -1) {
      const remainder = momenticUrl.slice(i + MOMENTIC_S3_MARKER.length);
      if (remainder.startsWith('taap-momentic')) {
        return `${TAAP_S3_ORIGIN}${encodeURIComponent(remainder)}`;
      }
    }
  }
  if (traceUrlDb && typeof traceUrlDb === 'string') {
    const t = traceUrlDb.trim();
    if (!t.startsWith('http')) return null;
    try {
      const u = new URL(t);
      const zip = u.searchParams.get('zipUrl');
      if (zip) return zip;
    } catch {
      /* ignore */
    }
    if (
      t.includes('.amazonaws.com') &&
      (t.includes('.zip') || t.includes('zipUrl'))
    ) {
      return t;
    }
  }
  return null;
}

function pickTraceNdjsonFromZip(
  files: Record<string, Uint8Array>,
): string | null {
  const keys = Object.keys(files);
  const exact = keys.find(
    (k) => k === 'trace.trace' || k.endsWith('/trace.trace'),
  );
  if (exact) return strFromU8(files[exact]);
  const anyTrace = keys.find(
    (k) => k.endsWith('.trace') && !k.endsWith('.network'),
  );
  if (anyTrace) return strFromU8(files[anyTrace]);
  return null;
}

/** Turn Playwright trace NDJSON into a compact string for the LLM. */
export function digestPlaywrightTraceNdjson(
  ndjson: string,
  maxLen: number,
): string {
  const lines = ndjson.split('\n');
  const errors: string[] = [];
  const consoles: string[] = [];
  const logs: string[] = [];
  const actions: string[] = [];
  let lineBudget = 12_000;
  for (const line of lines) {
    if (lineBudget <= 0) break;
    lineBudget -= line.length + 1;
    let ev: unknown;
    try {
      ev = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (!ev || typeof ev !== 'object') continue;
    const o = ev as Record<string, unknown>;
    const type = o.type;
    if (type === 'after' && o.error != null) {
      const err = o.error;
      const errStr =
        typeof err === 'string' ? err : JSON.stringify(err).slice(0, 520);
      errors.push(`action error: ${errStr}`);
    }
    if (type === 'console') {
      const mt = String(o.messageType ?? '');
      if (mt === 'error' || mt === 'warning') {
        consoles.push(`console.${mt}: ${String(o.text ?? '').slice(0, 380)}`);
      }
    }
    if (type === 'event' && o.method === 'pageError') {
      const params = o.params as Record<string, unknown> | undefined;
      const pe = params?.error as Record<string, unknown> | undefined;
      const msg =
        pe && typeof pe.message === 'string'
          ? pe.message
          : JSON.stringify(params?.error ?? '').slice(0, 420);
      if (msg) errors.push(`pageError: ${msg}`);
    }
    if (type === 'before' && typeof o.title === 'string') {
      const cls = String(o.class ?? '');
      const method = String(o.method ?? '');
      actions.push(`${cls}.${method} — ${o.title.slice(0, 140)}`);
    }
    if (type === 'log' && typeof o.message === 'string') {
      logs.push(String(o.message).slice(0, 220));
    }
  }
  const tail = actions.slice(-14);
  const parts = [
    errors.length
      ? `Trace errors (${errors.length}):\n${errors.slice(-10).join('\n')}`
      : '',
    consoles.length
      ? `Trace console (${consoles.length}):\n${consoles.slice(-8).join('\n')}`
      : '',
    logs.length ? `Trace API logs:\n${logs.slice(-6).join('\n')}` : '',
    tail.length ? `Recent trace actions (tail):\n${tail.join('\n')}` : '',
  ].filter(Boolean);
  const out = parts.join('\n\n').trim();
  if (!out) return '';
  return out.length <= maxLen
    ? out
    : `${out.slice(0, maxLen - 20)}\n…(truncated)`;
}

/**
 * Download trace ZIP, unzip, parse trace.trace NDJSON, return digest text (or empty string).
 */
export async function fetchTaapPlaywrightTraceDigest(
  zipHttpUrl: string,
): Promise<string> {
  const maxB = traceMaxZipBytes();
  const timeoutMs = traceFetchTimeoutMs();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(zipHttpUrl, {
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const cl = res.headers.get('content-length');
    if (cl && Number(cl) > maxB) return '';
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxB) return '';
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(new Uint8Array(buf), { filter: () => true });
    } catch {
      return '';
    }
    let ndjson = pickTraceNdjsonFromZip(files);
    if (!ndjson) return '';
    const maxTraceChars = 2_000_000;
    if (ndjson.length > maxTraceChars) {
      ndjson = ndjson.slice(-maxTraceChars);
    }
    const maxDigest = 4200;
    return digestPlaywrightTraceNdjson(ndjson, maxDigest);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}
