// shared-canon/src/temporal/schemas/calendar.schema.ts | 1.2.0
import { z } from "zod";

export const LocalDateSchema = z.iso.date().brand<"LocalDate">();

export const LocalTimeSchema = z.string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?$/, "Expected HH:mm, HH:mm:ss or HH:mm:ss.SSS.")
    .brand<"LocalTime">();

/** Hora elegida por una persona (turnos, alarmas): siempre HH:mm. Es un LocalTime válido. */
export const LocalMinuteSchema = z.string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:mm.")
    .brand<"LocalTime">();

export const LocalDateTimeSchema = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?$/, "Expected local date-time without offset.")
    .refine((value) => {
        const [datePart, timePart] = value.split("T");
        return LocalDateSchema.safeParse(datePart).success && LocalTimeSchema.safeParse(timePart).success;
    }, "Invalid local date-time.")
    .brand<"LocalDateTime">();
