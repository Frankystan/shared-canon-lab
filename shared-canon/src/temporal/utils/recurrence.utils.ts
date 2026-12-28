// shared-canon/src/temporal/utils/recurrence.utils.ts | 1.1.1
import { addDays } from "date-fns/addDays";
import { getDay } from "date-fns/getDay";
import { TZDate, tz } from "@date-fns/tz";
import { RecurringAlarmSchema } from "../schemas/recurring-alarm.schema.js";
import { LocalDateTimeSchema } from "../schemas/calendar.schema.js";
import { resolveLocalDateTime, shiftNonexistentForward } from "./range.utils.js";
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import type { RecurringAlarm, UtcInstant } from "../types/temporal.types.js";

export function computeNextAlarmUtc(alarmInput: RecurringAlarm, fromUtc: UtcInstant): UtcInstant {
    const alarm = RecurringAlarmSchema.parse(alarmInput);
    const from = new Date(UtcInstantSchema.parse(fromUtc));
    const zone = alarm.timeZone;
    const localNow = new TZDate(from.getTime(), zone);
    const base = new TZDate(localNow.getFullYear(), localNow.getMonth(), localNow.getDate(), 12, 0, 0, 0, zone);
    for (let offset = 0; offset <= 8; offset += 1) {
        const day = addDays(base, offset, { in: tz(zone) });
        if (!alarm.daysOfWeek.includes(getDay(day, { in: tz(zone) }))) continue;
        const date = `${day.getFullYear().toString().padStart(4, "0")}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
        const localDateTime = `${date}T${alarm.localTime.length === 5 ? `${alarm.localTime}:00` : alarm.localTime}`;
        try {
            const resolution = resolveLocalDateTime(LocalDateTimeSchema.parse(localDateTime), zone);
            if (resolution.status === "nonexistent") {
                if (alarm.disambiguation === "reject") throw new RangeError(`Alarm time ${localDateTime} does not exist in ${zone}.`);
                if (alarm.disambiguation === "compatible") {
                    const shifted = shiftNonexistentForward(localDateTime, zone);
                    if (Date.parse(shifted) > from.getTime()) return shifted;
                }
                continue;
            }
            if (resolution.status === "ambiguous" && alarm.disambiguation === "reject") {
                if (resolution.instants.some((instant) => Date.parse(instant) > from.getTime())) {
                    throw new RangeError(`Alarm time ${localDateTime} is ambiguous in ${zone}.`);
                }
                continue;
            }
            const candidate = alarm.disambiguation === "later"
                ? resolution.instants[resolution.instants.length - 1]!
                : resolution.instants[0]!;
            if (Date.parse(candidate) > from.getTime()) return candidate;
        } catch (error) {
            if (alarm.disambiguation === "reject") throw error;
        }
    }
    throw new RangeError("Could not find the next alarm occurrence in the next eight calendar days.");
}
