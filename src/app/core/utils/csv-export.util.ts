// frontend/src/app/core/utils/csv-export.util.ts
export interface ConflictAuditRow {
  id: string;
  userId: string;
  entityType: string;
  entityId: string;
  strategy: string;
  serverVersion: number;
  resolvedAtUtc: string;
}

export function exportConflictAuditsToCsv(rows: ConflictAuditRow[], filename = 'auditoria-conflictos.csv'): void {
  const headers = ['ID', 'Usuario', 'Entidad', 'ID Entidad', 'Estrategia', 'Versión', 'Resuelto (UTC)'];
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [r.id, r.userId, r.entityType, r.entityId, r.strategy, r.serverVersion, r.resolvedAtUtc]
        .map(escape)
        .join(',')
    ),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
