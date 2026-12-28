// shared-canon/src/temporal/utils/instant.utils.ts | 1.0.0
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import type { UtcInstant } from "../types/temporal.types.js";

export function nowUtcInstant(): UtcInstant {
    return UtcInstantSchema.parse(new Date().toISOString());
}

export function normalizeUtcInstant(value: string | Date): UtcInstant {
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) throw new RangeError("Invalid instant.");
    return UtcInstantSchema.parse(date.toISOString());
}

export function compareInstants(left: UtcInstant, right: UtcInstant): -1 | 0 | 1 {
    const a = Date.parse(UtcInstantSchema.parse(left));
    const b = Date.parse(UtcInstantSchema.parse(right));
    return a < b ? -1 : a > b ? 1 : 0;
}
