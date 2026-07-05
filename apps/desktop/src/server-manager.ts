/**
 * Server Manager — manages the lifecycle of the embedded Express API server.
 *
 * Architecture:
 *   The API server child process is spawned using the SYSTEM node.exe (not
 *   Electron's embedded Node).  This is critical because native addons like
 *   better-sqlite3 are compiled against the system Node ABI, which differs
 *   from Electron's bundled Node ABI.
 *
 *   In development:  spawn system-node + ts-node/register → runs TypeScript source
 *   In production:   spawn system-node → runs pre-built dist/server.js
 *
 *   Ready detection: parse stdout for the "🚀 Server running on http://..." line.
 *   IPC is NOT used (spawn doesn't have a built-in IPC channel like fork).
 */

import { spawn, type ChildProcess } from 'child_process';
import path from 'path';
import { app } from 'electron';
import type { DesktopServerStatus } from './shared/desktop-api.types';

// ===== Internal state =====

let _child: ChildProcess | null = null;
let _apiUrl = '';
let _isReady = false;

type StatusCallback = (status: DesktopServerStatus) => void;
type ReadyCallback = (url: string, port: number) => void;

const _statusCallbacks = new Set<StatusCallback>();
const _readyCallbacks = new Set<ReadyCallback>();

// ===== Public API =====

export function onServerStatus(cb: StatusCallback): () => void {
  _statusCallbacks.add(cb);
  return () => _statusCallbacks.delete(cb);
}

export function onServerReady(cb: ReadyCallback): () => void {
  _readyCallbacks.add(cb);
  return () => _readyCallbacks.delete(cb);
}

export function getApiState(): { url: string; ready: boolean } {
  return { url: _apiUrl, ready: _isReady };
}

// ===== Path resolution =====

/**
 * Returns the absolute path to the system node.exe.
 * In Electron, process.execPath points to electron.exe — we need the real node.
 */
function getSystemNodePath(): string {
  // Look for node in PATH (works on all platforms)
  // On Windows the process.env.PATH will contain the node directory
  const which = require('child_process').execSync(
    process.platform === 'win32' ? 'where node' : 'which node',
    { encoding: 'utf8' }
  ).trim().split('\n')[0]!.trim();
  return which;
}

interface ServerConfig {
  nodePath: string;
  args: string[];
  tsConfigPath?: string;
}

function resolveServerConfig(): ServerConfig {
  const nodePath = getSystemNodePath();

  if (app.isPackaged) {
    // Production: run the pre-built server.js
    const serverJs = path.join(process.resourcesPath, 'api', 'server.js');
    return { nodePath, args: [serverJs] };
  }

  // Development: run TypeScript source via ts-node
  // __dirname = apps/desktop/dist/ at runtime
  const apiDir = path.resolve(__dirname, '../../api');
  const serverSrc = path.join(apiDir, 'src', 'server.ts');
  const tsConfigPath = path.join(apiDir, 'tsconfig.json');

  // Resolve ts-node/register (it's a directory with index.js)
  let tsNodeRegister: string;
  try {
    tsNodeRegister = require.resolve('ts-node/register', { paths: [apiDir, path.resolve(__dirname, '../../..')] });
  } catch {
    tsNodeRegister = path.resolve(__dirname, '../../../node_modules/ts-node/register/index.js');
  }

  return {
    nodePath,
    args: ['--require', tsNodeRegister, serverSrc],
    tsConfigPath,
  };
}

function resolveDbPath(): string {
  return path.join(app.getPath('userData'), 'atx.db');
}

function emitStatus(status: DesktopServerStatus): void {
  _statusCallbacks.forEach((cb) => cb(status));
}

// ===== Server lifecycle =====

/**
 * Starts the Express API server as a child process using the system node.exe.
 * Resolves when stdout shows "Server running on http://127.0.0.1:<port>".
 */
export async function startApiServer(): Promise<string> {
  if (_isReady && _apiUrl) {
    console.log('[ServerManager] API server already running at', _apiUrl);
    return _apiUrl;
  }

  const { nodePath, args, tsConfigPath } = resolveServerConfig();
  const dbPath = resolveDbPath();

  console.log('[ServerManager] Spawning API server with system node:', nodePath);
  console.log('[ServerManager] Args:', args.join(' '));
  console.log('[ServerManager] SQLite DB path:', dbPath);

  emitStatus({ status: 'starting' });

  return new Promise<string>((resolve, reject) => {
    let _resolved = false;
    let stdoutBuffer = '';

    _child = spawn(nodePath, args, {
      env: {
        ...process.env,
        ATX_RUNTIME_MODE: 'desktop',
        ATX_DB_PATH: dbPath,
        NODE_ENV: process.env.NODE_ENV ?? 'production',
        ...(tsConfigPath ? { TS_NODE_PROJECT: tsConfigPath } : {}),
        TS_NODE_TRANSPILE_ONLY: 'true',
        GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
        GEMINI_MODEL: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
      },
      // stdio: pipe stdout/stderr so we can read the port from stdout
      // while also printing to console
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // ===== Timeout guard =====
    const timeout = setTimeout(() => {
      if (!_resolved) {
        reject(new Error('[ServerManager] API server did not become ready within 60 seconds'));
      }
    }, 60_000);

    // ===== stdout: parse port from "Server running on http://127.0.0.1:PORT" =====
    _child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      process.stdout.write(`[API-desktop] ${text}`);
      stdoutBuffer += text;

      // Match the line: "🚀 Server running on http://127.0.0.1:<port>"
      const match = stdoutBuffer.match(/Server running on http:\/\/127\.0\.0\.1:(\d+)/);
      if (match && !_resolved) {
        const port = parseInt(match[1]!, 10);
        _apiUrl = `http://127.0.0.1:${port}`;
        _isReady = true;
        _resolved = true;
        clearTimeout(timeout);
        console.log('[ServerManager] API server ready at', _apiUrl);
        emitStatus({ status: 'ready', port });
        _readyCallbacks.forEach((cb) => cb(_apiUrl, port));
        resolve(_apiUrl);
      }
    });

    // ===== stderr: forward to console =====
    _child.stderr?.on('data', (chunk: Buffer) => {
      process.stderr.write(`[API-desktop] ${chunk.toString()}`);
    });

    // ===== Child process errors =====
    _child.on('error', (err) => {
      console.error('[ServerManager] Child process error:', err);
      emitStatus({ status: 'error', error: err.message });
      _isReady = false;
      clearTimeout(timeout);
      if (!_resolved) reject(err);
    });

    _child.on('exit', (code, signal) => {
      console.warn(`[ServerManager] Child exited — code=${code} signal=${signal}`);
      emitStatus({ status: 'stopped' });
      _isReady = false;
      _child = null;
    });
  });
}

/**
 * Gracefully stops the API server child process.
 * Called on Electron app quit.
 */
export async function stopApiServer(): Promise<void> {
  if (!_child) return;

  return new Promise<void>((resolve) => {
    const child = _child!;

    const timer = setTimeout(() => {
      console.warn('[ServerManager] Child did not exit in time — killing');
      child.kill('SIGKILL');
      resolve();
    }, 3000);

    child.on('exit', () => {
      clearTimeout(timer);
      _child = null;
      _isReady = false;
      resolve();
    });

    child.kill('SIGTERM');
  });
}

