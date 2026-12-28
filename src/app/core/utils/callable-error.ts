// frontend/src/app/core/utils/callable-error.ts
export interface CallableError {
  code: string;
  message: string;
  details?: { serverVersion?: number; serverSnapshot?: Record<string, unknown> };
}

export function toCallableError(err: unknown): CallableError {
  const e = (typeof err === 'object' && err !== null ? err : {}) as Partial<CallableError>;
  return {
    code: typeof e.code === 'string' ? e.code : 'unknown',
    message: typeof e.message === 'string' ? e.message : 'Error de sincronización',
    details: e.details ?? undefined,
  };
}
