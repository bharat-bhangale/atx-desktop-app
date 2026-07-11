/**
 * Auto-updater integration using electron-updater.
 *
 * In development: updates are disabled (no publish target configured).
 * In production: configure a publish target (GitHub Releases, S3, etc.)
 *   in electron-builder.yml and uncomment the autoUpdater.checkForUpdatesAndNotify() call.
 *
 * Events are forwarded to the renderer via IPC.UPDATE_AVAILABLE so the
 * UI can show a non-intrusive banner.
 */

import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { IPC } from '../shared/ipc-schemas';

/**
 * Initializes auto-update checking.
 * Safe to call in dev — it exits early if no update channel is configured.
 *
 * @param mainWindow  The main BrowserWindow to send update events to.
 */
export function initAutoUpdater(mainWindow: BrowserWindow): void {
  // Disable in development or when no publish config is present
  if (!app.isPackaged) {
    console.log('[updater] Skipping auto-update check (not packaged)');
    return;
  }

  autoUpdater.autoDownload = false; // User must confirm download
  autoUpdater.autoInstallOnAppQuit = true;

  // ===== Events =====

  autoUpdater.on('update-available', (info) => {
    console.log('[updater] Update available:', info.version);
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.UPDATE_AVAILABLE, info.version as string);
    }
  });

  autoUpdater.on('update-not-available', () => {
    console.log('[updater] App is up to date');
  });

  autoUpdater.on('error', (err: Error) => {
    console.error('[updater] Error:', err.message);
  });

  autoUpdater.on('download-progress', (progress) => {
    console.log(`[updater] Download progress: ${Math.round(progress.percent)}%`);
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log('[updater] Update downloaded:', info.version);
  });

  // Check for updates on startup (after a short delay to let the app settle)
  setTimeout(() => {
    void autoUpdater.checkForUpdates();
  }, 10_000);
}

/**
 * Manually trigger an update check.
 * Called when the user selects "Check for Updates…" from the Help menu.
 */
export async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) {
    console.log('[updater] Manual check skipped (not packaged)');
    return;
  }
  await autoUpdater.checkForUpdates();
}
