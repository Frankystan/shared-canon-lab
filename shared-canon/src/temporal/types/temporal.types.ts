// shared-canon/src/temporal/types/temporal.types.ts | 1.1.0
import type { z } from "zod";
import type { UtcInstantSchema } from "../schemas/instant.schema.js";
import type { LocalDateSchema, LocalTimeSchema, LocalDateTimeSchema } from "../schemas/calendar.schema.js";
import type { TimeZoneIdSchema } from "../schemas/time-zone.schema.js";

export type UtcInstant = z.infer<typeof UtcInstantSchema>;
export type LocalDate = z.infer<typeof LocalDateSchema>;
export type LocalTime = z.infer<typeof LocalTimeSchema>;
export type LocalDateTime = z.infer<typeof LocalDateTimeSchema>;
export type TimeZoneId = z.infer<typeof TimeZoneIdSchema>;

export type DstDisambiguation = "reject" | "earlier" | "later" | "compatible";
export interface LocalDateTimeResolution {
    readonly status: "unique" | "ambiguous" | "nonexistent";
    readonly instants: readonly UtcInstant[];
}
export interface UtcRange {
    readonly start: UtcInstant;
    readonly endExclusive: UtcInstant;
}
export interface TimestampLike {
    readonly seconds: number;
    readonly nanoseconds: number;
    toDate?: () => Date;
    toMillis?: () => number;
}
export interface RecurringAlarm {
    readonly localTime: LocalTime;
    readonly timeZone: TimeZoneId;
    readonly daysOfWeek: readonly number[];
    readonly disambiguation: DstDisambiguation;
}
export interface WorkShift {
    readonly localDate: LocalDate;
    readonly startLocalTime: LocalTime;
    readonly endLocalTime: LocalTime;
    /** 0 o 1. Si falta, se deduce: 1 cuando la hora de fin es anterior a la de inicio. */
    readonly endDayOffset?: number | undefined;
    readonly timeZone: TimeZoneId;
    readonly startDisambiguation: DstDisambiguation;
    readonly endDisambiguation: DstDisambiguation;
}
