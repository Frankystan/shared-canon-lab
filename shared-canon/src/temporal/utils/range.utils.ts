// shared-canon/src/temporal/utils/range.utils.ts | 1.3.0
import { format } from "date-fns/format";
import { TZDate, tz } from "@date-fns/tz";
import { LocalDateSchema, LocalDateTimeSchema } from "../schemas/calendar.schema.js";
import { TimeZoneIdSchema } from "../schemas/time-zone.schema.js";
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import type { LocalDateTimeResolution, UtcInstant, TimeZoneId } from "../types/temporal.types.js";

interface ZoneFormatters {
    readonly offset: Intl.DateTimeFormat;
    readonly wallClock: Intl.DateTimeFormat;
}

// Crear un formateador de Intl cuesta mucho más que usarlo. El límite evita que crezca sin fin:
// hay unos 600 identificadores IANA, pero Intl acepta cualquier combinación de mayúsculas.
const MAX_CACHED_ZONES = 600;
const formattersByZone = new Map<string, ZoneFormatters>();

function zoneFormatters(timeZone: string): ZoneFormatters {
    const cached = formattersByZone.get(timeZone);
    if (cached) return cached;
    const created: ZoneFormatters = {
        offset: new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset", hour: "2-digit" }),
        wallClock: new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    };
    if (formattersByZone.size >= MAX_CACHED_ZONES) formattersByZone.clear();
    formattersByZone.set(timeZone, created);
    return created;
}

function getOffsetMinutes(epochMs: number, timeZone: string): number {
    const parts = zoneFormatters(timeZone).offset.formatToParts(new Date(epochMs));
    const raw = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
    if (raw === "GMT" || raw === "UTC") return 0;
    const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(raw);
    if (!match) throw new RangeError(`Unsupported timezone offset: ${raw}`);
    const sign = match[1] === "+" ? 1 : -1;
    return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function toNaiveUtc(value: string): number {
    const [datePart, timePart] = value.split("T");
    LocalDateSchema.parse(datePart);
    const [year, month, day] = datePart!.split("-").map(Number);
    const [hour, minute, secondPart = "00"] = timePart!.split(":");
    const [secondText, fraction = ""] = secondPart.split(".");
    const millisecond = Number(fraction.padEnd(3, "0").slice(0, 3) || "0");
    return +new Date(year!, month! - 1, day!, Number(hour), Number(minute), Number(secondText), millisecond);
}

/** Adelanta una hora INEXISTENTE lo que dura el salto (02:30 -> 03:30). Solo para horas en un hueco DST. */
export function shiftNonexistentForward(localDateTime: string, timeZone: TimeZoneId): UtcInstant {
    const naiveUtc = toNaiveUtc(LocalDateTimeSchema.parse(localDateTime));
    // Los offsets IANA llegan a +14 h: 14 horas antes siempre rige el offset previo al salto.
    const offsetBefore = getOffsetMinutes(naiveUtc - 14 * 3_600_000, TimeZoneIdSchema.parse(timeZone));
    return UtcInstantSchema.parse(new Date(naiveUtc - offsetBefore * 60_000).toISOString());
}

export function resolveLocalDateTime(localDateTime: string, timeZone: TimeZoneId): LocalDateTimeResolution {
    const value = LocalDateTimeSchema.parse(localDateTime);
    const zone = TimeZoneIdSchema.parse(timeZone);
    const naiveUtc = toNaiveUtc(value);
    const offsets = new Set<number>();
    for (let delta = -36; delta <= 36; delta += 3) offsets.add(getOffsetMinutes(naiveUtc + delta * 3_600_000, zone));
    const matches: UtcInstant[] = [];
    for (const offset of offsets) {
        const candidate = naiveUtc - offset * 60_000;
        const parts = zoneFormatters(zone).wallClock.formatToParts(new Date(candidate));
        const get = (type: string) => parts.find((part) => part.type === type)?.value;
        const normalized = `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
        if (normalized === value.replace(/\.\d+$/, "")) matches.push(UtcInstantSchema.parse(new Date(candidate).toISOString()));
    }
    matches.sort((a, b) => Date.parse(a) - Date.parse(b));
    const unique = [...new Set(matches)];
    return { status: unique.length === 0 ? "nonexistent" : unique.length === 1 ? "unique" : "ambiguous", instants: unique };
}

/** Primer instante de una fecha en la zona. No usa TZDate: en noches de cambio de hora su resultado depende de la zona del proceso. */
function startOfLocalDay(localDate: string, zone: TimeZoneId): UtcInstant {
    const midnight = `${localDate}T00:00:00`;
    const [first] = resolveLocalDateTime(midnight, zone).instants;
    // Sin medianoche (Santiago, El Cairo), el día empieza donde acaba el salto.
    return first ?? shiftNonexistentForward(midnight, zone);
}

export function getLocalDayUtcRange(localDate: string, timeZone: TimeZoneId): { start: UtcInstant; endExclusive: UtcInstant } {
    const zone = TimeZoneIdSchema.parse(timeZone);
    const date = LocalDateSchema.parse(localDate);
    const nextDate = new Date(Date.parse(`${date}T12:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
    return { start: startOfLocalDay(date, zone), endExclusive: startOfLocalDay(nextDate, zone) };
}

export function getLocalDateAtInstant(instant: UtcInstant, timeZone: TimeZoneId): string {
    const zone = TimeZoneIdSchema.parse(timeZone);
    return format(new TZDate(instant, zone), "yyyy-MM-dd", { in: tz(zone) });
}
