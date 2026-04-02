/**
 * Formats a PostgreSQL interval into a readable duration string
 * @param {string|object} interval - PostgreSQL interval (string or object)
 * @returns {string} - Formatted duration (e.g., "1h 23m 45s")
 */
export const formatDuration = (interval) => {
  if (!interval) return 'N/A';

  try {
    // Convert to string if it's an object
    let intervalStr = interval;
    if (typeof interval === 'object') {
      // PostgreSQL might return interval as an object with properties
      if (
        interval.hours !== undefined ||
        interval.minutes !== undefined ||
        interval.seconds !== undefined
      ) {
        const hours = parseInt(interval.hours || 0, 10);
        const minutes = parseInt(interval.minutes || 0, 10);
        const seconds = parseInt(interval.seconds || 0, 10);

        const parts = [];
        if (hours > 0) parts.push(`${hours}h`);
        if (minutes > 0) parts.push(`${minutes}m`);
        if (seconds > 0) parts.push(`${seconds}s`);

        return parts.length > 0 ? parts.join(' ') : '0s';
      }
      // Try to convert object to string
      intervalStr = interval.toString();
    }

    // Ensure we have a string now
    if (typeof intervalStr !== 'string') {
      intervalStr = String(intervalStr);
    }

    // Handle PostgreSQL interval string format (e.g., "01:23:45.678")
    const timeMatch = intervalStr.match(
      /(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d+))?/,
    );
    if (timeMatch) {
      const hours = parseInt(timeMatch[1], 10);
      const minutes = parseInt(timeMatch[2], 10);
      const seconds = parseInt(timeMatch[3], 10);

      const parts = [];
      if (hours > 0) parts.push(`${hours}h`);
      if (minutes > 0) parts.push(`${minutes}m`);
      if (seconds > 0) parts.push(`${seconds}s`);

      return parts.length > 0 ? parts.join(' ') : '0s';
    }

    // Handle other PostgreSQL interval formats like "1 day 02:30:15"
    const dayMatch = intervalStr.match(
      /(\d+)\s+days?\s+(\d{1,2}):(\d{2}):(\d{2})/,
    );
    if (dayMatch) {
      const days = parseInt(dayMatch[1], 10);
      const hours = parseInt(dayMatch[2], 10);
      const minutes = parseInt(dayMatch[3], 10);
      const seconds = parseInt(dayMatch[4], 10);

      const parts = [];
      if (days > 0) parts.push(`${days}d`);
      if (hours > 0) parts.push(`${hours}h`);
      if (minutes > 0) parts.push(`${minutes}m`);
      if (seconds > 0) parts.push(`${seconds}s`);

      return parts.length > 0 ? parts.join(' ') : '0s';
    }

    // Fallback: return the string as-is
    return intervalStr;
  } catch (error) {
    console.warn('Error formatting duration:', error, 'Input:', interval);
    return 'N/A';
  }
};

export default formatDuration;
