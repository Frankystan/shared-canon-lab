// shared-canon/src/temporal/schemas/work-shift.schema.ts | 1.1.0
import { z } from "zod";
import { LocalDateSchema, LocalTimeSchema } from "./calendar.schema.js";
import { TimeZoneIdSchema } from "./time-zone.schema.js";

export const WorkShiftSchema = z.object({
    localDate: LocalDateSchema,
    startLocalTime: LocalTimeSchema,
    endLocalTime: LocalTimeSchema,
    endDayOffset: z.number().int().min(0).max(1).optional(),
    timeZone: TimeZoneIdSchema,
    startDisambiguation: z.enum(["reject", "earlier", "later", "compatible"]).default("reject"),
    endDisambiguation: z.enum(["reject", "earlier", "later", "compatible"]).default("reject")
}).strict();
