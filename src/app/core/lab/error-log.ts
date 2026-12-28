import { signal } from '@angular/core';

/** Errores en pantalla: en un iPhone sin Mac no hay otra forma de ver la consola. */
export const errorLog = signal<readonly string[]>([]);

const describe = (value: unknown): string => {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

export function logError(...parts: unknown[]): void {
  const line = `${new Date().toISOString()} ${parts.map(describe).join(' ')}`;
  errorLog.update((lines) => [line, ...lines].slice(0, 50));
}

export function captureErrors(): void {
  const original = console.error.bind(console);
  console.error = (...parts: unknown[]) => {
    original(...parts);
    logError(...parts);
  };
  window.addEventListener('error', (event) => logError(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => logError(event.reason));
}
