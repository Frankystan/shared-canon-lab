// shared-canon/src/temporal/utils/format.utils.ts | 1.0.0
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import { TimeZoneIdSchema } from "../schemas/time-zone.schema.js";
import type { UtcInstant, TimeZoneId } from "../types/temporal.types.js";

export interface DateTimeFormatOptions {
    readonly dateStyle?: Intl.DateTimeFormatOptions["dateStyle"];
    readonly timeStyle?: Intl.DateTimeFormatOptions["timeStyle"];
    readonly hourCycle?: Intl.DateTimeFormatOptions["hourCycle"];
}

export function formatUtcInstant(value: UtcInstant, locale: string, timeZone: TimeZoneId, options: DateTimeFormatOptions = { dateStyle: "short", timeStyle: "short" }): string {
    const instant = UtcInstantSchema.parse(value);
    const zone = TimeZoneIdSchema.parse(timeZone);
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: zone }).format(new Date(instant));
}

export function formatLocalDate(value: string, locale: string): string {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year!, month! - 1, day!));
    return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date);
}

export function getSystemTimeZone(): TimeZoneId {
    return TimeZoneIdSchema.parse(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
}
