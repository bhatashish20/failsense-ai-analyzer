/**
 * Shared utilities for building SDET and R&D copy-to-clipboard text
 * used on TAAP UI, ELI+, and API test details pages.
 */

import {
  formatTimestampForDisplayWithZone,
  formatUtcForDisplay,
} from './formatStartTimeWithTimezones';

const TRACE_BASE_URL =
  'https://entrata-taap.s3.us-east-1.amazonaws.com/index.html?zipUrl=https%3A%2F%2Fentrata-taap.s3.us-east-1.amazonaws.com%2F';

const VPN_MESSAGE =
  'Important: Ensure your VPN is connected before accessing the URLs.';

const SEPARATOR = '----';

/**
 * @param {string | null | undefined} timeOfTestRun
 * @param {string | null | undefined} displayTimeZone
 * @returns {string}
 */
function formatApiTestRunForCopy(timeOfTestRun, displayTimeZone) {
  const parts = formatTimestampForDisplayWithZone(
    timeOfTestRun,
    displayTimeZone,
  );
  if (parts.date !== 'N/A' && parts.time !== 'N/A') {
    return `${parts.date} - ${parts.time} ${parts.zoneLabel}`;
  }
  if (parts.date !== 'N/A') return parts.date;
  if (typeof timeOfTestRun === 'string' && timeOfTestRun.trim()) {
    return timeOfTestRun;
  }
  return 'N/A';
}

/**
 * Derives trace viewer URL from momentic_url (S3 path).
 * @param {string | null | undefined} momenticUrl
 * @returns {string} Trace URL or 'N/A'
 */
export function getTraceUrlFromMomenticUrl(momenticUrl) {
  const raw = momenticUrl;
  if (!raw || typeof raw !== 'string') return 'N/A';
  const marker = 's3://entrata-taap/';
  const markerIndex = raw.indexOf(marker);
  if (markerIndex === -1) return 'N/A';
  const remainder = raw.slice(markerIndex + marker.length);
  if (!remainder.startsWith('taap-momentic')) return 'N/A';
  return `${TRACE_BASE_URL}${encodeURIComponent(remainder)}`;
}

/**
 * Formats a timestamp as MM/DD/YYYY in UTC.
 * @param {string | number | Date | null | undefined} value
 * @returns {string}
 */
export function formatMetaDate(value) {
  if (!value) return 'N/A';
  const { date } = formatUtcForDisplay(value);
  return date;
}

/**
 * Formats a timestamp as time HH:MM:SS in UTC.
 * @param {string | number | Date | null | undefined} value
 * @returns {string}
 */
export function formatMetaTime(value) {
  if (!value) return 'N/A';
  const { time } = formatUtcForDisplay(value);
  return time;
}

/**
 * Builds SDET copy text for UI test details (TAAP / ELI+).
 * @param {Object} details - Test details (test_name, start_time, failure_summary, path, etc.)
 * @param {{ taskTitlePrefix: string, typeOfRunDefault: string }} options
 *   - taskTitlePrefix: e.g. 'Fix failing UI 2.0 test' or 'Fix failing ELI+ test'
 *   - typeOfRunDefault: e.g. 'TAAP' or 'ELI+'
 * @returns {string}
 */
export function getUiSdetCopyText(
  details,
  { taskTitlePrefix, typeOfRunDefault },
) {
  const traceUrl = getTraceUrlFromMomenticUrl(details.momentic_url);
  const taskName = `${taskTitlePrefix} - ${details.test_name || 'N/A'}`;
  const dateTimeValue = details.start_time
    ? `${formatMetaDate(details.start_time)} - ${formatMetaTime(details.start_time)} (UTC)`
    : 'N/A';
  const traceUrlLine =
    traceUrl !== 'N/A'
      ? `**Trace URL - [Link](${traceUrl})**`
      : '**Trace URL - N/A**';

  return `${taskName}

**Test Failure Details:**

**Date & Time:** ${dateTimeValue}

**Type of Run:** ${details.type_of_run ?? typeOfRunDefault}

**Environment:** ${details.environment ?? 'N/A'}

**Branch:** ${details.branch ?? 'N/A'}

**Test Name:** ${details.test_name || 'N/A'}

**Description:** ${details.description || 'N/A'}

**Failure Message:**
${details.failure_summary || 'N/A'}

**Root Cause:** ${details.root_cause || 'N/A'}

${traceUrlLine}

**Test path:** ${details.path || 'N/A'}

${SEPARATOR}

${VPN_MESSAGE}`;
}

/**
 * Builds R&D copy text for UI test details (TAAP / ELI+). Same template for both.
 * @param {Object} details - Test details (test_name, start_time, environment, momentic_url for trace)
 * @returns {string}
 */
export function getUiRandDCopyText(details) {
  const testName = details.test_name || 'N/A';
  const environment = details.environment ?? 'N/A';
  const dateTimeValue = details.start_time
    ? `${formatMetaDate(details.start_time)} - ${formatMetaTime(details.start_time)} (UTC)`
    : 'N/A';
  const traceUrl = getTraceUrlFromMomenticUrl(details.momentic_url);
  const traceUrlLine =
    traceUrl !== 'N/A'
      ? `**Trace URL - [Link](${traceUrl})**`
      : '**Trace URL - N/A**';

  return `**Issue Summary:**


**Date & Time:** ${dateTimeValue}

**Environment:** ${environment}

**Cid:**

**Test Name:** ${testName}

${traceUrlLine}

**Steps to reproduce:**

**Actual Result:**

**Expected Result:**

**Additional Details:** NA

Please let us know if additional information is needed.

${SEPARATOR}

${VPN_MESSAGE}`;
}

/**
 * Builds SDET copy text for API test details.
 * @param {Object} details - API test details (test_name, time_of_test_run, failure_message, endpoint, etc.)
 * @param {string | null | undefined} [displayTimeZone] - IANA zone from user preferences
 * @returns {string}
 */
export function getApiSdetCopyText(details, displayTimeZone) {
  const dateTimeValue = formatApiTestRunForCopy(
    details.time_of_test_run,
    displayTimeZone,
  );

  return `Fix failing API test - ${details.test_name || 'N/A'}

**API Test Failure Details:**

**Date & Time:** ${dateTimeValue}

**Environment:** ${details.environment || 'N/A'}

**Type of Run:** ${details.type_of_run || 'N/A'}

**Test Name:** ${details.test_name || 'N/A'}

**Test File:** ${details.test_file_name || 'N/A'}

**Test Level:** ${details.test_level || 'N/A'}

**Test Description:** ${details.test_description || 'N/A'}

**Failure Message:**
${details.failure_message || 'N/A'}

**Root Cause:** ${details.root_cause || 'N/A'}

**Endpoint:** ${details.endpoint || 'N/A'}

**Response Status Code:** ${details.response_status_code ?? 'N/A'}

**Request Payload:**
${details.request_payload || 'None'}

**Response Body:**
${details.response_body || 'None'}`;
}

/**
 * Builds R&D copy text for API test details.
 * @param {Object} details - API test details (test_name, time_of_test_run, environment, endpoint, etc.)
 * @param {string | null | undefined} [displayTimeZone] - IANA zone from user preferences
 * @returns {string}
 */
export function getApiRandDCopyText(details, displayTimeZone) {
  const testName = details.test_name || 'N/A';
  const environment = details.environment || 'N/A';
  const endpoint = details.endpoint || 'N/A';
  const failureMessage = details.failure_message || 'N/A';
  const dateTimeValue = formatApiTestRunForCopy(
    details.time_of_test_run,
    displayTimeZone,
  );

  return `**Issue Summary:**


**Date & Time:** ${dateTimeValue}

**Environment:** ${environment}

**Cid:**

**Test Name:** ${testName}

**API Endpoint:** ${endpoint}

**Failure Message:** ${failureMessage}

**Steps to reproduce:**

**Actual Result:**

**Expected Result:**

**Request Payload:** ${details.request_payload || 'None'}

**Response Body:** ${details.response_body || 'None'}

**Additional Details:** NA

${SEPARATOR}

Please let us know if additional information is needed.`;
}
