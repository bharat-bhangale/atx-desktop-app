/**
 * Native application menu builder.
 *
 * Menu commands are forwarded to the renderer via ipcMain.emit on the
 * IPC.MENU_COMMAND channel, which the preload exposes as window.atxDesktop.onMenuCommand.
 */

import { app, Menu, BrowserWindow, shell } from 'electron';
import { IPC } from '../shared/ipc-schemas';
import type { MenuCommand } from '../shared/ipc-schemas';

/**
 * Sends a menu command to the focused BrowserWindow's renderer.
 */
function sendMenuCommand(command: MenuCommand): void {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC.MENU_COMMAND, command);
  }
}

/**
 * Builds and sets the native application menu.
 * Call once after app.whenReady().
 */
export function buildMenu(): void {
  const isMac = process.platform === 'darwin';

  const template: Electron.MenuItemConstructorOptions[] = [
    // macOS app menu
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              {
                label: 'Check for Updates…',
                click: () => sendMenuCommand('CHECK_FOR_UPDATES'),
              },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          } satisfies Electron.MenuItemConstructorOptions,
        ]
      : []),

    // ===== File =====
    {
      label: 'File',
      submenu: [
        {
          label: 'New Request',
          accelerator: 'CmdOrCtrl+T',
          click: () => sendMenuCommand('NEW_REQUEST'),
        },
        {
          label: 'New Collection',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendMenuCommand('NEW_COLLECTION'),
        },
        { type: 'separator' },
        {
          label: 'Import from Postman…',
          accelerator: 'CmdOrCtrl+I',
          click: () => sendMenuCommand('IMPORT_POSTMAN'),
        },
        { type: 'separator' },
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendMenuCommand('OPEN_SETTINGS'),
        },
        { type: 'separator' },
        isMac ? { role: 'close' as const } : { role: 'quit' as const },
      ],
    },

    // ===== Edit =====
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' as const },
        { role: 'redo' as const },
        { type: 'separator' as const },
        { role: 'cut' as const },
        { role: 'copy' as const },
        { role: 'paste' as const },
        { role: 'selectAll' as const },
      ],
    },

    // ===== View =====
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle AI Assistant',
          accelerator: 'CmdOrCtrl+Shift+A',
          click: () => sendMenuCommand('TOGGLE_AI'),
        },
        { type: 'separator' },
        { role: 'reload' as const },
        { role: 'forceReload' as const },
        {
          label: 'Toggle Developer Tools',
          accelerator: isMac ? 'Alt+Command+I' : 'Ctrl+Shift+I',
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) win.webContents.toggleDevTools();
          },
        },
        { type: 'separator' },
        { role: 'resetZoom' as const },
        { role: 'zoomIn' as const },
        { role: 'zoomOut' as const },
        { type: 'separator' },
        { role: 'togglefullscreen' as const },
      ],
    },

    // ===== Window =====
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' as const },
        { role: 'zoom' as const },
        ...(isMac
          ? [
              { type: 'separator' as const },
              { role: 'front' as const },
              { type: 'separator' as const },
              { role: 'window' as const },
            ]
          : [{ role: 'close' as const }]),
      ],
    },

    // ===== Help =====
    {
      role: 'help',
      submenu: [
        {
          label: 'ATX Documentation',
          click: async () => {
            await shell.openExternal('https://github.com/bharatbhangale/atx');
          },
        },
        {
          label: 'Report an Issue',
          click: async () => {
            await shell.openExternal('https://github.com/bharatbhangale/atx/issues');
          },
        },
        { type: 'separator' },
        ...(!isMac
          ? [
              {
                label: 'Check for Updates…',
                click: () => sendMenuCommand('CHECK_FOR_UPDATES'),
              },
              { type: 'separator' as const },
              {
                label: `About ${app.name}`,
                click: () => {
                  // Native about dialog for Windows/Linux
                  const win = BrowserWindow.getFocusedWindow();
                  if (win) {
                    const { dialog } = require('electron');
                    void dialog.showMessageBox(win, {
                      type: 'info',
                      title: `About ${app.name}`,
                      message: `${app.name} v${app.getVersion()}`,
                      detail: `AI-Powered API Testing Tool\n\nElectron: ${process.versions['electron'] ?? ''}\nNode: ${process.versions['node'] ?? ''}\nChrome: ${process.versions['chrome'] ?? ''}`,
                    });
                  }
                },
              },
            ]
          : []),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
