import axios from 'axios';
import {
  getDistinctAPITasksForMostRecentRun,
  updateAPITestTaskStatusesForBatchTime,
} from '../../crud/api-test-results.js';
import {
  getDistinctUITasksForMostRecentRun,
  updateUITestTaskStatusesForBatchTime,
} from '../../crud/ui-test-results.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';

const POLL_INTERVAL_MS = 600000;
const REQUEST_TIMEOUT_MS = 15000;
const SYNC_ENABLED = 'true';
const JIRA_API_EMAIL = 'zhansen@entrata.com';
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;
const JIRA_BULKFETCH_ENDPOINT =
  'https://entrata.atlassian.net/rest/api/3/issue/bulkfetch';
const BATCH_SIZE = 100; // Maximum issues per bulkfetch request

let intervalId;
let isRunning = false;
let hasLoggedMissingCredentials = false;

/**
 * Extract JIRA issue key from a full URL or return the key if already extracted.
 * Handles patterns like:
 * - https://entrata.atlassian.net/browse/SDET-123 -> SDET-123
 * - https://entrata.atlassian.net/issue/SDET-123 -> SDET-123
 * - SDET-123 -> SDET-123
 * @param {string} taskUrl - Full URL or issue key
 * @returns {string|null} - Extracted issue key or null if invalid
 */
function extractJiraIssueKey(taskUrl) {
  if (!taskUrl || typeof taskUrl !== 'string') {
    return null;
  }

  const trimmed = taskUrl.trim();
  if (!trimmed) {
    return null;
  }

  // If it's already just a key (matches pattern like SDET-123, RANDD-456, etc.)
  const keyPattern = /^[A-Z]+-\d+$/;
  if (keyPattern.test(trimmed)) {
    return trimmed;
  }

  // Extract from URL patterns
  // Match /browse/KEY or /issue/KEY
  const urlPattern = /\/(?:browse|issue)\/([A-Z]+-\d+)/i;
  const match = trimmed.match(urlPattern);
  if (match && match[1]) {
    return match[1];
  }

  // Try to find any pattern that looks like an issue key in the URL
  const keyInUrlPattern = /([A-Z]+-\d+)/i;
  const urlMatch = trimmed.match(keyInUrlPattern);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  return null;
}

/**
 * Split array into batches of specified size.
 * @param {Array} array - Array to split
 * @param {number} batchSize - Size of each batch
 * @returns {Array<Array>} - Array of batches
 */
function chunkArray(array, batchSize) {
  const batches = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

/**
 * Fetch JIRA statuses using the bulkfetch API with batching support.
 * @param {string[]} sdetTasks - Array of SDET task URLs/keys
 * @param {string[]} randdTasks - Array of R&D task URLs/keys
 * @returns {Promise<{sdetStatuses: Map<string, string|null>, randdStatuses: Map<string, string|null>}>}
 */
async function fetchJiraStatuses({ sdetTasks, randdTasks }) {
  // Check for credentials
  if (!JIRA_API_EMAIL || !JIRA_API_TOKEN) {
    if (!hasLoggedMissingCredentials) {
      logInfo(
        LogCategory.JIRA,
        `Missing JIRA_API_EMAIL or JIRA_API_TOKEN; skipping task status sync.`,
      );
      hasLoggedMissingCredentials = true;
    }
    return { sdetStatuses: new Map(), randdStatuses: new Map() };
  }

  if (sdetTasks.length === 0 && randdTasks.length === 0) {
    return { sdetStatuses: new Map(), randdStatuses: new Map() };
  }

  // Create mapping from issue key to original task URL
  const sdetKeyToUrl = new Map();
  const randdKeyToUrl = new Map();
  const sdetIssueKeys = [];
  const randdIssueKeys = [];

  // Extract issue keys from SDET tasks
  for (const taskUrl of sdetTasks) {
    const key = extractJiraIssueKey(taskUrl);
    if (key) {
      sdetKeyToUrl.set(key, taskUrl);
      sdetIssueKeys.push(key);
    }
  }

  // Extract issue keys from R&D tasks
  for (const taskUrl of randdTasks) {
    const key = extractJiraIssueKey(taskUrl);
    if (key) {
      randdKeyToUrl.set(key, taskUrl);
      randdIssueKeys.push(key);
    }
  }

  // Combine all issue keys for batching
  const allIssueKeys = [...sdetIssueKeys, ...randdIssueKeys];

  if (allIssueKeys.length === 0) {
    return { sdetStatuses: new Map(), randdStatuses: new Map() };
  }

  // Create Basic Auth header
  const auth = Buffer.from(`${JIRA_API_EMAIL}:${JIRA_API_TOKEN}`).toString(
    'base64',
  );
  const headers = {
    Authorization: `Basic ${auth}`,
    'Content-Type': 'application/json',
  };

  // Split into batches
  const batches = chunkArray(allIssueKeys, BATCH_SIZE);
  const totalBatches = batches.length;

  // Aggregate statuses from all batches
  const sdetStatuses = new Map();
  const randdStatuses = new Map();

  try {
    // Process batches sequentially
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const batchNum = i + 1;

      logInfo(
        LogCategory.JIRA,
        `Processing batch ${batchNum}/${totalBatches} (${batch.length} issues)`,
      );

      try {
        const { data } = await axios.post(
          JIRA_BULKFETCH_ENDPOINT,
          {
            issueIdsOrKeys: batch,
            fields: ['status'],
          },
          {
            headers,
            timeout: REQUEST_TIMEOUT_MS,
          },
        );

        // Parse response: issues[i].fields.status.name
        if (data?.issues && Array.isArray(data.issues)) {
          for (const issue of data.issues) {
            const issueKey = issue.key;
            const statusName = issue?.fields?.status?.name ?? null;

            // Map back to original URL based on which map contains the key
            if (sdetKeyToUrl.has(issueKey)) {
              const originalUrl = sdetKeyToUrl.get(issueKey);
              sdetStatuses.set(originalUrl, statusName);
            } else if (randdKeyToUrl.has(issueKey)) {
              const originalUrl = randdKeyToUrl.get(issueKey);
              randdStatuses.set(originalUrl, statusName);
            }
          }
        }
      } catch (error) {
        logError(
          LogCategory.JIRA,
          `Failed to fetch batch ${batchNum}/${totalBatches}: ${error?.message ?? error}`,
        );
        // Continue with next batch even if one fails
      }
    }

    // Log summary
    const totalFetched = sdetStatuses.size + randdStatuses.size;
    logInfo(
      LogCategory.JIRA,
      `Fetched statuses for ${totalFetched} issues (${sdetStatuses.size} SDET, ${randdStatuses.size} R&D)`,
    );

    return { sdetStatuses, randdStatuses };
  } catch (error) {
    logError(
      LogCategory.JIRA,
      `Failed to fetch task statuses: ${error?.message ?? error}`,
    );
    return { sdetStatuses: new Map(), randdStatuses: new Map() };
  }
}

/**
 * Load Taap UI / ELI+ task sync helpers from backend (optional; may be unavailable if backend is not built).
 * Tries .js first (production compiled), then .ts (dev with tsx).
 * @returns {Promise<{getDistinctUiTestsTasksForMostRecentRun: function, updateUiTestsTaskStatusesForBatchUid: function}|null>}
 */
async function loadUiTestsV2Sync() {
  for (const ext of ['js', 'ts']) {
    try {
      const mod = await import(
        `../../backend/db/queries/ui-test-results-v2.${ext}`
      );
      return mod;
    } catch (_) {
      /* try next extension or path */
    }
  }
  return null;
}

/** type_of_run for Taap UI and ELI+ (must match frontend TestRunsTable and backend UI_TESTS_TYPE_OF_RUN). */
const UI_TESTS_TYPE_OF_RUN = { TAAP: 'entrata', ELI_PLUS: 'eli+' };

async function runSync() {
  if (!SYNC_ENABLED) {
    return;
  }
  if (isRunning) {
    logInfo(
      LogCategory.JIRA,
      `Previous task status sync still running; skipping this interval.`,
    );
    return;
  }

  isRunning = true;

  try {
    const [uiData, apiData, uiTestsV2Module] = await Promise.all([
      getDistinctUITasksForMostRecentRun(),
      getDistinctAPITasksForMostRecentRun(),
      loadUiTestsV2Sync(),
    ]);

    let taapData = { sdetTasks: [], randdTasks: [], batchUid: null };
    let eliPlusData = { sdetTasks: [], randdTasks: [], batchUid: null };
    if (uiTestsV2Module?.getDistinctUiTestsTasksForMostRecentRun) {
      try {
        taapData =
          await uiTestsV2Module.getDistinctUiTestsTasksForMostRecentRun(
            UI_TESTS_TYPE_OF_RUN.TAAP,
          );
        eliPlusData =
          await uiTestsV2Module.getDistinctUiTestsTasksForMostRecentRun(
            UI_TESTS_TYPE_OF_RUN.ELI_PLUS,
          );
      } catch (err) {
        logError(
          LogCategory.JIRA,
          `ui_tests task fetch failed: ${err?.message ?? err}`,
        );
      }
    }

    const sdetTasks = [
      ...new Set([
        ...uiData.sdetTasks,
        ...apiData.sdetTasks,
        ...taapData.sdetTasks,
        ...eliPlusData.sdetTasks,
      ]),
    ];
    const randdTasks = [
      ...new Set([
        ...uiData.randdTasks,
        ...apiData.randdTasks,
        ...taapData.randdTasks,
        ...eliPlusData.randdTasks,
      ]),
    ];

    const hasAnyRun =
      uiData.batchTime ||
      apiData.batchTime ||
      taapData.batchUid ||
      eliPlusData.batchUid;
    if (!hasAnyRun) {
      logInfo(
        LogCategory.JIRA,
        `No test runs found (UI, API, Taap UI, or ELI+); skipping task status sync.`,
      );
      return;
    }

    if (sdetTasks.length === 0 && randdTasks.length === 0) {
      logInfo(
        LogCategory.JIRA,
        `No tasks found for most recent runs; skipping task status sync.`,
      );
      return;
    }

    logInfo(
      LogCategory.JIRA,
      `Fetching statuses for UI, API, Taap UI, ELI+ (${sdetTasks.length} SDET, ${randdTasks.length} R&D tasks)`,
    );
    const statuses = await fetchJiraStatuses({ sdetTasks, randdTasks });

    const updates = [];
    if (uiData.batchTime) {
      updates.push(
        updateUITestTaskStatusesForBatchTime(statuses, uiData.batchTime).then(
          () => 'UI',
        ),
      );
    }
    if (apiData.batchTime) {
      updates.push(
        updateAPITestTaskStatusesForBatchTime(statuses, apiData.batchTime).then(
          () => 'API',
        ),
      );
    }
    if (
      taapData.batchUid &&
      uiTestsV2Module?.updateUiTestsTaskStatusesForBatchUid
    ) {
      updates.push(
        uiTestsV2Module
          .updateUiTestsTaskStatusesForBatchUid(statuses, taapData.batchUid)
          .then(() => 'Taap UI'),
      );
    }
    if (
      eliPlusData.batchUid &&
      uiTestsV2Module?.updateUiTestsTaskStatusesForBatchUid
    ) {
      updates.push(
        uiTestsV2Module
          .updateUiTestsTaskStatusesForBatchUid(statuses, eliPlusData.batchUid)
          .then(() => 'ELI+'),
      );
    }

    await Promise.all(updates);
    logInfo(
      LogCategory.JIRA,
      `Task status sync completed successfully (UI, API, Taap UI, ELI+).`,
    );
  } catch (error) {
    logError(
      LogCategory.JIRA,
      `Task status sync failed: ${error?.message ?? error}`,
    );
  } finally {
    isRunning = false;
  }
}

export function startTaskStatusSync() {
  if (!SYNC_ENABLED) {
    logInfo(
      LogCategory.JIRA,
      `Task status sync disabled via JIRA_STATUS_SYNC_ENABLED.`,
    );
    return;
  }

  if (intervalId) {
    return;
  }

  logInfo(
    LogCategory.JIRA,
    `Starting task status sync (interval: ${POLL_INTERVAL_MS / 1000}s, syncing UI, API, Taap UI, and ELI+ most recent runs).`,
  );

  runSync().catch((error) => {
    logError(
      LogCategory.JIRA,
      `Initial task status sync failed: ${error?.message ?? error}`,
    );
  });

  intervalId = setInterval(() => {
    runSync().catch((error) => {
      logError(
        LogCategory.JIRA,
        `Task status sync failed: ${error?.message ?? error}`,
      );
    });
  }, POLL_INTERVAL_MS);

  if (typeof intervalId.unref === 'function') {
    intervalId.unref();
  }
}

export function stopTaskStatusSync() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = undefined;
  }
}
