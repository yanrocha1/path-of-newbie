/** What the window's storage had right before main emptied it. */
export type StorageCopy = { readonly id: string; readonly entries: readonly [string, string][] }

// In the browser's database, which the emptying leaves alone and which outlives the app: the window's
// storage reaches the disk only many seconds after a change.
const DATABASE = 'poe2-storage-copy'
const STORE = 'copy'
const KEY = 'latest'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('the copy of the storage is in use'))
  })
}

/** Resolves only once it is on the disk. */
async function change<T>(act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite', { durability: 'strict' })
      const request = act(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

export async function keepStorageCopy(copy: StorageCopy): Promise<void> {
  await change((store) => store.put(copy, KEY))
}

export async function readStorageCopy(): Promise<StorageCopy | null> {
  return (await change<StorageCopy | undefined>((store) => store.get(KEY))) ?? null
}

export async function dropStorageCopy(): Promise<void> {
  await change((store) => store.delete(KEY))
}
