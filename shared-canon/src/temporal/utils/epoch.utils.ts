// shared-canon/src/temporal/utils/epoch.utils.ts | 1.0.0
import { toUtcInstant } from "../adapters/timestamp.adapter.js";
import type { TimeZoneId, UtcInstant } from "../types/temporal.types.js";
import { getLocalDayUtcRange } from "./range.utils.js";

/** Instante en segundos enteros. Typesense no tiene tipo fecha: se indexa como int64. */
export function toEpochSeconds(value: unknown): number {
    return Math.floor(Date.parse(toUtcInstant(value)) / 1_000);
}

/** Inverso de toEpochSeconds. Los milisegundos se pierden al indexar. */
export function fromEpochSeconds(seconds: number): UtcInstant {
    if (!Number.isSafeInteger(seconds)) throw new RangeError("Expected integer epoch seconds.");
    return toUtcInstant(new Date(seconds * 1_000));
}

/** Día local en segundos: campo:>=start && campo:<endExclusive. */
export function getLocalDayEpochRange(localDate: string, timeZone: TimeZoneId): { start: number; endExclusive: number } {
    const range = getLocalDayUtcRange(localDate, timeZone);
    return { start: toEpochSeconds(range.start), endExclusive: toEpochSeconds(range.endExclusive) };
}
