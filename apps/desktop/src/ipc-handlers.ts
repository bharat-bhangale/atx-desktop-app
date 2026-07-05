/**
 * IPC Handlers — registers all ipcMain handlers and wires server-manager events
 * to the renderer via webContents.send().
 *
 * Handlers registered here:
 *   atx:getRuntimeInfo     → returns Electron/Node/Chrome/app version info
 *   atx:getApiBaseUrl      → returns { url, ready } for the local API server
 *   dialog:showOpenDialog  → shows native open-file dialog, returns file content
 *   dialog:showSaveDialog  → shows native save-file dialog, returns chosen path
 *
 * Push events forwarded from server-manager:
 *   server:status  → periodic status updates
 *   server:ready   → one-shot ready event with { url, port }
 *
 * Push events from menu.ts:
 *   menu:command   → native menu item activations forwarded to renderer
 */

import { ipcMain, dialog, app, BrowserWindow } from 'electron';
import fs from 'fs';
import {
  IPC_GET_RUNTIME_INFO,
  IPC_GET_API_BASE_URL,
  IPC_SHOW_OPEN_DIALOG,
  IPC_SHOW_SAVE_DIALOG,
  IPC_SERVER_STATUS,
  IPC_SERVER_READY,
} from './shared/ipc-channels';
import { getApiState, onServerStatus, onServerReady } from './server-manager';
import { getMainWindow } from './window-manager';
import type { DesktopRuntimeInfo } from './shared/desktop-api.types';

// ===== Helper: send to renderer if window is available =====

function sendToRenderer(channel: string, payload: unknown): void {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

// ===== Registration =====

export function registerIpcHandlers(): void {
  // ===== atx:getRuntimeInfo =====
  ipcMain.handle(IPC_GET_RUNTIME_INFO, (): DesktopRuntimeInfo => {
    const versions = process.versions;
    return {
      appVersion: app.getVersion(),
      electronVersion: versions.electron ?? '',
      chromeVersion: versions.chrome ?? '',
      nodeVersion: versions.node ?? '',
      platform: process.platform as DesktopRuntimeInfo['platform'],
      arch: process.arch,
      isPackaged: app.isPackaged,
    };
  });

  // ===== atx:getApiBaseUrl =====
  ipcMain.handle(IPC_GET_API_BASE_URL, () => {
    return getApiState();
  });

  // ===== dialog:showOpenDialog =====
  ipcMain.handle(IPC_SHOW_OPEN_DIALOG, async (_event, options?: Electron.OpenDialogOptions) => {
    const win = getMainWindow() ?? BrowserWindow.getFocusedWindow();
    const dialogOptions: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      filters: [
        { name: 'Postman Collection / OpenAPI', extensions: ['json', 'yaml', 'yml'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      ...options,
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || !result.filePaths[0]) return null;

    const filePath = result.filePaths[0];
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const fileName = filePath.split(/[\\/]/).pop() ?? 'file';
      return { filePath, content, fileName };
    } catch (err) {
      console.error('[IPC] Failed to read file:', err);
      return null;
    }
  });

  // ===== dialog:showSaveDialog =====
  ipcMain.handle(IPC_SHOW_SAVE_DIALOG, async (_event, options?: Electron.SaveDialogOptions) => {
    const win = getMainWindow() ?? BrowserWindow.getFocusedWindow();
    const dialogOptions: Electron.SaveDialogOptions = {
      filters: [
        { name: 'JSON', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      ...options,
    };
    const result = win
      ? await dialog.showSaveDialog(win, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);

    return result.canceled ? null : (result.filePath ?? null);
  });

  // ===== Wire server-manager events → renderer push =====

  onServerStatus((status) => {
    sendToRenderer(IPC_SERVER_STATUS, status);
  });

  onServerReady((url, port) => {
    sendToRenderer(IPC_SERVER_READY, { url, port });
  });

  console.log('[IPC] All handlers registered');
}

/**
 * Removes all ipcMain handlers.
 * Call on app quit to avoid memory leaks in tests.
 */
export function unregisterIpcHandlers(): void {
  ipcMain.removeHandler(IPC_GET_RUNTIME_INFO);
  ipcMain.removeHandler(IPC_GET_API_BASE_URL);
  ipcMain.removeHandler(IPC_SHOW_OPEN_DIALOG);
  ipcMain.removeHandler(IPC_SHOW_SAVE_DIALOG);
}
