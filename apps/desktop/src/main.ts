/**
 * Electron Main Process Entry Point.
 *
 * Startup sequence:
 *   1. Register IPC handlers (must happen before any window creates)
 *   2. Start the embedded Express API server (child process)
 *   3. Build native application menu
 *   4. Create the main BrowserWindow
 *
 * The renderer will display a splash screen while the API server starts.
 * Once the server is ready, it pushes server:ready via IPC which unblocks
 * the renderer's waitForDesktopApiReady() call.
 *
 * Shutdown sequence:
 *   - before-quit → gracefully stop the API server child process
 *   - window-all-closed → quit (Windows/Linux); on macOS, only quit if
 *     the dock icon is explicitly closed.
 */

import { app, BrowserWindow } from 'electron';
import { registerIpcHandlers, unregisterIpcHandlers } from './ipc-handlers';
import { startApiServer, stopApiServer } from './server-manager';
import { createMainWindow, getMainWindow } from './window-manager';
import { buildApplicationMenu } from './menu';

// ===== Single Instance Lock =====
// Prevents the user from opening multiple ATX windows simultaneously.

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  // Another instance is already running — focus it and exit
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = getMainWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

// ===== App Lifecycle =====

app.whenReady().then(async () => {
  // 1. Register IPC handlers before the window is created so that
  //    the renderer can invoke them immediately on load.
  registerIpcHandlers();

  // 2. Build the native menu
  buildApplicationMenu(getMainWindow);

  // 3. Start the API server (non-blocking — renderer shows splash until ready)
  startApiServer().catch((err: Error) => {
    console.error('[Main] Failed to start API server:', err.message);
    // The renderer will show the ErrorScreen after the timeout
  });

  // 4. Create the BrowserWindow
  createMainWindow();

  // macOS: re-create window when dock icon is clicked with no windows open
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

// ===== Quit Behaviour =====

app.on('window-all-closed', () => {
  // On macOS it is conventional for applications to remain open
  // until the user explicitly quits via Cmd+Q
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ===== Graceful Shutdown =====

let _isQuitting = false;

app.on('before-quit', async (event) => {
  if (_isQuitting) return;
  _isQuitting = true;
  event.preventDefault();

  console.log('[Main] Shutting down API server…');
  try {
    await stopApiServer();
  } catch (err) {
    console.error('[Main] Error stopping API server:', err);
  }

  unregisterIpcHandlers();
  app.quit();
});

// ===== Security: disable navigation outside the app =====
// Belt-and-suspenders on top of window-manager's will-navigate handler.

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (navEvent, url) => {
    const isDev = !app.isPackaged;
    if (isDev && url.startsWith('http://localhost:5173')) return;
    if (!isDev && url.startsWith('file://')) return;
    navEvent.preventDefault();
  });
});
