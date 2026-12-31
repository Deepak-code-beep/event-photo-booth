type Level = 'info' | 'warn' | 'error';

function stamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function write(level: Level, scope: string, message: string, detail?: unknown): void {
  const line = `[${stamp()}] ${level.toUpperCase().padEnd(5)} ${scope} :: ${message}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
  if (detail !== undefined) {
    const text = detail instanceof Error ? (detail.stack ?? detail.message) : safeStringify(detail);
    console.log(`    ${text}`);
  }
}

function safeStringify(value: unknown): string {
  try {
    return typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export const logger = {
  info: (scope: string, message: string, detail?: unknown) => write('info', scope, message, detail),
  warn: (scope: string, message: string, detail?: unknown) => write('warn', scope, message, detail),
  error: (scope: string, message: string, detail?: unknown) => write('error', scope, message, detail)
};
