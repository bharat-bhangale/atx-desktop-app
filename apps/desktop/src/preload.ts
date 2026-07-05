/**
 * Electron Preload Script.
 *
 * Runs in a sandboxed context with access to both the DOM (renderer)
 * and a restricted set of Electron APIs. Uses contextBridge to safely
 * expose the atxDesktop API to the renderer without enabling nodeIntegration.
 *
 * Security model:
 *   - contextIsolation: true  (renderer JS cannot touch Node globals)
 *   - nodeIntegration: false  (renderer cannot require() node modules)
 *   - Only whitelisted IPC channels are forwarded
 *
 * The exposed API matches the AtxDesktopApi interface in:
 *   apps/web/src/types/desktop.ts
 *   apps/desktop/src/shared/desktop-api.types.ts
 */

import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_GET_RUNTIME_INFO,
  IPC_GET_API_BASE_URL,
  IPC_SHOW_OPEN_DIALOG,
  IPC_SHOW_SAVE_DIALOG,
  IPC_SERVER_STATUS,
  IPC_SERVER_READY,
  IPC_MENU_COMMAND,
  IPC_UPDATE_AVAILABLE,
} from './shared/ipc-channels';

import type {
  DesktopRuntimeInfo,
  DesktopApiBaseUrl,
  DesktopServerStatus,
  DesktopServerReadyPayload,
} from './shared/desktop-api.types';

// ===== Helper: safe push-subscription factory =====

/**
 * Creates an IPC listener that returns an unsubscribe function.
 * Prevents listener leaks when components unmount.
 */
function onPush<T>(
  channel: string,
  callback: (payload: T) => void,
): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) =>
    callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

// ===== Expose the bridge =====

contextBridge.exposeInMainWorld('atxDesktop', {
  // ===== Queries (renderer → main, awaitable) =====

  getRuntimeInfo: (): Promise<DesktopRuntimeInfo> =>
    ipcRenderer.invoke(IPC_GET_RUNTIME_INFO),

  getApiBaseUrl: (): Promise<DesktopApiBaseUrl> =>
    ipcRenderer.invoke(IPC_GET_API_BASE_URL),

  // ===== Native dialogs =====

  showOpenDialog: (options?: unknown) =>
    ipcRenderer.invoke(IPC_SHOW_OPEN_DIALOG, options),

  showSaveDialog: (options?: unknown) =>
    ipcRenderer.invoke(IPC_SHOW_SAVE_DIALOG, options),

  // ===== Push subscriptions (main → renderer) =====

  onServerStatus: (callback: (status: DesktopServerStatus) => void) =>
    onPush<DesktopServerStatus>(IPC_SERVER_STATUS, callback),

  onServerReady: (callback: (payload: DesktopServerReadyPayload) => void) =>
    onPush<DesktopServerReadyPayload>(IPC_SERVER_READY, callback),

  onMenuCommand: (callback: (command: string) => void) =>
    onPush<string>(IPC_MENU_COMMAND, callback),

  onUpdateAvailable: (callback: (version: string) => void) =>
    onPush<string>(IPC_UPDATE_AVAILABLE, callback),
});
