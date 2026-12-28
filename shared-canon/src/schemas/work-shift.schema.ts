// shared-canon/src/schemas/work-shift.schema.ts
import { z } from "zod";
import {
    CanonicalTimeZoneIdSchema,
    LocalDateSchema,
    LocalDateTimeSchema,
    LocalMinuteSchema,
    resolveLocalDateTime,
    resolveShiftEndDate,
    StoredUtcInstantSchema,
    TimeZoneIdSchema
} from "../temporal/index.js";

// Intención local: lo que elige una persona. Soporta turnos que cruzan medianoche
const ShiftTimesSchema = z.object({
    localDate: LocalDateSchema, // Día laboral de referencia: "2026-03-29"
    startLocalTime: LocalMinuteSchema, // "22:00"
    endLocalTime: LocalMinuteSchema, // "06:00" (día siguiente)
    timeZone: CanonicalTimeZoneIdSchema, // "Europe/Madrid"
    endDayOffset: z.number().int().min(0).max(1).optional() // Si falta, se deduce
});

// 1. Entrada para crear un turno
export const CreateWorkShiftSchema = ShiftTimesSchema.extend({
    employeeId: z.string().min(1)
}).superRefine((data, ctx) => {
    // El fin se comprueba en su fecha efectiva, que puede ser el día siguiente
    const endDate = resolveShiftEndDate(
        data.localDate,
        data.startLocalTime,
        data.endLocalTime,
        data.endDayOffset
    );
    const edges = [
        { path: "startLocalTime", date: data.localDate, time: data.startLocalTime },
        { path: "endLocalTime", date: endDate, time: data.endLocalTime }
    ];
    for (const { path, date, time } of edges) {
        // Zod ejecuta esta comprobación aunque un campo tenga mal formato: ya hay un error para él
        const local = LocalDateTimeSchema.safeParse(`${date}T${time}:00`);
        const zone = TimeZoneIdSchema.safeParse(data.timeZone);
        if (!local.success || !zone.success) continue;

        const { status } = resolveLocalDateTime(local.data, zone.data);
        if (status !== "unique") {
            ctx.addIssue({
                code: "custom",
                path: [path],
                message: `La hora ${time} ${status === "ambiguous" ? "se repite" : "no existe"} el ${date} en ${data.timeZone} por el cambio de hora.`
            });
        }
    }
});

// 2. Cambios admitidos al editar. El empleado, la versión y los campos UTC no se pueden enviar
export const WorkShiftPatchSchema = ShiftTimesSchema.partial()
    .extend({ endDayOffset: z.number().int().min(0).max(1).nullable().optional() }) // null = volver a deducir
    .strict()
    .refine(
        (patch) => Object.keys(patch).length > 0,
        "Debes enviar al menos un campo para actualizar"
    );

// 3. Documento de Firestore
export const WorkShiftDocSchema = ShiftTimesSchema.extend({
    id: z.string().min(1),
    employeeId: z.string().min(1),
    // Proyección en UTC para consultas de rango y solapamientos
    startUtc: StoredUtcInstantSchema,
    endUtc: StoredUtcInstantSchema,
    version: z.number().int().min(1).default(1), // Control de concurrencia; empieza en 1
    createdAt: StoredUtcInstantSchema,
    updatedAt: StoredUtcInstantSchema
});

export type CreateWorkShiftInput = z.infer<typeof CreateWorkShiftSchema>;
export type WorkShiftPatch = z.infer<typeof WorkShiftPatchSchema>;
export type WorkShiftDoc = z.infer<typeof WorkShiftDocSchema>;
