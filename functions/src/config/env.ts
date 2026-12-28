import { z } from 'zod';
import { CanonicalTimeZoneIdSchema, TimeZoneIdSchema } from '#shared-canon';

const EnvSchema = z.object({
  APP_URL: z.string().url('APP_URL debe ser una URL válida'),
  DEFAULT_TIMEZONE: CanonicalTimeZoneIdSchema.default(TimeZoneIdSchema.parse('Europe/Madrid')),
  MAX_PAGE_SIZE: z.coerce.number().int().min(1).max(100).default(50),
  ENABLE_HARD_DELETE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Variables de entorno inválidas o faltantes:\n${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
