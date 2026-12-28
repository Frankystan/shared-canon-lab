// frontend/src/app/core/services/persisted-state.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject, debounceTime, distinctUntilChanged } from 'rxjs';

export interface SyncUiState {
  lastSyncedAtUtc: string | null;
  autoSyncEnabled: boolean;
}

@Injectable({ providedIn: 'root' })
export class PersistedStateService {
  private readonly KEY = 'sync_ui_state';
  private readonly state$ = new BehaviorSubject<SyncUiState>(this.restore());

  readonly snapshot$ = this.state$.asObservable();

  constructor() {
    this.state$
      .pipe(
        debounceTime(300),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
      )
      .subscribe((state) => localStorage.setItem(this.KEY, JSON.stringify(state)));
  }

  patch(partial: Partial<SyncUiState>): void {
    this.state$.next({ ...this.state$.value, ...partial });
  }

  private restore(): SyncUiState {
    const raw = localStorage.getItem(this.KEY);
    return raw ? JSON.parse(raw) : { lastSyncedAtUtc: null, autoSyncEnabled: true };
  }
}
