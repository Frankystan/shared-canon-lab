// shared-canon/src/temporal/guards/timestamp.guard.ts | 1.0.0
import type { TimestampLike } from "../types/temporal.types.js";

export function isTimestampLike(value: unknown): value is TimestampLike {
    if (typeof value !== "object" || value === null) return false;
    const candidate = value as Record<string, unknown>;
    return typeof candidate["seconds"] === "number"
        && typeof candidate["nanoseconds"] === "number"
        && Number.isInteger(candidate["seconds"])
        && Number.isInteger(candidate["nanoseconds"])
        && candidate["nanoseconds"] >= 0
        && candidate["nanoseconds"] < 1_000_000_000;
}

export function isDateLike(value: unknown): value is Date {
    return value instanceof Date && Number.isFinite(value.getTime());
}
