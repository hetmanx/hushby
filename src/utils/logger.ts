/**
 * Structured logging with role-based prefixes.
 * Helps distinguish child vs parent logs when debugging on two devices.
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogPrefix = '[CHILD]' | '[PARENT]' | '[APP]';

function formatMessage(prefix: LogPrefix, tag: string, message: string): string {
  const timestamp = new Date().toISOString().slice(11, 23);
  return `${timestamp} ${prefix} [${tag}] ${message}`;
}

function createLogger(prefix: LogPrefix) {
  return {
    debug(tag: string, message: string, ...args: unknown[]): void {
      if (__DEV__) {
        console.debug(formatMessage(prefix, tag, message), ...args);
      }
    },
    info(tag: string, message: string, ...args: unknown[]): void {
      console.info(formatMessage(prefix, tag, message), ...args);
    },
    warn(tag: string, message: string, ...args: unknown[]): void {
      console.warn(formatMessage(prefix, tag, message), ...args);
    },
    error(tag: string, message: string, ...args: unknown[]): void {
      console.error(formatMessage(prefix, tag, message), ...args);
    },
  };
}

export const childLogger = createLogger('[CHILD]');
export const parentLogger = createLogger('[PARENT]');
export const appLogger = createLogger('[APP]');
