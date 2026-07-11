/**
 * AtxDesktopApi interface — the shape of window.atxDesktop exposed via contextBridge.
 *
 * This file mirrors apps/web/src/types/desktop.ts but lives in the desktop package
 * so the main process and preload can reference the same type without importing
 * from the web package.
 *
 * IMPORTANT: Keep this in sync with apps/web/src/types/desktop.ts manually.
 * The web package must NOT import from apps/desktop (no Electron in the renderer).
 */

import type {
  RuntimeInfo,
  ApiBaseUrl,
  OpenDialogResult,
  SaveDialogResult,
  ServerStatus,
  ServerReadyPayload,
  MenuCommand,
} from './ipc-schemas';

export type { RuntimeInfo, ApiBaseUrl, OpenDialogResult, SaveDialogResult, ServerStatus, ServerReadyPayload, MenuCommand };

/**
 * The full API exposed by the Electron preload via contextBridge.
 * Accessible in the renderer as window.atxDesktop.
 */
export interface AtxDesktopApi {
  /** Returns Electron/Node/Chrome/app version info. */
  getRuntimeInfo: () => Promise<RuntimeInfo>;

  /** Returns the local API server base URL. May return ready=false while starting. */
  getApiBaseUrl: () => Promise<ApiBaseUrl>;

  /**
   * Opens a native file open dialog filtered to JSON/YAML files.
   * Returns the selected file path, name, and contents — or null if cancelled.
   */
  showOpenDialog: (options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<OpenDialogResult>;

  /**
   * Opens a native file save dialog.
   * Returns the chosen file path — or null if cancelled.
   */
  showSaveDialog: (options?: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<SaveDialogResult>;

  /**
   * Subscribes to server status change events pushed from the main process.
   * Returns an unsubscribe function. Call it in a React useEffect cleanup.
   */
  onServerStatus: (callback: (status: ServerStatus) => void) => () => void;

  /**
   * Subscribes to the one-shot "server ready" event.
   * Returns an unsubscribe function.
   */
  onServerReady: (callback: (payload: ServerReadyPayload) => void) => () => void;

  /**
   * Subscribes to native menu command events.
   * Returns an unsubscribe function.
   */
  onMenuCommand: (callback: (command: MenuCommand) => void) => () => void;

  /**
   * Subscribes to auto-updater "update available" events.
   * Returns an unsubscribe function.
   */
  onUpdateAvailable: (callback: (version: string) => void) => () => void;
}
