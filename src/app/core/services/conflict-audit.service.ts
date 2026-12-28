// frontend/src/app/core/services/conflict-audit.service.ts
import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  collection,
  getDocs,
  orderBy,
  query,
  where,
} from '@angular/fire/firestore';
import { getLocalDayUtcRange, TimeZoneIdSchema, toUtcInstant } from 'shared-canon';
import { ConflictAuditRow } from '../utils/csv-export.util';

@Injectable({ providedIn: 'root' })
export class ConflictAuditService {
  private readonly firestore = inject(Firestore);

  /** Resoluciones entre dos días locales, ambos incluidos. Requiere rol supervisor o admin. */
  async loadByDateRange(fromDate: string, toDate: string, timeZone: string): Promise<ConflictAuditRow[]> {
    const zone = TimeZoneIdSchema.parse(timeZone);
    const { start } = getLocalDayUtcRange(fromDate, zone);
    const { endExclusive } = getLocalDayUtcRange(toDate, zone);

    const snap = await getDocs(
      query(
        collection(this.firestore, 'conflictAudits'),
        where('resolvedAt', '>=', Timestamp.fromDate(new Date(start))),
        where('resolvedAt', '<', Timestamp.fromDate(new Date(endExclusive))),
        orderBy('resolvedAt', 'desc')
      )
    );

    return snap.docs.map((doc) => {
      const { resolvedAt, ...data } = doc.data();
      return {
        id: doc.id,
        ...(data as Omit<ConflictAuditRow, 'id' | 'resolvedAtUtc'>),
        resolvedAtUtc: toUtcInstant(resolvedAt),
      };
    });
  }
}
