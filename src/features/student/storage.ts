import type { Attempt, StudentDashboard } from './types';

const DATABASE = 'tasmee3-student';
const VERSION = 1;

async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('attempts', { keyPath: 'id' });
      request.result.createObjectStore('dashboards');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage blocked'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function transact<T>(store: string, mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = operation(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Storage unavailable'));
    });
  } finally { db.close(); }
}

export interface AttemptStore {
  put: (attempt: Attempt) => Promise<unknown>;
  list: () => Promise<Attempt[]>;
  remove: (id: string) => Promise<unknown>;
}
export const attemptStore: AttemptStore = {
  put: attempt => transact('attempts', 'readwrite', store => store.put(attempt)),
  list: () => transact('attempts', 'readonly', store => store.getAll()),
  remove: id => transact('attempts', 'readwrite', store => store.delete(id)),
};
export const cacheDashboard = (userId: string, dashboard: StudentDashboard) =>
  transact('dashboards', 'readwrite', store => store.put(dashboard, userId));
export const readDashboard = (userId: string): Promise<StudentDashboard | undefined> =>
  transact('dashboards', 'readonly', store => store.get(userId));

export async function clearStudentCache(userId: string): Promise<void> {
  await transact('dashboards', 'readwrite', store => store.delete(userId));
  // Keep undelivered work user-scoped until this same student signs in again.
}

export async function syncAttempts(userId: string, send: (attempt: Attempt) => Promise<void>, store = attemptStore): Promise<number> {
  const pending = (await store.list()).filter(attempt => attempt.userId === userId)
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  let firstError: unknown;
  const blockedWords = new Set<string>();
  for (const attempt of pending) {
    const key = `${attempt.assignmentId}:${attempt.wordId}`;
    if (blockedWords.has(key)) continue;
    try {
      await send(attempt);
      await store.remove(attempt.id);
    } catch (error) {
      firstError ??= error;
      // A later answer must not arrive before an older pending answer for this word.
      blockedWords.add(key);
    }
  }
  if (firstError) throw firstError;
  return pending.length;
}
