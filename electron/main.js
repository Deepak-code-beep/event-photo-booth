/**
 * Optional kiosk wrapper. The booth also runs fine in Chrome/Edge kiosk mode —
 * see the README. Electron adds: no address bar, no navigation, guaranteed
 * fullscreen, and (optionally) starting the local service for you.
 *
 *   BOOTH_DEV_URL=http://127.0.0.1:5173   load the Vite dev server instead of dist
 *   BOOTH_START_SERVER=true               spawn ../server/dist/server.js
 *   BOOTH_EXIT_ACCELERATOR=Ctrl+Shift+Q   admin exit shortcut (default shown)
 */
const { app, BrowserWindow, globalShortcut, ipcMain, session } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEV_URL = process.env.BOOTH_DEV_URL || '';
const START_SERVER = String(process.env.BOOTH_START_SERVER || '').toLowerCase() === 'true';
const EXIT_ACCELERATOR = process.env.BOOTH_EXIT_ACCELERATOR || 'Ctrl+Shift+Q';

let mainWindow = null;
let serverProcess = null;

function startBoothService() {
  const entry = path.join(PROJECT_ROOT, 'server', 'dist', 'server.js');
  if (!fs.existsSync(entry)) {
    console.error(`[kiosk] ${entry} not found. Run "npm run build" first.`);
    return;
  }
  serverProcess = spawn(process.execPath, [entry], {
    cwd: path.join(PROJECT_ROOT, 'server'),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'inherit'
  });
  serverProcess.on('exit', (code) => {
    console.warn(`[kiosk] booth service exited with code ${code}`);
    serverProcess = null;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    fullscreen: true,
    kiosk: !DEV_URL,
    backgroundColor: '#04060b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.setMenuBarVisibility(false);

  // Block navigation away from the booth UI and any new windows.
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (DEV_URL) {
    void mainWindow.loadURL(DEV_URL);
  } else {
    const indexFile = path.join(PROJECT_ROOT, 'frontend', 'dist', 'index.html');
    if (!fs.existsSync(indexFile)) {
      void mainWindow.loadURL(
        'data:text/html,<body style="background:%2304060b;color:%23eef2f9;font-family:Segoe UI;display:grid;place-items:center;height:100vh">' +
          '<p>frontend/dist is missing. Run <code>npm run build</code> first.</p></body>'
      );
    } else {
      void mainWindow.loadFile(indexFile);
    }
  }

  // A crashed renderer must not leave a black screen in front of guests.
  mainWindow.webContents.on('render-process-gone', () => mainWindow.reload());
  mainWindow.webContents.on('unresponsive', () => mainWindow.reload());
}

app.whenReady().then(() => {
  // The booth needs the webcam; deny everything else.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media');
  });

  if (START_SERVER) startBoothService();
  createWindow();

  globalShortcut.register(EXIT_ACCELERATOR, () => app.quit());
  globalShortcut.register('F5', () => mainWindow?.reload());
});

ipcMain.handle('booth:exit', () => app.quit());
ipcMain.handle('booth:reload', () => mainWindow?.reload());

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (serverProcess) serverProcess.kill();
});
