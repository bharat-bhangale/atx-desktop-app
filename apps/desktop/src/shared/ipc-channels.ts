/**
 * IPC channel name constants.
 *
 * Use these instead of magic strings to prevent typos and enable
 * autocomplete across main process and preload.
 *
 * Naming convention: <namespace>:<action>
 *   atx:*       — app-level queries invoked from renderer → main
 *   server:*    — push events sent from main → renderer
 *   dialog:*    — native dialog operations
 *   menu:*      — native menu commands pushed to renderer
 *   update:*    — auto-updater events
 */

// ===== Renderer → Main (ipcRenderer.invoke) =====

/** Returns Electron / Node / Chrome / app version info */
export const IPC_GET_RUNTIME_INFO = 'atx:getRuntimeInfo' as const;

/** Returns { url: string, ready: boolean } for the local API server */
export const IPC_GET_API_BASE_URL = 'atx:getApiBaseUrl' as const;

/** Opens a native open-file dialog and returns the selected file content */
export const IPC_SHOW_OPEN_DIALOG = 'dialog:showOpenDialog' as const;

/** Opens a native save-file dialog and returns the chosen path */
export const IPC_SHOW_SAVE_DIALOG = 'dialog:showSaveDialog' as const;

// ===== Main → Renderer (ipcMain pushes via webContents.send) =====

/** Periodic server status updates: { status, port?, error? } */
export const IPC_SERVER_STATUS = 'server:status' as const;

/** One-shot event when the API server is ready: { url, port } */
export const IPC_SERVER_READY = 'server:ready' as const;

/** Native menu command forwarded to renderer: string command key */
export const IPC_MENU_COMMAND = 'menu:command' as const;

/** Auto-updater: new version available */
export const IPC_UPDATE_AVAILABLE = 'update:available' as const;
