/**
 * ATX Desktop — Electron Main Process
 *
 * Startup sequence:
 *   1. Set ATX_RUNTIME_MODE=desktop and ATX_DB_PATH before any imports
 *   2. app.whenReady() → createWindow() → buildMenu()
 *   3. startApiServer() — imports and calls startServer() from @atx/api in-process
 *   4. Once the server resolves its port, push IPC.SERVER_READY to the renderer
 *   5. Load the renderer: dev → http://localhost:5173, prod → file://…/renderer/index.html
 *   6. On app.quit → closeDatabase()
 *
 * Security:
 *   - nodeIntegration: false
 *   - contextIsolation: true
 *   - Preload: preload.js exposes only the explicitly listed window.atxDesktop API
 *   - Navigation guard: prevents the window from loading external URLs
 *   - Popup guard: prevents new-window creation (opens externally in browser instead)
 */

// ── Step 1: Set runtime env vars BEFORE any other imports ────────────────────
// This must happen before importing @atx/api so runtime.ts reads the correct value.

import path from 'path';
import { app } from 'electron';

const userDataPath = app.getPath('userData');
const dbPath = path.join(userDataPath, 'atx.db');

process.env['ATX_RUNTIME_MODE'] = 'desktop';
process.env['ATX_DB_PATH'] = dbPath;

// The API server needs a FRONTEND_URL even in desktop mode — use a wildcard
// since requests come from the same origin (file:// or localhost:5173 in dev)
if (!process.env['FRONTEND_URL']) {
  process.env['FRONTEND_URL'] = 'http://localhost:5173';
}

// ── Step 2: Normal imports ────────────────────────────────────────────────────

import {
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
} from 'electron';
import fs from 'fs';

import { IPC } from '../shared/ipc-schemas';
import type { RuntimeInfo, ApiBaseUrl } from '../shared/ipc-schemas';
import { buildMenu } from './menu';
import { initAutoUpdater } from './updater';

// ── State ─────────────────────────────────────────────────────────────────────

let mainWindow: BrowserWindow | null = null;
let apiPort: number | null = null;
let apiReady = false;

// ── Helpers ───────────────────────────────────────────────────────────────────

function isDev(): boolean {
  return !app.isPackaged;
}

function getRendererUrl(): string {
  if (isDev()) {
    return 'http://localhost:5173';
  }
  // In packaged builds, the web app is bundled into extraResources/renderer/
  const rendererPath = path.join(process.resourcesPath, 'renderer', 'index.html');
  return `file://${rendererPath}`;
}

function getPreloadPath(): string {
  // __dirname is apps/desktop/dist/src/ — preload.js is compiled to the same directory
  return path.join(__dirname, 'preload.js');
}

// ── Window creation ───────────────────────────────────────────────────────────

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false, // Show after content is ready (avoids flash)
    backgroundColor: '#0f0f13', // Match --color-bg-base
    title: 'ATX — AI-Powered API Testing',
    titleBarStyle: 'default',
    webPreferences: {
      preload: getPreloadPath(),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // Required for preload to use require() for shared modules
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Show the window gracefully once the DOM is ready
  win.once('ready-to-show', () => {
    win.show();
    if (isDev()) {
      win.webContents.openDevTools();
    }
  });

  // ── Navigation guard ──────────────────────────────────────────────────────
  // Prevent in-app navigation to external URLs
  win.webContents.on('will-navigate', (event, url) => {
    const appUrl = isDev() ? 'http://localhost:5173' : `file://`;
    if (!url.startsWith(appUrl) && !url.startsWith('file://')) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  // ── Popup guard ───────────────────────────────────────────────────────────
  // Open any new-window requests in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow = win;
  return win;
}

// ── API Server startup ────────────────────────────────────────────────────────

/**
 * Safely sends an IPC event to the main window.
 * Guards against the "Object has been destroyed" error that occurs when
 * Electron starts shutting down while the API server is still starting.
 */
function safeWebContentsSend(channel: string, ...args: unknown[]): void {
  const win = mainWindow;
  if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
    win.webContents.send(channel, ...args);
  }
}

async function startApiServer(): Promise<void> {
  console.log('[main] Starting embedded API server…');

  // Push "starting" status to renderer
  safeWebContentsSend(IPC.SERVER_STATUS, { status: 'starting' });

  try {
    // Use require() to load the API server module after env vars are set.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const apiModule = require('@atx/api') as { startServer: () => Promise<number> };
    const port = await apiModule.startServer();

    apiPort = port;
    apiReady = true;

    const url = `http://127.0.0.1:${port}`;
    console.log(`[main] API server ready at ${url}`);

    // Push "ready" status + one-shot ready event to renderer
    safeWebContentsSend(IPC.SERVER_STATUS, { status: 'ready', port });
    safeWebContentsSend(IPC.SERVER_READY, { url, port });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[main] Failed to start API server:', message);

    safeWebContentsSend(IPC.SERVER_STATUS, { status: 'error', error: message });

    // Show a native error dialog so the user knows what happened
    const win = mainWindow;
    if (win && !win.isDestroyed()) {
      void dialog.showMessageBox(win, {
        type: 'error',
        title: 'Failed to Start ATX',
        message: 'The local API server failed to start.',
        detail: message,
        buttons: ['Quit'],
      }).then(() => app.quit());
    } else {
      // Window already destroyed — just quit
      app.quit();
    }
  }
}


// ── IPC Handlers ──────────────────────────────────────────────────────────────

function registerIpcHandlers(): void {
  // ── atx:runtime:get-info ──────────────────────────────────────────────────
  ipcMain.handle(IPC.GET_RUNTIME_INFO, (): RuntimeInfo => ({
    appVersion: app.getVersion(),
    electronVersion: process.versions['electron'] ?? '',
    chromeVersion: process.versions['chrome'] ?? '',
    nodeVersion: process.versions['node'] ?? '',
    platform: process.platform as 'win32' | 'darwin' | 'linux',
    arch: process.arch,
    isPackaged: app.isPackaged,
  }));

  // ── atx:api:get-base-url ──────────────────────────────────────────────────
  ipcMain.handle(IPC.GET_API_BASE_URL, (): ApiBaseUrl => {
    if (apiReady && apiPort !== null) {
      return { url: `http://127.0.0.1:${apiPort}`, ready: true };
    }
    return { url: '', ready: false };
  });

  // ── atx:dialog:open ───────────────────────────────────────────────────────
  ipcMain.handle(IPC.SHOW_OPEN_DIALOG, async (_event, options?: Electron.OpenDialogOptions) => {
    if (!mainWindow) return null;

    const defaultOptions: Electron.OpenDialogOptions = {
      title: 'Open File',
      properties: ['openFile'],
      filters: [
        { name: 'API Collection Files', extensions: ['json', 'yaml', 'yml'] },
        { name: 'JSON Files', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };

    const result = await dialog.showOpenDialog(mainWindow, {
      ...defaultOptions,
      ...options,
    });

    if (result.canceled || !result.filePaths[0]) return null;

    const filePath = result.filePaths[0];
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const fileName = path.basename(filePath);
      return { filePath, fileName, content };
    } catch (err) {
      console.error('[main] Failed to read file:', err);
      return null;
    }
  });

  // ── atx:dialog:save ───────────────────────────────────────────────────────
  ipcMain.handle(IPC.SHOW_SAVE_DIALOG, async (_event, options?: Electron.SaveDialogOptions) => {
    if (!mainWindow) return null;

    const defaultOptions: Electron.SaveDialogOptions = {
      title: 'Save File',
      filters: [
        { name: 'JSON Files', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };

    const result = await dialog.showSaveDialog(mainWindow, {
      ...defaultOptions,
      ...options,
    });

    return result.canceled ? null : (result.filePath ?? null);
  });
}

// ── App lifecycle ─────────────────────────────────────────────────────────────

app.whenReady().then(async () => {
  // Register IPC handlers before creating the window
  registerIpcHandlers();

  // Build the native app menu
  buildMenu();

  // Create the main window
  const win = createWindow();

  // Load the renderer first (it will show the splash screen while the API starts)
  const rendererUrl = getRendererUrl();
  console.log(`[main] Loading renderer from: ${rendererUrl}`);
  await win.loadURL(rendererUrl);

  // Start the API server after the window is visible
  // (so the splash screen appears immediately)
  void startApiServer();

  // Initialize auto-updater
  initAutoUpdater(win);

  // macOS: re-create window when dock icon is clicked and no windows are open
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// ── Quit handling ─────────────────────────────────────────────────────────────

app.on('window-all-closed', () => {
  // On macOS, apps typically stay open until explicitly quit
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // Gracefully close the SQLite database
  try {
    const { closeDatabase } = require('@atx/db') as { closeDatabase: () => void };
    closeDatabase();
    console.log('[main] SQLite database closed');
  } catch {
    // Ignore if db was never opened
  }
});

// ── Single instance lock ───────────────────────────────────────────────────────

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  // Another instance is already running — quit immediately
  app.quit();
} else {
  app.on('second-instance', () => {
    // Focus the existing window when user tries to open a second instance
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
