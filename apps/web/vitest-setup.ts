// Registers @testing-library/jest-dom's matchers (toHaveTextContent etc.)
// with vitest's expect, including their types.
import '@testing-library/jest-dom/vitest';
// jsdom has no IndexedDB; history.ts (Dexie) needs one to run under vitest.
import 'fake-indexeddb/auto';
