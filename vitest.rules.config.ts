import { defineConfig } from 'vitest/config';

// Security-rule tests run in Node against the Firestore emulator (see package.json → test:rules).
export default defineConfig({ test: { environment: 'node', include: ['rules/**/*.test.ts'], testTimeout: 20000, hookTimeout: 60000, fileParallelism: false } });
