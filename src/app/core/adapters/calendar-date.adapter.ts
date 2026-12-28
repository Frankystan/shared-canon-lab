import { Inject, Injectable, Optional, Provider } from '@angular/core';
import {
  DateAdapter,
  MAT_DATE_FORMATS,
  MAT_DATE_LOCALE,
  MatDateFormats,
} from '@angular/material/core';
import type { LocalDate } from 'shared-canon';

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const INVALID_DATE = 'INVALID_DATE' as LocalDate;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

function range<T>(length: number, valueFn: (index: number) => T): T[] {
  return Array.from({ length }, (_, i) => valueFn(i));
}

export const CALENDAR_DATE_FORMATS: MatDateFormats = {
  parse: {
    dateInput: 'YYYY-MM-DD',
  },
  display: {
    dateInput: 'YYYY-MM-DD',
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  },
};

@Injectable()
export class CalendarDateAdapter extends DateAdapter<LocalDate> {
  constructor(@Optional() @Inject(MAT_DATE_LOCALE) matDateLocale?: string) {
    super();
    this.setLocale(matDateLocale ?? 'es-ES');
  }

  private toLocalDate(date: LocalDate): Date {
    const match = ISO_DATE_REGEX.exec(date);
    if (!match) return new Date(NaN);
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const d = new Date(0);
    d.setFullYear(year, month, day);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private fromLocalDate(d: Date): LocalDate {
    if (Number.isNaN(d.getTime())) return INVALID_DATE;
    return `${pad4(d.getFullYear())}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` as LocalDate;
  }

  getYear(date: LocalDate): number {
    return this.toLocalDate(date).getFullYear();
  }

  getMonth(date: LocalDate): number {
    return this.toLocalDate(date).getMonth();
  }

  getDate(date: LocalDate): number {
    return this.toLocalDate(date).getDate();
  }

  getDayOfWeek(date: LocalDate): number {
    return this.toLocalDate(date).getDay();
  }

  getMonthNames(style: 'long' | 'short' | 'narrow'): string[] {
    const dtf = new Intl.DateTimeFormat(this.locale, { month: style, timeZone: 'UTC' });
    return range(12, (i) => dtf.format(new Date(Date.UTC(2026, i, 1))));
  }

  getDateNames(): string[] {
    return range(31, (i) => String(i + 1));
  }

  getDayOfWeekNames(style: 'long' | 'short' | 'narrow'): string[] {
    const dtf = new Intl.DateTimeFormat(this.locale, { weekday: style, timeZone: 'UTC' });
    // 2026-01-04 es domingo (índice 0)
    return range(7, (i) => dtf.format(new Date(Date.UTC(2026, 0, 4 + i))));
  }

  getYearName(date: LocalDate): string {
    return String(this.getYear(date));
  }

  getFirstDayOfWeek(): number {
    // 1 = lunes (estándar en España/Europa); cambia a 0 para domingo
    return 1;
  }

  getNumDaysInMonth(date: LocalDate): number {
    const year = this.getYear(date);
    const month = this.getMonth(date);
    return new Date(year, month + 1, 0).getDate();
  }

  clone(date: LocalDate): LocalDate {
    return date;
  }

  createDate(year: number, month: number, date: number): LocalDate {
    if (month < 0 || month > 11) {
      throw new Error(`Mes inválido: ${month}. Debe estar entre 0 y 11.`);
    }
    if (date < 1) {
      throw new Error(`Día inválido: ${date}. Debe ser mayor o igual a 1.`);
    }
    const d = new Date(0);
    d.setFullYear(year, month, date);
    d.setHours(0, 0, 0, 0);

    // Comprueba desbordamientos (ej. 31 de febrero)
    if (d.getMonth() !== month || d.getDate() !== date) {
      throw new Error(`Fecha inválida: ${year}-${month + 1}-${date}`);
    }
    return this.fromLocalDate(d);
  }

  today(): LocalDate {
    return this.fromLocalDate(new Date());
  }

  parse(value: unknown): LocalDate | null {
    if (value == null || value === '') return null;
    if (typeof value === 'string') {
      const trimmed = value.trim() as LocalDate;
      return this.isValid(trimmed) ? trimmed : INVALID_DATE;
    }
    if (value instanceof Date) {
      return this.fromLocalDate(value);
    }
    return INVALID_DATE;
  }

  format(date: LocalDate, displayFormat: unknown): string {
    if (!this.isValid(date)) {
      throw new Error('CalendarDateAdapter: no se puede formatear una fecha inválida.');
    }
    if (displayFormat === 'YYYY-MM-DD') {
      return date;
    }
    const d = this.toLocalDate(date);
    const options =
      typeof displayFormat === 'object' && displayFormat !== null
        ? (displayFormat as Intl.DateTimeFormatOptions)
        : undefined;
    return new Intl.DateTimeFormat(this.locale, options).format(d);
  }

  addCalendarYears(date: LocalDate, years: number): LocalDate {
    return this.addCalendarMonths(date, years * 12);
  }

  addCalendarMonths(date: LocalDate, months: number): LocalDate {
    const year = this.getYear(date);
    const month = this.getMonth(date);
    const day = this.getDate(date);

    const targetMonthDate = new Date(0);
    targetMonthDate.setFullYear(year, month + months, 1);
    targetMonthDate.setHours(0, 0, 0, 0);

    const maxDay = new Date(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth() + 1,
      0
    ).getDate();

    return this.createDate(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth(),
      Math.min(day, maxDay)
    );
  }

  addCalendarDays(date: LocalDate, days: number): LocalDate {
    const d = this.toLocalDate(date);
    d.setDate(d.getDate() + days);
    return this.fromLocalDate(d);
  }

  toIso8601(date: LocalDate): string {
    return date;
  }

  isDateInstance(obj: unknown): boolean {
    return typeof obj === 'string' && (obj === INVALID_DATE || ISO_DATE_REGEX.test(obj));
  }

  isValid(date: LocalDate): boolean {
    if (typeof date !== 'string') return false;
    const match = ISO_DATE_REGEX.exec(date);
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const d = this.toLocalDate(date);

    return (
      !Number.isNaN(d.getTime()) &&
      d.getFullYear() === year &&
      d.getMonth() === month &&
      d.getDate() === day
    );
  }

  invalid(): LocalDate {
    return INVALID_DATE;
  }
}

export function provideCalendarDateAdapter(locale = 'es-ES'): Provider[] {
  return [
    { provide: MAT_DATE_LOCALE, useValue: locale },
    { provide: DateAdapter, useClass: CalendarDateAdapter, deps: [MAT_DATE_LOCALE] },
    { provide: MAT_DATE_FORMATS, useValue: CALENDAR_DATE_FORMATS },
  ];
}
