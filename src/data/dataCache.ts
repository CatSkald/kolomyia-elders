import { config } from "../config";

type CacheEntry = {
  fetchedAt: number;
  rows: unknown;
};

type DataValidator<T> = (data: unknown) => data is T;

const failedUntil = new Map<string, number>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const removeStoredItem = (key: string): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
};

export const getDatasetCacheKey = (
  file: string,
  requiredFields: readonly string[],
): string =>
  `data:v${config.dataSchemaVersion}:${file}:${requiredFields.join("|")}`;

export const readCachedData = <T>(
  key: string,
  isValid: DataValidator<T>,
): T | undefined => {
  if (typeof window === "undefined") return undefined;

  let serialized: string | null;
  try {
    serialized = window.localStorage.getItem(key);
  } catch {
    return undefined;
  }
  if (!serialized) return undefined;

  try {
    const cached: unknown = JSON.parse(serialized);
    const now = Date.now();
    if (
      !isRecord(cached) ||
      typeof cached.fetchedAt !== "number" ||
      !Number.isFinite(cached.fetchedAt) ||
      cached.fetchedAt > now ||
      now - cached.fetchedAt >= config.cacheTtlMs ||
      !isValid(cached.rows)
    ) {
      removeStoredItem(key);
      return undefined;
    }

    return cached.rows;
  } catch {
    removeStoredItem(key);
    return undefined;
  }
};

export const writeCachedData = <T>(
  key: string,
  data: T,
  isValid: DataValidator<T>,
): void => {
  if (typeof window === "undefined" || !isValid(data)) return;

  try {
    const cacheEntry: CacheEntry = { fetchedAt: Date.now(), rows: data };
    window.localStorage.setItem(key, JSON.stringify(cacheEntry));
  } catch {
    return;
  }
};

export const isFailureCoolingDown = (key: string): boolean => {
  const now = Date.now();
  const memoryCooldown = failedUntil.get(key);
  if (memoryCooldown !== undefined) {
    if (memoryCooldown > now) return true;
    failedUntil.delete(key);
  }

  if (typeof window === "undefined") return false;

  let failedAt: string | null;
  try {
    failedAt = window.localStorage.getItem(key);
  } catch {
    return false;
  }
  if (failedAt === null) return false;

  const failedAtTime = Number(failedAt);
  if (
    Number.isFinite(failedAtTime) &&
    now < failedAtTime + config.failureCooldownMs
  ) {
    failedUntil.set(key, failedAtTime + config.failureCooldownMs);
    return true;
  }

  removeStoredItem(key);
  return false;
};

export const rememberFailure = (key: string): void => {
  const failedAt = Date.now();
  failedUntil.set(key, failedAt + config.failureCooldownMs);
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, String(failedAt));
  } catch {
    return;
  }
};

export const clearFailure = (key: string): void => {
  failedUntil.delete(key);
  removeStoredItem(key);
};
