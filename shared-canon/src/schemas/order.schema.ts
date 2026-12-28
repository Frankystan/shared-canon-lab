// shared-canon/src/schemas/order.schema.ts
import { z } from "zod";
import { LocalDateSchema, StoredUtcInstantSchema, UtcInstantSchema } from "../temporal/index.js";

const MAX_RANGE_DAYS = 366;

export const OrderSchema = z.object({
    id: z.string().min(1),
    userId: z.string().min(1),
    title: z.string().min(1).max(200),
    dueDate: LocalDateSchema,
    createdAt: StoredUtcInstantSchema,
    updatedAt: StoredUtcInstantSchema,
    deletedAt: StoredUtcInstantSchema.nullable()
});

export const CreateOrderSchema = OrderSchema.pick({
    title: true,
    dueDate: true
});

export const UpdateOrderSchema = CreateOrderSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    "Debes enviar al menos un campo para actualizar"
);

export const OrderDateFieldSchema = z.enum(["createdAt", "updatedAt", "deletedAt"]);
export const OrderSortFieldSchema = z.enum(["createdAt", "updatedAt", "dueDate"]);
export const SortDirectionSchema = z.enum(["asc", "desc"]);

export const OrderCursorSchema = z.object({
    sortValue: z.string().min(1),
    id: z.string().min(1)
});

export const OrderQuerySchema = z
    .object({
        dateField: OrderDateFieldSchema.default("createdAt"),
        startUtc: UtcInstantSchema.optional(),
        endUtc: UtcInstantSchema.optional(),
        sortBy: OrderSortFieldSchema.default("createdAt"),
        sortDirection: SortDirectionSchema.default("desc"),
        includeDeleted: z.boolean().default(false),
        pageSize: z.number().int().min(1).max(100).default(20),
        cursor: OrderCursorSchema.optional()
    })
    .refine((q) => q.dateField !== "deletedAt" || !(q.startUtc || q.endUtc) || q.includeDeleted, {
        path: ["includeDeleted"],
        message: "Un rango sobre deletedAt exige includeDeleted: true"
    })
    .superRefine(({ startUtc, endUtc }, ctx) => {
        if (!startUtc || !endUtc) return;
        const days = (Date.parse(endUtc) - Date.parse(startUtc)) / 86_400_000;
        if (days <= 0) {
            ctx.addIssue({
                code: "custom",
                path: ["endUtc"],
                message: "endUtc debe ser posterior a startUtc"
            });
        } else if (days > MAX_RANGE_DAYS) {
            ctx.addIssue({
                code: "custom",
                path: ["endUtc"],
                message: `El rango no puede superar ${MAX_RANGE_DAYS} días`
            });
        }
    });

export const PaginatedOrdersResponseSchema = z.object({
    items: z.array(OrderSchema),
    nextCursor: OrderCursorSchema.nullable(),
    hasMore: z.boolean()
});

export type Order = z.infer<typeof OrderSchema>;
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
export type UpdateOrderInput = z.infer<typeof UpdateOrderSchema>;
export type OrderDateField = z.infer<typeof OrderDateFieldSchema>;
export type OrderSortField = z.infer<typeof OrderSortFieldSchema>;
export type SortDirection = z.infer<typeof SortDirectionSchema>;
export type OrderCursor = z.infer<typeof OrderCursorSchema>;
export type OrderQuery = z.infer<typeof OrderQuerySchema>;
export type PaginatedOrdersResponse = z.infer<typeof PaginatedOrdersResponseSchema>;
