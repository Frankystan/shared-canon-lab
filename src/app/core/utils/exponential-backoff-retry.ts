// frontend/src/app/core/utils/exponential-backoff-retry.ts
import { retry, timer, throwError } from 'rxjs';

export function exponentialBackoffRetry<T>(maxRetries = 4, baseMs = 1000) {
  return retry<T>({
    count: maxRetries,
    delay: (err, retryCount) => {
      const nonRetryable = [
        'functions/invalid-argument',
        'functions/failed-precondition',
        'functions/permission-denied',
        'functions/unauthenticated',
        'functions/already-exists',
        'functions/not-found',
      ];
      if (nonRetryable.includes(err?.code)) {
        return throwError(() => err); // Falla de inmediato sin reintentar
      }
      const delayMs = Math.min(30_000, baseMs * 2 ** (retryCount - 1)) + Math.random() * 300;
      return timer(delayMs);
    },
  });
}
