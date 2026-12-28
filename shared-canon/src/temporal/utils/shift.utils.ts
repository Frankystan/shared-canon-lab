// shared-canon/src/temporal/utils/shift.utils.ts | 1.1.0
import { WorkShiftSchema } from "../schemas/work-shift.schema.js";
import { LocalDateTimeSchema } from "../schemas/calendar.schema.js";
import { assertLocalDateTime } from "../guards/local-date-time.guard.js";
import type { WorkShift, UtcRange } from "../types/temporal.types.js";

/** Completa HH:mm o HH:mm:ss hasta HH:mm:ss.SSS para comparar horas como texto. */
function normalizeTime(value: string): string {
    const [hour, minute, second = "00"] = value.split(":");
    const [whole, fraction = ""] = second.split(".");
    return `${hour}:${minute}:${whole}.${fraction.padEnd(3, "0")}`;
}

/**
 * Fecha local en la que termina el turno. Sin `endDayOffset`, pasa al día siguiente si la hora de
 * fin es ANTERIOR a la de inicio. Con horas iguales o turnos de más de 24 h hay que indicarlo.
 */
export function resolveShiftEndDate(localDate: string, startLocalTime: string, endLocalTime: string, endDayOffset?: number): string {
    const offset = endDayOffset ?? (normalizeTime(endLocalTime) < normalizeTime(startLocalTime) ? 1 : 0);
    return offset === 1 ? nextCalendarDate(localDate) : localDate;
}

export function resolveWorkShift(input: WorkShift): UtcRange {
    const shift = WorkShiftSchema.parse(input);
    const endDate = resolveShiftEndDate(shift.localDate, shift.startLocalTime, shift.endLocalTime, shift.endDayOffset);
    const startLocal = LocalDateTimeSchema.parse(`${shift.localDate}T${normalizeTime(shift.startLocalTime)}`);
    const endLocal = LocalDateTimeSchema.parse(`${endDate}T${normalizeTime(shift.endLocalTime)}`);
    const start = assertLocalDateTime(startLocal, shift.timeZone, shift.startDisambiguation);
    const end = assertLocalDateTime(endLocal, shift.timeZone, shift.endDisambiguation);
    if (Date.parse(end) <= Date.parse(start)) throw new RangeError("Shift end must be after shift start.");
    return { start, endExclusive: end };
}

export function intervalsOverlap(left: UtcRange, right: UtcRange): boolean {
    return Date.parse(left.start) < Date.parse(right.endExclusive)
        && Date.parse(right.start) < Date.parse(left.endExclusive);
}

function nextCalendarDate(value: string): string {
    const date = new Date(`${value}T12:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
}
