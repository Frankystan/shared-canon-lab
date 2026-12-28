// shared-canon/src/temporal/schemas/scheduled-event.schema.ts | 1.1.0
import { z } from "zod";
import { LocalDateTimeSchema } from "./calendar.schema.js";
import { TimeZoneIdSchema } from "./time-zone.schema.js";
import { UtcInstantSchema } from "./instant.schema.js";

export const ScheduledEventSchema = z.object({
    localDateTime: LocalDateTimeSchema,
    timeZone: TimeZoneIdSchema,
    disambiguation: z.enum(["reject", "earlier", "later", "compatible"]).default("reject"),
    utcInstant: UtcInstantSchema.optional()
}).strict();

export type ScheduledEvent = z.infer<typeof ScheduledEventSchema>;
