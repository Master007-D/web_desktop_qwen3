// electron/main.ts
import path from 'path';
import http from 'http';
import { app, BrowserWindow, ipcMain, dialog, Tray, Menu } from 'electron';

// Extend app type to include our custom property
declare global {
  namespace Electron {
    interface App {
      isQuitting: boolean;
    }
  }
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

async function waitForDevServer(url: string, timeout = 20000, interval = 500) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      await new Promise<void>((resolve, reject) => {
        const req = http.get(url, (res) => {
          // any response is fine — server is up
          res.destroy();
          resolve();
        });
        req.on('error', (err) => {
          reject(err);
        });
        req.setTimeout(2000, () => {
          req.destroy();
          reject(new Error('timeout'));
        });
      });
      return;
    } catch (e) {
      // wait and retry
      await new Promise(r => setTimeout(r, interval));
    }
  }
  throw new Error('Dev server did not respond in time');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false, // Don't show the window initially
  });

  // Create system tray
    const nativeImage = require('electron').nativeImage;
    const image = nativeImage.createEmpty();
    tray = new Tray(image);
  const contextMenu = Menu.buildFromTemplate([
    { 
      label: 'Show App', 
      click: () => mainWindow?.show() 
    },
    { 
      label: 'Hide to Tray', 
      click: () => mainWindow?.hide() 
    },
    { type: 'separator' },
    { 
      label: 'Quit', 
      click: () => app.quit() 
    }
  ]);
  
  tray.setToolTip('AI Desktop Assistant');
  tray.setContextMenu(contextMenu);
  
  // Show window when clicking the tray icon
  tray.on('click', () => {
    mainWindow?.show();
  });

  // During development you usually point to your dev server:
  if (process.env.ELECTRON_DEV === 'true') {
    try {
      // Wait for Vite dev server to respond before loading — avoids ERR_CONNECTION_REFUSED
      await waitForDevServer('http://localhost:5173');
    } catch (err) {
      console.warn('[electron] Dev server did not respond in time, attempting to load URL anyway');
    }
    mainWindow.loadURL('http://localhost:5173'); // your React dev server
  } else {
    // Production: load the built index.html
    mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  }

  // Show window when it's ready
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Hide window to tray instead of closing
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
}

app.whenReady().then(() => {
  createWindow();

  // Handle macOS dock click
  app.on('activate', () => {
    if (mainWindow === null) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });

  // Permission request handler (shows dialog in main)
  ipcMain.handle('action-executor-request-permission', async (_evt, { name, reason }) => {
    const res = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Allow', 'Deny'],
      defaultId: 1,
      cancelId: 1,
      message: `Allow ${name}? ${reason || ''}`,
    });
    return res.response === 0;
  });

  // Execute step in main using ActionExecutor (cached instance)
  let executor: any = null;
  ipcMain.handle('action-executor-execute-step', async (_evt, step) => {
    try {
      if (!executor) {
        // adjust path to where your compiled ActionExecutor lives
        const ActionExecutor = require(path.join(__dirname, '..', 'src', 'services', 'actionExecutor')).default;
        executor = new ActionExecutor();
      }
      const result = await executor.executeStep(step);
      return { ok: true, result };
    } catch (err: any) {
      return { ok: false, error: err?.message ?? String(err) };
    }
  });
});

// Set up app quitting flag
app.isQuitting = false;

app.on('before-quit', () => {
  app.isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
