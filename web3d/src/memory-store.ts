const DB_NAME = 'pet-local-memory';
const STORE = 'conversations';
const DB_VERSION = 1;
export interface MemoryEntry { id: string; role: 'user' | 'assistant'; content: string; timestamp: number; }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export class MemoryStore {
  async add(entry: MemoryEntry): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const request = store.getAll();
      request.onsuccess = () => {
        const entries = [...(request.result as MemoryEntry[]), entry].sort((a, b) => a.timestamp - b.timestamp);
        const sizeOf = (items: MemoryEntry[]): number => new TextEncoder().encode(JSON.stringify(items)).byteLength;
        while (entries.length > 1 && sizeOf(entries) > 5 * 1024 * 1024) store.delete(entries.shift()!.id);
        store.put(entry);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    }).finally(() => db.close());
  }
  async all(): Promise<MemoryEntry[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result as MemoryEntry[]).sort((a, b) => a.timestamp - b.timestamp));
      request.onerror = () => reject(request.error ?? new Error('IndexedDB read failed'));
      tx.oncomplete = () => db.close();
    });
  }
  async clear(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear failed'));
    }).finally(() => db.close());
  }
}
