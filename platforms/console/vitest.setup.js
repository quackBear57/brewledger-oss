/**
 * Load fake IndexedDB before any test imports Dexie/db.
 * Must run first so Dexie uses the fake implementation.
 */
import 'fake-indexeddb/auto';

// Newer Node versions define their own unavailable localStorage, which hides jsdom's.
if (!globalThis.localStorage) {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
      setItem: (key, value) => { store.set(String(key), String(value)); },
      removeItem: (key) => { store.delete(String(key)); },
      clear: () => store.clear(),
    },
  });
}
