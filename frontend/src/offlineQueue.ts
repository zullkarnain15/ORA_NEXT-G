/* global IDBDatabase, indexedDB */

import { api } from './api';

export interface QueuedActivity {
  id: string;
  payload: {
    activity_id: string;
    idempotency_key: string;
    source_system: string;
    started_at: string;
    ended_at: string;
    duration_seconds: number;
    distance_km: number;
  };
  created_at: string;
}

const DATABASE = 'ora-next-g';
const STORE = 'activity-queue';

function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function queueActivity(
  payload: QueuedActivity['payload'],
): Promise<void> {
  const db = await openQueue();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put({
      id: payload.idempotency_key,
      payload,
      created_at: new Date().toISOString(),
    });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  db.close();
}

export async function listQueued(): Promise<QueuedActivity[]> {
  const db = await openQueue();
  const values = await new Promise<QueuedActivity[]>((resolve, reject) => {
    const request = db
      .transaction(STORE, 'readonly')
      .objectStore(STORE)
      .getAll();
    request.onsuccess = () => resolve(request.result as QueuedActivity[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return values.sort((left, right) =>
    left.created_at.localeCompare(right.created_at),
  );
}

export async function syncQueued(): Promise<{
  acknowledged: number;
  remaining: number;
}> {
  let acknowledged = 0;
  for (const item of await listQueued()) {
    try {
      await api.submitActivity(item.payload);
      const db = await openQueue();
      await new Promise<void>((resolve, reject) => {
        const request = db
          .transaction(STORE, 'readwrite')
          .objectStore(STORE)
          .delete(item.id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
      db.close();
      acknowledged += 1;
    } catch {
      break;
    }
  }
  return { acknowledged, remaining: (await listQueued()).length };
}
