// shared-canon/src/schemas/recurring-alarm.schema.ts
import { z } from "zod";
import {
    CanonicalTimeZoneIdSchema,
    LocalMinuteSchema,
    StoredUtcInstantSchema
} from "../temporal/index.js";

// Documento de Firestore. El worker consulta where('nextExecutionAt', '<=', now)
export const RecurringAlarmDocSchema = z.object({
    id: z.string().min(1),
    userId: z.string().min(1),
    label: z.string().min(1).max(120),
    localTime: LocalMinuteSchema, // "08:00"
    timeZone: CanonicalTimeZoneIdSchema, // "Europe/Madrid"
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1), // 0 = domingo
    disambiguation: z.enum(["reject", "earlier", "later", "compatible"]).default("compatible"),
    active: z.boolean(),
    // Próxima ejecución exacta en UTC (se recalcula tras cada disparo)
    nextExecutionAt: StoredUtcInstantSchema,
    lastExecutedAt: StoredUtcInstantSchema.nullable().default(null), // null hasta el primer disparo
    updatedAt: StoredUtcInstantSchema
});

export type RecurringAlarmDoc = z.infer<typeof RecurringAlarmDocSchema>;
