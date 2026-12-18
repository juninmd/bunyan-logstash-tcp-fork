/**
 * Helper to get the timestamp from the entry.
 *
 * @param time The time field from the entry.
 * @returns The ISO string timestamp.
 */
export function getTimestamp(time: unknown): string {
  // Use optional chaining and nullish coalescing for modern syntax
  const date = time instanceof Date ? time : typeof time === 'string' ? new Date(time) : undefined;
  // Nullish coalescing: default to now if date is null/undefined or invalid
  const valid = date && !Number.isNaN(date.getTime()) ? date : new Date();
  return valid.toISOString();
}

export const levels = new Map<number, string>([
  [10, 'trace'],
  [20, 'debug'],
  [30, 'info'],
  [40, 'warn'],
  [50, 'error'],
  [60, 'fatal']
]);

// Keys that are manually constructed in the msg object and should be skipped
// in the generic copy loop, and sensitive data to redact.
export const IGNORED_KEYS: Record<string, boolean> = {
  msg: true,
  time: true,
  v: true,
  level: true,
  pid: true,
  password: true,
  token: true,
  secret: true,
};

/**
 * Redacts sensitive keys (e.g., password, token) in a log entry.
 * @param rec The raw parsed JSON or object entry.
 * @returns A new object with sensitive data redacted.
 */
export function redactLog(rec: Record<string, unknown>): Record<string, unknown> {
  const redacted: Record<string, unknown> = { ...rec };
  for (const key in redacted) {
    if (IGNORED_KEYS[key] && typeof redacted[key] === 'string') {
      redacted[key] = '[REDACTED]';
    } else if (IGNORED_KEYS[key] && typeof redacted[key] === 'object' && redacted[key] !== null) {
      // Recursively redact nested objects, though for this scope, shallow redaction is sufficient
      (redacted[key] as Record<string, unknown>) = redactLog(redacted[key] as Record<string, unknown>);
    }
  }
  return redacted;
}

/**
 * Formats a raw log record into a Logstash-compatible object.
 *
 * @param rec The raw parsed JSON or object entry.
 * @param tags The tags to attach to the log.
 * @param source The source server and app name.
 * @param pid The process ID.
 * @param type Optional log type.
 * @returns The formatted log message.
 */
export function formatMessage(
  rec: Record<string, unknown>,
  tags: string[],
  source: string,
  pid: number,
  type?: string
): Record<string, unknown> {
  // Apply redaction before formatting
  const redactedRec = redactLog(rec);
  
  const level = redactedRec.level as number | string | undefined;
  const resolvedLevel =
    typeof level === 'number' && levels.has(level) ? levels.get(level) : level;

  // Use object spread and conditional property
  const msg: Record<string, unknown> = {
    '@timestamp': getTimestamp(redactedRec.time),
    message: redactedRec.msg,
    tags,
    source,
    level: resolvedLevel ?? redactedRec.level,
    pid,
    // Only add type if provided
    ...(typeof type === 'string' && { type })
  };

  // Use for...of with Object.entries for modern iteration
  for (const [key, value] of Object.entries(redactedRec)) {
    if (!IGNORED_KEYS[key]) {
      msg[key] = value;
    }
  }

  return msg;
}
