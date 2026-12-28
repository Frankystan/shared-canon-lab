// shared-canon/src/schemas/domain.types.ts
import type { TimeZoneId, UtcInstant } from "../temporal/index.js";

// Los tipos con esquema se deducen de él: no se declaran dos veces
export type { Order } from "./order.schema.js";
export type { RecurringAlarmDoc } from "./recurring-alarm.schema.js";
export type { WorkShiftDoc } from "./work-shift.schema.js";

export interface UserProfile {
    uid: string;
    email: string;
    preferredTimeZone: TimeZoneId;
    preferredLocale: string; // ej. "es-ES"
    createdAt: UtcInstant;
    updatedAt: UtcInstant;
}
