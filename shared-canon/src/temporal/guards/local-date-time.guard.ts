// shared-canon/src/temporal/guards/local-date-time.guard.ts | 1.1.0
import { LocalDateTimeSchema } from "../schemas/calendar.schema.js";
import type { LocalDateTimeResolution, DstDisambiguation, LocalDateTime, UtcInstant, TimeZoneId } from "../types/temporal.types.js";
import { resolveLocalDateTime, shiftNonexistentForward } from "../utils/range.utils.js";

export function inspectLocalDateTime(value: LocalDateTime, timeZone: TimeZoneId): LocalDateTimeResolution {
    LocalDateTimeSchema.parse(value);
    return resolveLocalDateTime(value, timeZone);
}

export function assertLocalDateTime(value: LocalDateTime, timeZone: TimeZoneId, policy: DstDisambiguation): UtcInstant {
    const resolution = inspectLocalDateTime(value, timeZone);
    if (resolution.status === "nonexistent") {
        if (policy === "compatible") return shiftNonexistentForward(value, timeZone);
        throw new RangeError(`Local time ${value} does not exist in ${timeZone}.`);
    }
    if (resolution.status === "ambiguous" && policy === "reject") throw new RangeError(`Local time ${value} is ambiguous in ${timeZone}.`);
    return policy === "later" ? resolution.instants[resolution.instants.length - 1]! : resolution.instants[0]!;
}
