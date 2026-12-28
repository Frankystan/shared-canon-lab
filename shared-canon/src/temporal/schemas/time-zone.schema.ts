// shared-canon/src/temporal/schemas/time-zone.schema.ts | 1.2.0
import { z } from "zod";

export function isValidTimeZone(value: string): boolean {
    // Intl también admite desplazamientos fijos ("+02:00"), que no son zonas IANA (TEMP-004).
    if (/^[+-]/.test(value)) return false;
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
        return true;
    } catch {
        return false;
    }
}

export const TimeZoneIdSchema = z.string()
    .min(1)
    .refine(isValidTimeZone, "Expected a supported IANA time-zone identifier.")
    .brand<"TimeZoneId">();

/** Para guardar: recorta y resuelve alias antiguos (Asia/Calcutta -> Asia/Kolkata). */
export const CanonicalTimeZoneIdSchema = z.string()
    .trim()
    .refine(isValidTimeZone, "Expected a supported IANA time-zone identifier.")
    .transform((value) => new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone)
    .pipe(TimeZoneIdSchema);
