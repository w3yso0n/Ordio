// Metro elige `client.native.ts` (SQLite) en iOS/Android y `client.web.ts` (localStorage) en web.
// Este archivo solo existe para que TypeScript resuelva `../db/client`.
export * from './client.native';
