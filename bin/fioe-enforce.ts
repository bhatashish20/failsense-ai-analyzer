/**
 * Run FIOE locally and print JSON (dry run by default — no Slack/Jira).
 *
 * Usage:
 *   npx tsx bin/fioe-enforce.ts <batch_uid>
 *   npx tsx bin/fioe-enforce.ts <batch_uid> --live
 *
 * Requires .env with DB_* (same as the backend).
 */
import '../src/utils/load-dotenv-defaults.js';
import { runFailureIntelligenceEnforcement } from '../src/backend/services/failure-intelligence-enforcement.js';

const argv = process.argv.slice(2).filter((a) => a.length > 0);
const live = argv.includes('--live');
const posArgs = argv.filter((a) => !a.startsWith('--'));
const batchUid = posArgs[0];

if (!batchUid) {
  console.error(`Usage: npx tsx bin/fioe-enforce.ts <batch_uid> [--live]

  Default: dry run — decisions + slack_preview + jira_dry_run only.
  --live: post Slack and create Jira where rules apply (needs webhooks / Jira env).`);
  process.exit(1);
}

const result = await runFailureIntelligenceEnforcement(batchUid, {
  dryRun: !live,
});
console.log(JSON.stringify(result, null, 2));
