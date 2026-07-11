/**
 * Shared IPC channel schemas — validated with Zod on both sides of the bridge.
 *
 * Channel naming convention:
 *   invoke channels  → 'atx:<noun>:<verb>'   (renderer → main, returns a value)
 *   on     channels  → 'atx:<noun>:<event>'  (main → renderer, pushed events)
 */

import { z } from 'zod';

// ===== Invoke channels (ipcRenderer.invoke / ipcMain.handle) =====

/** atx:runtime:get-info — returns Electron/Node/Chrome/app version info */
export const RuntimeInfoSchema = z.object({
  appVersion: z.string(),
  electronVersion: z.string(),
  chromeVersion: z.string(),
  nodeVersion: z.string(),
  platform: z.enum(['win32', 'darwin', 'linux']),
  arch: z.string(),
  isPackaged: z.boolean(),
});
export type RuntimeInfo = z.infer<typeof RuntimeInfoSchema>;

/** atx:api:get-base-url — returns the local Express server base URL */
export const ApiBaseUrlSchema = z.object({
  url: z.string(),
  ready: z.boolean(),
});
export type ApiBaseUrl = z.infer<typeof ApiBaseUrlSchema>;

/** atx:dialog:open — file open dialog result */
export const OpenDialogResultSchema = z.union([
  z.object({
    filePath: z.string(),
    fileName: z.string(),
    content: z.string(),
  }),
  z.null(),
]);
export type OpenDialogResult = z.infer<typeof OpenDialogResultSchema>;

/** atx:dialog:save — file save dialog result (returns chosen path or null) */
export const SaveDialogResultSchema = z.union([z.string(), z.null()]);
export type SaveDialogResult = z.infer<typeof SaveDialogResultSchema>;

// ===== Event channels (ipcMain.emit / ipcRenderer.on) =====

/** atx:server:status — pushed from main whenever the API server state changes */
export const ServerStatusSchema = z.object({
  status: z.enum(['starting', 'ready', 'error', 'stopped']),
  port: z.number().optional(),
  error: z.string().optional(),
});
export type ServerStatus = z.infer<typeof ServerStatusSchema>;

/** atx:server:ready — one-shot event pushed once the API server is ready */
export const ServerReadyPayloadSchema = z.object({
  url: z.string(),
  port: z.number(),
});
export type ServerReadyPayload = z.infer<typeof ServerReadyPayloadSchema>;

/** atx:menu:command — menu command identifier strings */
export const MenuCommandSchema = z.enum([
  'NEW_REQUEST',
  'NEW_COLLECTION',
  'OPEN_SETTINGS',
  'IMPORT_POSTMAN',
  'TOGGLE_AI',
  'CHECK_FOR_UPDATES',
  'OPEN_DEVTOOLS',
]);
export type MenuCommand = z.infer<typeof MenuCommandSchema>;

// ===== IPC Channel Name Constants =====

export const IPC = {
  // invoke
  GET_RUNTIME_INFO: 'atx:runtime:get-info',
  GET_API_BASE_URL: 'atx:api:get-base-url',
  SHOW_OPEN_DIALOG: 'atx:dialog:open',
  SHOW_SAVE_DIALOG: 'atx:dialog:save',

  // events (main → renderer)
  SERVER_STATUS: 'atx:server:status',
  SERVER_READY: 'atx:server:ready',
  MENU_COMMAND: 'atx:menu:command',
  UPDATE_AVAILABLE: 'atx:update:available',
} as const;
