export const config = {
  // Increment when cached dataset schemas change.
  dataSchemaVersion: 1,
  data: "aHR0cHM6Ly9zY3JpcHQuZ29vZ2xlLmNvbS9tYWNyb3Mvcy9BS2Z5Y2J5Y0J0bl9oak1NbWNMMnctbWFMbDc1U21XQmlTOGFraXE4RUpUUGpiZUhPX3lZOFU3ZnA5c180Nnp6aFRUWEpTa2huQS9leGVj",
  cacheTtlMs: 12 * 60 * 60 * 1000, // 12h
  failureCooldownMs: 15 * 60 * 1000, // 15m
  timeoutMs: 30 * 1000, // 30s
} as const;
