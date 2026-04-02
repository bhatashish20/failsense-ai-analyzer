/**
 * Extracts the ticket ID from a Jira URL.
 * Example: "https://entrata.atlassian.net/browse/DEV-225758" -> "DEV-225758"
 * @param {string} url - The full Jira URL
 * @returns {string} - The ticket ID (last portion of URL after last slash), or empty string if invalid
 */
export function extractTicketId(url) {
  if (!url || typeof url !== 'string') {
    return '';
  }

  // Remove trailing spaces and get the last portion after the last slash
  const trimmedUrl = url.trim();
  const lastSlashIndex = trimmedUrl.lastIndexOf('/');

  if (lastSlashIndex === -1 || lastSlashIndex === trimmedUrl.length - 1) {
    // No slash found or slash is at the end, return the whole string or empty
    return trimmedUrl || '';
  }

  return trimmedUrl.substring(lastSlashIndex + 1);
}

/**
 * Determines the CSS color class for a task button based on its status.
 * @param {string|null|undefined} status - The task status value
 * @returns {string} - CSS class name: 'status-red', 'status-yellow', 'status-green', or empty string for default
 */
export function getTaskStatusColorClass(status) {
  if (!status || typeof status !== 'string') {
    return ''; // Default styling
  }

  const normalizedStatus = status.trim();

  // Red statuses
  const redStatuses = [
    'New',
    'In Refinement',
    'Ready For Sizing',
    'Ready For Dev',
    'Not Started',
    'Reassigned',
    'Pending Investigation',
    'Investigating',
    'Reopened',
    'Review To Close',
    'Need More Info',
    'Backlog',
    'Assigned',
    'Dev - Prioritized Ready',
    'To Do',
  ];

  // Yellow statuses
  const yellowStatuses = [
    'Dev - In Development',
    'Code Review',
    'In Progress',
    'In Review',
    'UX Review',
    'Waiting For Acceptance',
    'Ready For Main',
    'Design - Blocked',
    'QA Test',
    'Waiting For Approval',
  ];

  // Green statuses
  const greenStatuses = ['Closed', 'Done', 'Resolved', 'Completed', 'Approved'];

  if (redStatuses.includes(normalizedStatus)) {
    return 'status-red';
  }

  if (yellowStatuses.includes(normalizedStatus)) {
    return 'status-yellow';
  }

  if (greenStatuses.includes(normalizedStatus)) {
    return 'status-green';
  }

  // Default styling for unknown statuses
  return '';
}
