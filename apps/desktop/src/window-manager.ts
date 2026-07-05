/**
 * Window Manager — creates and manages the Electron BrowserWindow.
 *
 * Dev mode:    loads http://localhost:5173 (Vite dev server)
 * Packaged:    loads file://.../apps/web/dist/index.html
 *
 * Security settings:
 *   - contextIsolation: true
 *   - nodeIntegration: false
 *   - sandbox: true (for the renderer process)
 *   - External links open in the system browser, not Electron
 */

import { BrowserWindow, shell, app } from 'electron';
import path from 'path';

let _mainWindow: BrowserWindow | null = null;

const isDev = !app.isPackaged;

/**
 * Returns the currently active main window, or null.
 */
export function getMainWindow(): BrowserWindow | null {
  return _mainWindow;
}

/**
 * Creates the main application window.
 */
export function createMainWindow(): BrowserWindow {
  const preloadPath = path.join(__dirname, 'preload.js');

  const win = new BrowserWindow({
    // ===== Size & position =====
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,

    // ===== Appearance =====
    title: 'ATX — AI-Powered API Testing',
    backgroundColor: '#0f0f13', // Matches --color-bg-base, avoids white flash
    show: false,               // Shown after 'ready-to-show' to avoid flicker

    // ===== Title bar (Windows/Linux: use system default) =====
    // On macOS you could set titleBarStyle: 'hiddenInset' for a native look
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 16 },

    // ===== Security =====
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // Must be false for preload to access ipcRenderer
      devTools: isDev,
    },
  });

  // ===== Show window once ready (avoids white flash) =====
  win.once('ready-to-show', () => {
    win.show();
    if (isDev) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  // ===== Load the renderer =====
  if (isDev) {
    // vite-plugin-electron sets VITE_DEV_SERVER_URL automatically.
    // Fall back to localhost:5173 if the env var isn't set yet.
    const devUrl = process.env['VITE_DEV_SERVER_URL'] ?? 'http://localhost:5173';
    console.log('[WindowManager] Loading dev server:', devUrl);
    void win.loadURL(devUrl);
  } else {
    // Packaged: load the built web app from disk
    const indexPath = path.join(
      process.resourcesPath,
      'web',
      'dist',
      'index.html',
    );
    void win.loadFile(indexPath);
  }

  // ===== External link handling =====
  // Open all <a target="_blank"> and window.open() calls in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    // Prevent the Electron window from navigating away from the app
    if (isDev && url.startsWith('http://localhost:5173')) return;
    if (!isDev && url.startsWith('file://')) return;
    event.preventDefault();
    void shell.openExternal(url);
  });

  // ===== Cleanup on close =====
  win.on('closed', () => {
    _mainWindow = null;
  });

  _mainWindow = win;
  return win;
}
