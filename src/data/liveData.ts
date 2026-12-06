import { config } from "../config";
import { applyLiveData } from "../utils";
import buildings from "./buildings.json";
import {
  clearFailure,
  getDatasetCacheKey,
  isFailureCoolingDown,
  readCachedData,
  rememberFailure,
  writeCachedData,
} from "./dataCache";
import { dataRows } from "./dataRows";
import lostBuildings from "./lost-buildings.json";
import monuments from "./monuments.json";
import sources from "./sources.json";
import { updatedOn as fallbackUpdatedOn } from "./updatedOn";
import vocabulary from "./vocabulary.json";

const liveDataRequests = new Map<string, Promise<void>>();
const datasetRequests = new Map<string, Promise<unknown[]>>();

type JsonRecord = Record<string, unknown>;

const isJsonRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasRequiredFields = <T extends unknown[] = JsonRecord[]>(
  value: unknown,
  fields: readonly string[],
): value is T =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every(
    (row) =>
      isJsonRecord(row) && fields.every((field) => Object.hasOwn(row, field)),
  );

const fetchDataset = async <T extends unknown[]>(
  file: string,
  fallback: T,
  requiredFields: readonly string[],
): Promise<T> => {
  const cacheKey = getDatasetCacheKey(file, requiredFields);
  const isValid = (data: unknown): data is T =>
    hasRequiredFields<T>(data, requiredFields);
  const cached = readCachedData(cacheKey, isValid);
  if (cached) return cached;

  const failureKey = `${cacheKey}:failure`;
  if (isFailureCoolingDown(failureKey)) return fallback;

  const inFlight = datasetRequests.get(cacheKey);
  if (inFlight) return (await inFlight) as T;

  const url = new URL(atob(config.data));
  url.searchParams.set("file", file);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  const request = (async (): Promise<T> => {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Request failed with ${response.status}`);
      }

      const data: unknown = await response.json();
      if (!isValid(data)) {
        throw new Error("Response does not match the expected dataset shape");
      }
      writeCachedData(cacheKey, data, isValid);
      clearFailure(failureKey);
      return data as T;
    } catch {
      rememberFailure(failureKey);
      return fallback;
    } finally {
      clearTimeout(timeout);
    }
  })();
  datasetRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    datasetRequests.delete(cacheKey);
  }
};

const loadLiveDataForPage = async (path: string): Promise<void> => {
  const fallbackUpdatedOnRows = [
    {
      [dataRows.inMonth]: fallbackUpdatedOn.month,
      [dataRows.year]: fallbackUpdatedOn.year,
    },
  ];

  if (path === "?about") {
    const updatedOnRows = await fetchDataset("updated", fallbackUpdatedOnRows, [
      dataRows.inMonth,
      dataRows.year,
    ]);
    applyLiveData({ updatedOnRows });
    return;
  }

  if (path === "?sources") {
    const sourceRows = await fetchDataset("sources", sources, [
      dataRows.number,
      dataRows.name,
      dataRows.isbn,
    ]);
    applyLiveData({ sourceRows });
    return;
  }

  if (path === "?glossary") {
    const vocabularyRows = await fetchDataset("vocabulary", vocabulary, [
      dataRows.number,
      dataRows.word,
      dataRows.definition,
    ]);
    applyLiveData({ vocabularyRows });
    return;
  }

  const [buildingRows, lostBuildingRows, monumentRows] = await Promise.all([
    fetchDataset("buildings", buildings, [
      dataRows.name,
      dataRows.oldName,
      dataRows.oldStreetNames,
      dataRows.date,
      dataRows.description,
      dataRows.architecture,
      dataRows.history,
      dataRows.address,
      dataRows.latitude,
      dataRows.longitude,
    ]),
    fetchDataset("lost", lostBuildings, [
      dataRows.name,
      dataRows.oldName,
      dataRows.built,
      dataRows.destroyed,
      dataRows.description,
      dataRows.architecture,
      dataRows.history,
      dataRows.latitude,
      dataRows.longitude,
    ]),
    fetchDataset("monuments", monuments, [
      dataRows.name,
      dataRows.oldName,
      dataRows.built,
      dataRows.destroyed,
      dataRows.history,
      dataRows.latitude,
      dataRows.longitude,
    ]),
  ]);

  applyLiveData({
    buildingRows,
    lostBuildingRows,
    monumentRows,
  });
};

export function loadLiveData(path: string): Promise<void> {
  const existingRequest = liveDataRequests.get(path);
  if (existingRequest) return existingRequest;

  const request = loadLiveDataForPage(path);
  liveDataRequests.set(path, request);
  void request.then(
    () => {
      if (liveDataRequests.get(path) === request) {
        liveDataRequests.delete(path);
      }
    },
    () => {
      if (liveDataRequests.get(path) === request) {
        liveDataRequests.delete(path);
      }
    },
  );
  return request;
}
