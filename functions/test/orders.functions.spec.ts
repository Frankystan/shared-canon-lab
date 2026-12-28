import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import functionsTest from 'firebase-functions-test';
import {
  createOrder,
  updateOrder,
  listOrders,
  softDeleteOrder,
  restoreOrder,
  hardDeleteOrder,
} from '../src/orders/orders.functions';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
initializeApp({ projectId: 'demo-orders-test' });

const testEnv = functionsTest();
const db = getFirestore();

const callCreate = testEnv.wrap(createOrder);
const callUpdate = testEnv.wrap(updateOrder);
const callList = testEnv.wrap(listOrders);
const callSoftDelete = testEnv.wrap(softDeleteOrder);
const callRestore = testEnv.wrap(restoreOrder);
const callHardDelete = testEnv.wrap(hardDeleteOrder);

const authUser1 = { uid: 'user-1', token: {} as any };

describe('Orders Cloud Functions (Emulador)', () => {
  beforeEach(async () => {
    const snap = await db.collection('orders').get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  });

  afterAll(() => testEnv.cleanup());

  it('ejecuta el ciclo CRUD completo respetando createdAt, updatedAt y deletedAt', async () => {
    // 1. Crear
    const created = await callCreate({
      data: { title: 'Pedido inicial', dueDate: '2026-12-30' },
      auth: authUser1,
    });
    expect(created.id).toBeTruthy();
    expect(created.deletedAt).toBeNull();
    expect(created.createdAt).toMatch(/Z$/);

    // 2. Actualizar
    const updated = await callUpdate({
      data: { id: created.id, data: { title: 'Pedido editado' } },
      auth: authUser1,
    });
    expect(updated.title).toBe('Pedido editado');
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.createdAt).getTime()
    );

    // 3. Soft delete -> desaparece del listado normal y aparece con includeDeleted: true
    const softDeleted = await callSoftDelete({
      data: { id: created.id },
      auth: authUser1,
    });
    expect(softDeleted.deletedAt).not.toBeNull();

    const activeList = await callList({
      data: { includeDeleted: false, pageSize: 10 },
      auth: authUser1,
    });
    expect(activeList.items).toHaveLength(0);

    const allList = await callList({
      data: { includeDeleted: true, pageSize: 10 },
      auth: authUser1,
    });
    expect(allList.items).toHaveLength(1);

    // 4. Restaurar -> deletedAt vuelve a null
    const restored = await callRestore({
      data: { id: created.id },
      auth: authUser1,
    });
    expect(restored.deletedAt).toBeNull();

    // 5. Hard delete -> desaparece definitivamente
    await callHardDelete({ data: { id: created.id }, auth: authUser1 });
    const afterHardDelete = await callList({
      data: { includeDeleted: true, pageSize: 10 },
      auth: authUser1,
    });
    expect(afterHardDelete.items).toHaveLength(0);
  });

  it('rechaza acceso a pedidos de otro usuario', async () => {
    const created = await callCreate({
      data: { title: 'Privado', dueDate: '2026-12-30' },
      auth: authUser1,
    });

    await expect(
      callUpdate({
        data: { id: created.id, data: { title: 'Intruso' } },
        auth: { uid: 'user-2', token: {} as any },
      })
    ).rejects.toThrow('No tienes permiso');
  });
});
