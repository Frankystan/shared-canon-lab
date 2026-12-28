import { computed, inject, Injectable, signal } from '@angular/core';
import { Auth, onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from '@angular/fire/auth';
import { DeadLetterQueueService } from '../services/dead-letter-queue.service';
import { OrdersService } from '../services/orders.service';
import { OutboxService } from '../services/outbox.service';
import { PushService } from '../services/push.service';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(Auth);
  private readonly outbox = inject(OutboxService);
  private readonly dlq = inject(DeadLetterQueueService);
  private readonly orders = inject(OrdersService);
  private readonly push = inject(PushService);

  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  readonly uid = computed(() => this.user()?.uid ?? null);

  constructor() {
    onAuthStateChanged(this.auth, (user) => {
      this.user.set(user);
      this.ready.set(true);
      if (user) void this.outbox.flush();
    });
    // iOS suspende la página al bloquear: al volver se retoma la cola
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.user()) void this.outbox.flush();
    });
  }

  async login(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email, password);
  }

  async logout(): Promise<void> {
    await this.push.release(); // Con la sesión aún abierta: la baja la exige
    await this.dlq.clearAllOfflineStores();
    this.orders.reset();
    await signOut(this.auth);
  }
}
