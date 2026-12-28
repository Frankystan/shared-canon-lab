// shared-canon/src/temporal/constants/temporal.constants.ts | 1.0.0
export const TEMPORAL_FORMAT = Object.freeze({
    utcInstant: "YYYY-MM-DDTHH:mm:ss.SSSZ",
    localDate: "YYYY-MM-DD",
    localTime: "HH:mm:ss",
    localDateTime: "YYYY-MM-DDTHH:mm:ss"
} as const);

export const DEFAULT_TIME_ZONE = "UTC";
export const DEFAULT_LOCALE = "es-ES";
export const MILLISECONDS_PER_SECOND = 1_000;
export const MINUTES_PER_DAY = 1_440;
