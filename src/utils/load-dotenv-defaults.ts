/**
 * Load root `.env`, then optional `.env.jira`.
 * Keys in `.env.jira` only override when the value is non-empty after trim — so a template with
 * `JIRA_API_TOKEN=` does not wipe real credentials from `.env`.
 */
import { config, parse } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

config();
const jiraEnv = resolve(process.cwd(), '.env.jira');
if (existsSync(jiraEnv)) {
  const parsed = parse(readFileSync(jiraEnv, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') continue;
    const t = value.trim();
    if (t !== '') {
      process.env[key] = t;
    }
  }
}
