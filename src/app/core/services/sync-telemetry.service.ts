// frontend/src/app/core/services/sync-telemetry.service.ts
import { Injectable, inject } from '@angular/core';
import { Analytics, logEvent } from '@angular/fire/analytics';

export interface SyncFlushMetrics {
  durationMs: number;
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  networkQuality: string;
}

@Injectable({ providedIn: 'root' })
export class SyncTelemetryService {
  private readonly analytics = inject(Analytics);

  recordFlush(metrics: SyncFlushMetrics): void {
    logEvent(this.analytics, 'offline_outbox_flush', {
      duration_ms: Math.round(metrics.durationMs),
      synced_count: metrics.syncedCount,
      conflict_count: metrics.conflictCount,
      failed_count: metrics.failedCount,
      network_quality: metrics.networkQuality,
    });
  }
}
