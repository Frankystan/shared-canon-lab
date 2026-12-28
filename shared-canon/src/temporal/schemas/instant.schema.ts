// shared-canon/src/temporal/schemas/instant.schema.ts | 1.0.0
import { z } from "zod";

export const UtcInstantSchema = z.iso.datetime({ precision: 3 })
    .brand<"UtcInstant">();

export const UtcInstantInputSchema = z.union([
    UtcInstantSchema,
    z.iso.datetime({ offset: true, precision: 3 }),
    z.date()
]);

export type UtcInstantInput = z.input<typeof UtcInstantInputSchema>;
