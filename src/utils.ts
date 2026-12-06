import type { LatLngTuple } from "leaflet";
import buildings from "./data/buildings.json";
import { dataRows } from "./data/dataRows";
import lostBuildings from "./data/lost-buildings.json";
import monuments from "./data/monuments.json";
import { periods, periodsOfDestruction } from "./data/periods";
import sources from "./data/sources.json";
import { updatedOn as fallbackUpdatedOn } from "./data/updatedOn";
import vocabulary from "./data/vocabulary.json";
import type {
  BuildingProfile,
  HistoryEntry,
  LostBuildingProfile,
  MonumentProfile,
  Period,
  SourceEntry,
  WordDefinition,
} from "./types/types";

const itemSeparator = ";";
const dateSeparator = " - ";
const dashToClean = " - ";
const newLineToClean = "\\";

const mapWithFallback = <TInput, TOutput>(
  data: TInput,
  fallback: TInput,
  mapper: (input: TInput) => TOutput,
): TOutput => {
  try {
    return mapper(data);
  } catch (error) {
    return mapper(fallback);
  }
};

export let updatedOn: { month: string; year: number } = fallbackUpdatedOn;

//TODO second part of date is not bold
const cleanDate = (date?: string | number): string | number | undefined =>
  typeof date === "number" ? date : date?.replaceAll(dateSeparator, "—");

const parseArray = (
  value: string | undefined,
  delimiter: string,
): string[] | undefined => {
  const result = value
    ?.split(delimiter)
    .map((s) => s.trim())
    .filter((s) => !!s);
  return result?.length ? result : undefined;
};

const getVocabulary = (
  data: typeof vocabulary = vocabulary,
): WordDefinition[] =>
  data.flatMap((s) => {
    return s[dataRows.word]
      .split(",")
      .map((x) => x.trim())
      .filter((x) => !!x)
      .map(
        (x) =>
          ({
            id: s[dataRows.number].toString(),
            word: x,
            definition: s[dataRows.definition],
          }) as WordDefinition,
      );
  });
export let mappedVocabulary = getVocabulary();

const getSources = (data: typeof sources = sources): SourceEntry[] =>
  data.map((s: (typeof sources)[number] & { [dataRows.link]?: string }) => {
    return {
      number: Number(s[dataRows.number]),
      title: s[dataRows.name],
      isbn: s[dataRows.isbn],
      link: s[dataRows.link],
    };
  });
export let mappedSources = getSources();

export const getPeriod = (
  periods: readonly Period[],
  date?: string | number,
): Period | undefined => {
  if (!date) return undefined;

  let year: number | undefined;
  if (typeof date === "number") {
    year = date;
  } else {
    const startDate = date.split(dateSeparator)[0].trim();

    if (startDate.includes(" ст.")) {
      if (startDate.includes("XV ст.")) year = 1401;
      else if (startDate.includes("XVI ст.")) year = 1501;
      else if (startDate.includes("XVII ст.")) year = 1601;
      else if (startDate.includes("XVIII ст.")) year = 1701;
      else if (startDate.includes("XIX ст.")) year = 1801;
      else if (startDate.includes("XX ст.")) year = 1901;
      else if (startDate.includes("XXI ст.")) year = 2001;

      // Unexpected century or format
      if (!year) return undefined;

      // "поч." and "I пол." equal to the start of the century, ignore them
      if (startDate.startsWith("сер.")) year += 74;
      else if (startDate.startsWith("II пол.") || startDate.startsWith("кін."))
        year += 99;
    } else if (startDate.includes("-ті") || date.includes("-х")) {
      year = parseInt(date.split("-")[0].slice(-4));
      if (startDate.startsWith("сер.")) year += 5;
      else if (startDate.startsWith("кін.")) year += 9;
    } else if (date.startsWith("після ")) {
      // Expected format: "після 1234 р."
      year = 1 + parseInt(date.split(" ")[1].substring(0, 4));
    }
  }

  if (!year) return undefined;

  return periods.find((p) => p.startDate <= year && p.endDate >= year);
};

const cleanText = (text?: string): string => {
  if (!text) return "";

  return text
    .replaceAll(dashToClean, " — ")
    .replaceAll(newLineToClean, "\n")
    .trim();
};

const parseHistory = (history: string): HistoryEntry[] =>
  parseArray(history, itemSeparator)!.map((h) => {
    const noDateMarker = "? - ";
    let date: string | undefined;
    let description = cleanText(h);
    if (h.startsWith(noDateMarker)) {
      description = description.slice(noDateMarker.length).trim();
    } else {
      const dateEndIndex = h.indexOf(dateSeparator);
      if (dateEndIndex !== -1) {
        date = description.slice(0, dateEndIndex).trim() || undefined;
        description = description
          .slice(dateEndIndex + dateSeparator.length)
          .trim();
      }
    }

    return {
      date: date,
      description: description,
    };
  });

const getBuildings = (data: typeof buildings = buildings): BuildingProfile[] =>
  data.map((b) => {
    const date = b[dataRows.date];
    const history = b[dataRows.history];
    const lat = b[dataRows.latitude] as number | undefined;
    const lan = b[dataRows.longitude] as number | undefined;
    const coordinates: LatLngTuple | undefined =
      lat && lan ? [lat, lan] : undefined;

    return {
      name: cleanText(b[dataRows.name]),
      oldNames: parseArray(b[dataRows.oldName], itemSeparator)?.map(cleanText),
      oldStreetNames: parseArray(
        b[dataRows.oldStreetNames],
        itemSeparator,
      )?.map(cleanText),
      date: cleanDate(b[dataRows.date])!,
      description: cleanText(b[dataRows.description]),
      architecture: b[dataRows.architecture],
      history: history ? parseHistory(history) : undefined,
      period: getPeriod(periods, date),
      address: b[dataRows.address],
      coordinates: coordinates,
    };
  });
export let mappedBuildings = getBuildings();

const getMonuments = (data: typeof monuments = monuments): MonumentProfile[] =>
  data.map((m) => {
    const date = m[dataRows.built];
    const lat = m[dataRows.latitude] as number | undefined;
    const lan = m[dataRows.longitude] as number | undefined;
    const coordinates: LatLngTuple | undefined =
      lat && lan ? [lat, lan] : undefined;

    const history = m[dataRows.history];

    return {
      name: cleanText(m[dataRows.name]),
      oldNames: parseArray(m[dataRows.oldName], itemSeparator),
      date: cleanDate(date)!,
      destroyed: cleanDate(m[dataRows.destroyed]),
      history: cleanText(history),
      period: getPeriod(periods, date),
      coordinates: coordinates,
    };
  });
export let mappedMonuments = getMonuments();

const getLostBuildings = (
  data: typeof lostBuildings = lostBuildings,
): LostBuildingProfile[] =>
  data.map((b) => {
    const history = b[dataRows.history];
    const date = b[dataRows.built];
    const dateLost = b[dataRows.destroyed];
    const lat = b[dataRows.latitude] as number | undefined;
    const lan = b[dataRows.longitude] as number | undefined;
    const coordinates: LatLngTuple | undefined =
      lat && lan ? [lat, lan] : undefined;

    return {
      name: cleanText(b[dataRows.name]),
      oldNames: parseArray(b[dataRows.oldName], itemSeparator),
      date: cleanDate(date)!,
      destroyed: cleanDate(dateLost),
      description: cleanText(b[dataRows.description]),
      architecture: b[dataRows.architecture],
      history: history ? parseHistory(history) : undefined,
      period: getPeriod(periods, date),
      periodOfDestruction: getPeriod(periodsOfDestruction, dateLost),
      coordinates: coordinates,
    };
  });
export let mappedLostBuildings = getLostBuildings();

export type LiveDataRows = {
  buildingRows?: typeof buildings;
  lostBuildingRows?: typeof lostBuildings;
  monumentRows?: typeof monuments;
  sourceRows?: typeof sources;
  vocabularyRows?: typeof vocabulary;
  updatedOnRows?: {
    [dataRows.inMonth]: string;
    [dataRows.year]: string | number;
  }[];
};

export function applyLiveData({
  buildingRows,
  lostBuildingRows,
  monumentRows,
  sourceRows,
  vocabularyRows,
  updatedOnRows,
}: LiveDataRows): void {
  if (vocabularyRows) {
    mappedVocabulary = mapWithFallback(
      vocabularyRows,
      vocabulary,
      getVocabulary,
    );
  }
  if (buildingRows) {
    mappedBuildings = mapWithFallback(buildingRows, buildings, getBuildings);
  }
  if (lostBuildingRows) {
    mappedLostBuildings = mapWithFallback(
      lostBuildingRows,
      lostBuildings,
      getLostBuildings,
    );
  }
  if (monumentRows) {
    mappedMonuments = mapWithFallback(monumentRows, monuments, getMonuments);
  }
  if (sourceRows) {
    mappedSources = mapWithFallback(sourceRows, sources, getSources);
  }
  if (updatedOnRows) {
    const updatedRow = updatedOnRows[0];
    const month = updatedRow[dataRows.inMonth];
    const yearText = String(updatedRow[dataRows.year]).trim();
    if (typeof month === "string" && month.trim() && /^\d{4}$/.test(yearText)) {
      updatedOn = { month: month.trim(), year: Number(yearText) };
    } else {
      updatedOn = fallbackUpdatedOn;
    }
  }
}
