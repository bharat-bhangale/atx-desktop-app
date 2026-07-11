/**
 * Electron Preload Script — the secure bridge between the main process and the renderer.
 *
 * Security model:
 *   - nodeIntegration: false  (renderer cannot access Node.js APIs directly)
 *   - contextIsolation: true  (renderer and preload run in separate contexts)
 *   - contextBridge          (only the explicitly listed APIs are exposed)
 *
 * The renderer accesses these via window.atxDesktop (see apps/web/src/types/desktop.ts).
 *
 * IPC pattern:
 *   invoke channels → ipcRenderer.invoke() — renderer calls main, awaits a response
 *   event channels  → ipcRenderer.on()     — main pushes events to the renderer
 *
 * IMPORTANT: Every listener added here MUST be cleaned up. We return an unsubscribe
 * function for every event subscription to prevent memory leaks in React's useEffect.
 */

import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-schemas';
import type {
  RuntimeInfo,
  ApiBaseUrl,
  OpenDialogResult,
  SaveDialogResult,
  ServerStatus,
  ServerReadyPayload,
  MenuCommand,
} from '../shared/ipc-schemas';
import type { AtxDesktopApi } from '../shared/desktop-api.types';

// ===== Type-safe helper for one-time event subscriptions =====

function onceEvent<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
    callback(payload);
  };
  ipcRenderer.once(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

function onEvent<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
    callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

// ===== Bridge implementation =====

const desktopApi: AtxDesktopApi = {
  // ── Invoke: runtime info ──────────────────────────────────────────────
  getRuntimeInfo: (): Promise<RuntimeInfo> =>
    ipcRenderer.invoke(IPC.GET_RUNTIME_INFO) as Promise<RuntimeInfo>,

  // ── Invoke: API base URL ──────────────────────────────────────────────
  getApiBaseUrl: (): Promise<ApiBaseUrl> =>
    ipcRenderer.invoke(IPC.GET_API_BASE_URL) as Promise<ApiBaseUrl>,

  // ── Invoke: native file dialogs ───────────────────────────────────────
  showOpenDialog: (options): Promise<OpenDialogResult> =>
    ipcRenderer.invoke(IPC.SHOW_OPEN_DIALOG, options) as Promise<OpenDialogResult>,

  showSaveDialog: (options): Promise<SaveDialogResult> =>
    ipcRenderer.invoke(IPC.SHOW_SAVE_DIALOG, options) as Promise<SaveDialogResult>,

  // ── Events: server lifecycle ──────────────────────────────────────────
  onServerStatus: (callback: (status: ServerStatus) => void): (() => void) =>
    onEvent<ServerStatus>(IPC.SERVER_STATUS, callback),

  onServerReady: (callback: (payload: ServerReadyPayload) => void): (() => void) =>
    onceEvent<ServerReadyPayload>(IPC.SERVER_READY, callback),

  // ── Events: menu commands ─────────────────────────────────────────────
  onMenuCommand: (callback: (command: MenuCommand) => void): (() => void) =>
    onEvent<MenuCommand>(IPC.MENU_COMMAND, callback),

  // ── Events: auto-updater ─────────────────────────────────────────────
  onUpdateAvailable: (callback: (version: string) => void): (() => void) =>
    onEvent<string>(IPC.UPDATE_AVAILABLE, callback),
};

// ===== Expose to renderer =====
contextBridge.exposeInMainWorld('atxDesktop', desktopApi);
