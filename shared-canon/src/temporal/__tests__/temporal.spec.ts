// shared-canon/src/temporal/__tests__/temporal.spec.ts | 1.3.2
import { describe, expect, it } from "vitest";
import { UtcInstantSchema } from "../schemas/instant.schema.js";
import { LocalDateSchema, LocalDateTimeSchema, LocalMinuteSchema } from "../schemas/calendar.schema.js";
import { CanonicalTimeZoneIdSchema, TimeZoneIdSchema } from "../schemas/time-zone.schema.js";
import { resolveLocalDateTime, getLocalDayUtcRange } from "../utils/range.utils.js";
import { StoredUtcInstantSchema, toUtcInstant } from "../adapters/timestamp.adapter.js";
import { assertLocalDateTime } from "../guards/local-date-time.guard.js";
import { WorkShiftSchema } from "../schemas/work-shift.schema.js";
import { RecurringAlarmSchema } from "../schemas/recurring-alarm.schema.js";
import { computeNextAlarmUtc } from "../utils/recurrence.utils.js";
import { resolveWorkShift } from "../utils/shift.utils.js";
import { fromEpochSeconds, getLocalDayEpochRange, toEpochSeconds } from "../utils/epoch.utils.js";
import { formatLocalDate } from "../utils/format.utils.js";

describe("temporal contracts", () => {
    it("accepts canonical UTC instants and rejects offsets", () => {
        expect(UtcInstantSchema.safeParse("2026-12-22T17:30:00.000Z").success).toBe(true);
        expect(UtcInstantSchema.safeParse("2026-12-22T18:30:00.000+01:00").success).toBe(false);
    });
    it("validates calendar dates and IANA zones", () => {
        expect(LocalDateSchema.safeParse("2024-02-29").success).toBe(true);
        expect(LocalDateSchema.safeParse("2025-02-29").success).toBe(false);
        expect(TimeZoneIdSchema.safeParse("Europe/Madrid").success).toBe(true);
        expect(TimeZoneIdSchema.safeParse("Mars/Olympus").success).toBe(false);
        for (const zone of ["UTC", "Etc/GMT+2", "Asia/Calcutta"]) expect(TimeZoneIdSchema.safeParse(zone).success).toBe(true);
        for (const offset of ["+02:00", "-0500", "+02"]) expect(TimeZoneIdSchema.safeParse(offset).success).toBe(false);
    });
    it("accepts only HH:mm for times chosen by a person", () => {
        for (const value of ["00:00", "23:59"]) expect(LocalMinuteSchema.safeParse(value).success).toBe(true);
        for (const value of ["24:00", "23:60", "9:00", "09:00:00"]) expect(LocalMinuteSchema.safeParse(value).success).toBe(false);
    });
    it("normalizes time-zone aliases before storing them", () => {
        const canonical = CanonicalTimeZoneIdSchema.parse(" Asia/Calcutta ");
        expect(CanonicalTimeZoneIdSchema.parse(canonical)).toBe(canonical);
        expect(CanonicalTimeZoneIdSchema.parse("Asia/Kolkata")).toBe(canonical);
        for (const value of ["+02:00", "Mars/Olympus", ""]) expect(CanonicalTimeZoneIdSchema.safeParse(value).success).toBe(false);
    });
    it("detects Madrid spring gap and autumn overlap", () => {
        const zone = TimeZoneIdSchema.parse("Europe/Madrid");
        expect(resolveLocalDateTime(LocalDateTimeSchema.parse("2026-03-29T02:30:00"), zone).status).toBe("nonexistent");
        expect(resolveLocalDateTime(LocalDateTimeSchema.parse("2026-10-25T02:30:00"), zone).status).toBe("ambiguous");
    });
    it("calculates local days with 23 and 25 hour durations", () => {
        const zone = TimeZoneIdSchema.parse("Europe/Madrid");
        const spring = getLocalDayUtcRange("2026-03-29", zone);
        const autumn = getLocalDayUtcRange("2026-10-25", zone);
        expect(Date.parse(spring.endExclusive) - Date.parse(spring.start)).toBe(23 * 3_600_000);
        expect(Date.parse(autumn.endExclusive) - Date.parse(autumn.start)).toBe(25 * 3_600_000);
    });
    it("ends the day at the next local midnight when the clock jumps at midnight", () => {
        const zone = TimeZoneIdSchema.parse("America/Santiago");
        expect(getLocalDayUtcRange("2026-09-06", zone)).toEqual({ start: "2026-09-06T04:00:00.000Z", endExclusive: "2026-09-07T03:00:00.000Z" });
        expect(getLocalDayUtcRange("2026-09-07", zone).start).toBe("2026-09-07T03:00:00.000Z");
    });
    it("does not depend on the process time zone on the night of a clock change", () => {
        const zone = TimeZoneIdSchema.parse("America/Nuuk");
        expect(getLocalDayUtcRange("2026-10-25", zone)).toEqual({ start: "2026-10-25T02:00:00.000Z", endExclusive: "2026-10-26T02:00:00.000Z" });
    });
    it("converts serialized Firestore timestamp to canonical UTC", () => {
        expect(toUtcInstant({ seconds: 1_798_000_000, nanoseconds: 123_456_789 })).toMatch(/^\d{4}-.*\.123Z$/);
    });
    it("requires milliseconds in contracts and converts stored values", () => {
        const date = new Date("2026-12-22T17:30:00.000Z");
        expect(UtcInstantSchema.safeParse("2026-12-22T17:30:00Z").success).toBe(false);
        expect(UtcInstantSchema.safeParse(date).success).toBe(false);
        expect(StoredUtcInstantSchema.parse(date)).toBe("2026-12-22T17:30:00.000Z");
        expect(StoredUtcInstantSchema.parse({ toDate: () => date })).toBe("2026-12-22T17:30:00.000Z");
        for (const bad of [null, 5, new Date(Number.NaN), "2026-12-22T17:30:00Z"]) {
            expect(StoredUtcInstantSchema.safeParse(bad).success).toBe(false);
        }
    });
    it("moves a nonexistent time forward with the compatible policy", () => {
        const cases = [
            ["Europe/Madrid", "2026-03-29T02:30:00", "2026-03-29T01:30:00.000Z"],
            ["Europe/Madrid", "2026-10-25T02:30:00", "2026-10-25T00:30:00.000Z"],
            ["America/New_York", "2026-03-08T02:30:00", "2026-03-08T07:30:00.000Z"],
            ["Australia/Sydney", "2026-10-04T02:30:00", "2026-10-03T16:30:00.000Z"],
            ["Australia/Lord_Howe", "2026-10-04T02:15:00", "2026-10-03T15:45:00.000Z"]
        ] as const;
        for (const [zone, local, expected] of cases) {
            expect(assertLocalDateTime(LocalDateTimeSchema.parse(local), TimeZoneIdSchema.parse(zone), "compatible")).toBe(expected);
        }
    });
    it("does not skip a daily alarm in the spring gap with the compatible policy", () => {
        const alarm = RecurringAlarmSchema.parse({ localTime: "02:30", timeZone: "Europe/Madrid", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], disambiguation: "compatible" });
        const first = computeNextAlarmUtc(alarm, UtcInstantSchema.parse("2026-03-28T12:00:00.000Z"));
        expect(first).toBe("2026-03-29T01:30:00.000Z");
        expect(computeNextAlarmUtc(alarm, first)).toBe("2026-03-30T00:30:00.000Z");
    });
    it("infers the end day of a shift unless it is explicit", () => {
        const base = { localDate: "2026-03-28", startLocalTime: "22:00", endLocalTime: "06:00", timeZone: "Europe/Madrid" };
        const night = { start: "2026-03-28T21:00:00.000Z", endExclusive: "2026-03-29T04:00:00.000Z" };
        const resolve = (extra: object) => resolveWorkShift(WorkShiftSchema.parse({ ...base, ...extra }));
        expect(resolve({})).toEqual(night);
        expect(resolve({ endDayOffset: 1 })).toEqual(night);
        expect(() => resolve({ endDayOffset: 0 })).toThrow(RangeError);
        expect(() => resolve({ endLocalTime: "22:00" })).toThrow(RangeError);
        expect(resolve({ endLocalTime: "22:00", endDayOffset: 1 }).endExclusive).toBe("2026-03-29T20:00:00.000Z");
        expect(resolve({ endLocalTime: "23:00", endDayOffset: 1 }).endExclusive).toBe("2026-03-29T21:00:00.000Z");
    });
    it("converts instants and local days to epoch seconds for Typesense", () => {
        expect(toEpochSeconds("2026-12-22T17:30:00.999Z")).toBe(1_797_960_600);
        expect(toEpochSeconds({ seconds: 1_797_960_600, nanoseconds: 999_000_000 })).toBe(1_797_960_600);
        expect(fromEpochSeconds(1_797_960_600)).toBe("2026-12-22T17:30:00.000Z");
        expect(() => fromEpochSeconds(1.5)).toThrow(RangeError);
        const spring = getLocalDayEpochRange("2026-03-29", TimeZoneIdSchema.parse("Europe/Madrid"));
        expect(spring.endExclusive - spring.start).toBe(23 * 3_600);
        expect(getLocalDayEpochRange("2026-03-30", TimeZoneIdSchema.parse("Europe/Madrid")).start).toBe(spring.endExclusive);
    });
    it("shows the same calendar day whatever the process time zone", () => {
        const cases = [
            ["2027-01-01", "1 de enero de 2027"],
            ["2027-03-28", "28 de marzo de 2027"],
            ["2027-12-31", "31 de diciembre de 2027"],
            ["2028-02-29", "29 de febrero de 2028"]
        ] as const;
        for (const [value, expected] of cases) expect(formatLocalDate(value, "es-ES")).toBe(expected);
    });
});
