// frontend/src/app/core/services/sync-metrics.tracker.ts
import { Injectable, inject } from '@angular/core';
import { SyncTelemetryService } from './sync-telemetry.service';
import { NetworkStatusService } from './network-status.service';

@Injectable({ providedIn: 'root' })
export class SyncMetricsTracker {
  private readonly telemetry = inject(SyncTelemetryService);
  private readonly network = inject(NetworkStatusService);
  private offlineSinceMs: number | null = navigator.onLine ? null : Date.now();

  constructor() {
    window.addEventListener('offline', () => {
      this.offlineSinceMs ??= Date.now();
    });
  }

  startFlushTimer() {
    const startPerf = performance.now();
    const offlineDurationMs = this.offlineSinceMs ? Date.now() - this.offlineSinceMs : 0;
    this.offlineSinceMs = null;

    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    return {
      incSynced: () => { syncedCount += 1; },
      incConflict: () => { conflictCount += 1; },
      incFailed: () => { failedCount += 1; },
      finish: () => {
        this.telemetry.recordFlush({
          durationMs: performance.now() - startPerf,
          syncedCount,
          conflictCount,
          failedCount,
          networkQuality: `${this.network.status()} (offline ${Math.round(offlineDurationMs / 1000)}s)`,
        });
      },
    };
  }
}
