export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

type LogFields = Record<string, unknown>;

const LEVEL_ORDER: Record<LogLevel, number> = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
};

function getConfiguredLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL ?? "INFO").toUpperCase();
  if (raw === "DEBUG" || raw === "INFO" || raw === "WARN" || raw === "ERROR") {
    return raw;
  }
  return "INFO";
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[getConfiguredLevel()];
}

function emit(level: LogLevel, message: string, fields: LogFields = {}): void {
  if (!shouldLog(level)) return;
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    service: process.env.SERVICE_NAME ?? "campusflow-api",
    stage: process.env.STAGE ?? process.env.NODE_ENV ?? "local",
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "ERROR") {
    console.error(line);
    return;
  }
  if (level === "WARN") {
    console.warn(line);
    return;
  }
  console.log(line);
}

export const logger = {
  debug: (message: string, fields?: LogFields) => emit("DEBUG", message, fields),
  info: (message: string, fields?: LogFields) => emit("INFO", message, fields),
  warn: (message: string, fields?: LogFields) => emit("WARN", message, fields),
  error: (message: string, fields?: LogFields) => emit("ERROR", message, fields),
};

export type Logger = typeof logger;
