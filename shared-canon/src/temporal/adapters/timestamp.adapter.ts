// shared-canon/src/temporal/adapters/timestamp.adapter.ts | 1.1.0
import { z } from "zod";
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import { isDateLike, isTimestampLike } from "../guards/timestamp.guard.js";
import type { TimestampLike, UtcInstant } from "../types/temporal.types.js";

export function toUtcInstant(value: unknown): UtcInstant {
    if (isDateLike(value)) return UtcInstantSchema.parse(value.toISOString());
    if (isTimestampLike(value)) {
        const milliseconds = value.seconds * 1_000 + Math.floor(value.nanoseconds / 1_000_000);
        return UtcInstantSchema.parse(new Date(milliseconds).toISOString());
    }
    if (typeof value === "object" && value !== null && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
        const date = (value as { toDate: () => Date }).toDate();
        if (!isDateLike(date)) throw new TypeError("Timestamp.toDate() returned an invalid Date.");
        return UtcInstantSchema.parse(date.toISOString());
    }
    if (typeof value === "string") {
        const parsedInput = z.iso.datetime({ offset: true }).safeParse(value);
        if (!parsedInput.success) throw new TypeError("Expected an ISO date-time string with an explicit UTC designator or offset.");
        return UtcInstantSchema.parse(new Date(parsedInput.data).toISOString());
    }
    throw new TypeError("Unsupported temporal value. Expected Date, ISO string or Firestore Timestamp-like value.");
}

/** Solo para LEER datos guardados: acepta la cadena canónica, Date o Timestamp. No lanza: informa por Zod. */
export const StoredUtcInstantSchema = z.preprocess((value) => {
    const isConvertible = isDateLike(value) || isTimestampLike(value)
        || (typeof value === "object" && value !== null && "toDate" in value);
    if (!isConvertible) return value;
    try {
        return toUtcInstant(value);
    } catch {
        return value;
    }
}, UtcInstantSchema);

export function timestampLikeToEpochMilliseconds(value: TimestampLike): number {
    return value.seconds * 1_000 + Math.floor(value.nanoseconds / 1_000_000);
}
