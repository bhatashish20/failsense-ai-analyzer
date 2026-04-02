import chalk from 'chalk';

/**
 * Log categories used across the application.
 */
export enum LogCategory {
  APP = 'APP',
  COGNITO = 'COGNITO',
  CRON = 'CRON',
  JIRA = 'JIRA',
  PSQL = 'PSQL',
  SQS = 'SQS',
}

/**
 * Logs an info message with a white background bracketed category.
 * @param category - The category to display in brackets.
 * @param message - The message to log.
 */
export function logInfo(category: LogCategory, message: string): void {
  const currentTime = new Date().toISOString();
  console.log(
    chalk.bgWhite.black(`[${currentTime}][${category}]`) + ` ${message}`,
  );
}

/**
 * Logs a success message with a green background bracketed category.
 * @param category - The category to display in brackets.
 * @param message - The message to log.
 */
export function logSuccess(category: LogCategory, message: string): void {
  const currentTime = new Date().toISOString();
  console.log(
    chalk.bgGreen.black(`[${currentTime}][${category}]`) + ` ${message}`,
  );
}

/**
 * Logs an error message with a red background bracketed category.
 * @param category - The category to display in brackets.
 * @param message - The message to log.
 */
export function logError(category: LogCategory, message: string): void {
  const currentTime = new Date().toISOString();
  console.log(
    chalk.bgRed.whiteBright(`[${currentTime}][${category}]`) + ` ${message}`,
  );
}
