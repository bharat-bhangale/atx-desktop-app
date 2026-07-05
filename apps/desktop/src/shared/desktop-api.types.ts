/**
 * Desktop bridge API type definitions.
 *
 * This file mirrors apps/web/src/types/desktop.ts but lives in
 * apps/desktop so the main process can also reference the same shapes.
 *
 * DO NOT import Electron types here — this file is used by the preload
 * script which runs in a sandboxed context without full Electron access.
 */

// ===== Runtime info =====

export interface DesktopRuntimeInfo {
  appVersion: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platform: 'win32' | 'darwin' | 'linux';
  arch: string;
  isPackaged: boolean;
}

// ===== API server state =====

export interface DesktopApiBaseUrl {
  /** Full URL, e.g. "http://127.0.0.1:54321". Empty string when not ready. */
  url: string;
  ready: boolean;
}

export interface DesktopServerStatus {
  status: 'starting' | 'ready' | 'error' | 'stopped';
  port?: number;
  error?: string;
}

export interface DesktopServerReadyPayload {
  url: string;
  port: number;
}

// ===== Bridge API shape =====

/**
 * The full surface area exposed to the renderer via contextBridge.
 * Matches window.atxDesktop in the renderer.
 */
export interface AtxDesktopApi {
  // Queries
  getRuntimeInfo: () => Promise<DesktopRuntimeInfo>;
  getApiBaseUrl: () => Promise<DesktopApiBaseUrl>;

  // Native dialogs
  showOpenDialog: (options?: unknown) => Promise<{ filePath: string; content: string; fileName: string } | null>;
  showSaveDialog: (options?: unknown) => Promise<string | null>;

  // Push subscriptions (return unsubscribe functions)
  onServerStatus: (callback: (status: DesktopServerStatus) => void) => () => void;
  onServerReady: (callback: (payload: DesktopServerReadyPayload) => void) => () => void;
  onMenuCommand: (callback: (command: string) => void) => () => void;
  onUpdateAvailable: (callback: (version: string) => void) => () => void;
}
