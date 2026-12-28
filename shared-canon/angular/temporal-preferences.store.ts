// shared-canon/angular/temporal-preferences.store.ts | 1.0.0
import { computed, Injectable, signal } from "@angular/core";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, TimeZoneIdSchema } from "shared-canon";
import type { TimeZoneId } from "shared-canon";

@Injectable({ providedIn: "root" })
export class TemporalPreferencesStore {
    private readonly browserZone = this.detectBrowserZone();
    private readonly preferredZone = signal<TimeZoneId | null>(null);
    private readonly preferredLocale = signal(DEFAULT_LOCALE);

    readonly timeZone = computed(() => this.preferredZone() ?? this.browserZone);
    readonly locale = this.preferredLocale.asReadonly();

    setTimeZone(value: string): void {
        this.preferredZone.set(TimeZoneIdSchema.parse(value));
    }

    setLocale(value: string): void {
        if (!Intl.DateTimeFormat.supportedLocalesOf([value]).length) throw new RangeError(`Unsupported locale: ${value}`);
        this.preferredLocale.set(value);
    }

    resetTimeZone(): void {
        this.preferredZone.set(null);
    }

    private detectBrowserZone(): TimeZoneId {
        try {
            return TimeZoneIdSchema.parse(Intl.DateTimeFormat().resolvedOptions().timeZone);
        } catch {
            return TimeZoneIdSchema.parse(DEFAULT_TIME_ZONE);
        }
    }
}
