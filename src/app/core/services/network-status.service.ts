// frontend/src/app/core/services/network-status.service.ts
import { Injectable, signal } from '@angular/core';

export type NetworkQuality = 'online' | 'unstable' | 'offline';

@Injectable({ providedIn: 'root' })
export class NetworkStatusService {
  readonly status = signal<NetworkQuality>(this.computeStatus());

  constructor() {
    window.addEventListener('online', () => this.refresh());
    window.addEventListener('offline', () => this.refresh());

    const conn = (navigator as any).connection;
    conn?.addEventListener?.('change', () => this.refresh());
  }

  private refresh(): void {
    this.status.set(this.computeStatus());
  }

  private computeStatus(): NetworkQuality {
    if (!navigator.onLine) return 'offline';
    const conn = (navigator as any).connection;
    if (conn && (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g' || conn.rtt > 800)) {
      return 'unstable';
    }
    return 'online';
  }
}
