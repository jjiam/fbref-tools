// What other modules may import from infrastructure/storage/ (re-exports only).
export { backupSection } from './backup.js';
export { KEYS, ensureSchema, onChange, readList, readMap, readObj, write } from './storage.js';
