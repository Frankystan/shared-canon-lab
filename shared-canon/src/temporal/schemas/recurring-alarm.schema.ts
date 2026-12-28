// shared-canon/src/temporal/schemas/recurring-alarm.schema.ts | 1.1.0
import { z } from "zod";
import { LocalTimeSchema } from "./calendar.schema.js";
import { TimeZoneIdSchema } from "./time-zone.schema.js";

export const RecurringAlarmSchema = z.object({
    localTime: LocalTimeSchema,
    timeZone: TimeZoneIdSchema,
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((days) => new Set(days).size === days.length, "Weekdays must be unique."),
    disambiguation: z.enum(["reject", "earlier", "later", "compatible"]).default("reject")
}).strict();
