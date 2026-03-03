// src/services/actionExecutor.ts
/**
 * ActionExecutor
 *
 * - Node/Electron aware
 * - File operations (create/read/write/delete/list)
 * - Open URLs / launch apps / run commands
 * - Keyboard & mouse automation (gated by permission)
 * - Safety control hook
 *
 * IMPORTANT: Use only in a trusted local environment (Electron / Node).
 */

import type { SpawnOptions } from 'child_process';

type ExecutionResult = {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
};

type TaskStep = {
  skill: string;
  action: string;
  parameters?: Record<string, any>;
};

type PermissionName = 'automation' | 'filesystem' | 'process' | 'network';

class ActionExecutor {
  // runtime capability flags
  private isNode = typeof process !== 'undefined' && !!process.versions && !!process.versions.node;
  private isElectron = false;
  private isRenderer = false;
  private hasChildProcess = false;
  private hasFs = false;
  private hasPath = false;
  private hasOs = false;

  // dynamic modules (maybe null if not available)
  private child_process: typeof import('child_process') | null = null;
  private fs: typeof import('fs') | null = null;
  private path: typeof import('path') | null = null;
  private os: typeof import('os') | null = null;

  // automation lib (keyboard/mouse)
  private nut: any = null;
  private automationAvailable = false;

  // permissions map (explicit grants). Persist as you wish.
  private permissions: Record<PermissionName, boolean> = {
    automation: false,
    filesystem: false,
    process: false,
    network: false,
  };

  // safetyControl: try to load from repo; if not present use a conservative fallback.
  private safetyControl: any = null;

  constructor() {
    try {
      // Detect Electron renderer/main
      // In Electron renderer: process.type === 'renderer'
      // In Electron main: process.type === 'browser'
      this.isElectron = !!(this.isNode && (process as any).versions && (process as any).versions.electron);
      this.isRenderer = this.isElectron && (process as any).type === 'renderer';

      // Try to require Node modules dynamically. Wrap in try/catch so importing in browser doesn't throw.
      if (this.isNode) {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        this.child_process = require('child_process');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        this.fs = require('fs');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        this.path = require('path');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        this.os = require('os');

        this.hasChildProcess = !!this.child_process;
        this.hasFs = !!this.fs;
        this.hasPath = !!this.path;
        this.hasOs = !!this.os;
      }
    } catch (e) {
      // keep modules null - file will fallback to simulated responses
    }

    // Try to require an automation library. We'll use @nut-tree/nut-js if available.
    try {
      if (this.isNode) {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const nut = require('@nut-tree/nut-js');
        // Minimal setup: pointer and keyboard
        this.nut = nut;
        this.automationAvailable = !!nut;
      }
    } catch (e) {
      // not available; automation will be disabled until permission + module present
      this.nut = null;
      this.automationAvailable = false;
    }

    // Try to load safetyControl from repo (expected path may vary)
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const sc = require('../services/safetyControl');
      this.safetyControl = sc && sc.default ? sc.default : sc;
    } catch (e) {
      this.safetyControl = {
        // conservative defaults: block destructive actions unless permitted
        isBlocked: (step: TaskStep) => {
          const destructiveSkills = ['delete_file', 'delete_folder', 'rm', 'format_disk', 'uninstall'];
          if (!step || !step.skill) return false;
          return destructiveSkills.includes(step.skill);
        },
        reason: (step: TaskStep) => 'Blocked by default safetyControl (no policy configured).',
      };
    }
  }

  /* ---------------------------
   * Permission handling
   * ---------------------------
   */

  /**
   * Request permission for a named permission.
   * If running in Electron's main process we show a dialog.
   * If running in renderer with IPC configured, try to invoke 'ask-permission' IPC.
   * Otherwise, the caller must call grantPermission(...) manually.
   */
  async requestPermission(name: PermissionName, reason?: string): Promise<boolean> {
    if (!this.isNode) {
      // in browser - cannot ask system-level permissions; require explicit grant from caller
      return false;
    }

    // try electron dialog / ipc
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const electron = require('electron');
      // In renderer use ipcRenderer.invoke
      if (electron && (electron.ipcRenderer || electron.ipcMain)) {
        if (electron.ipcRenderer && electron.ipcRenderer.invoke) {
          // ask main process to show a dialog
          try {
            const allowed = await electron.ipcRenderer.invoke('action-executor-request-permission', { name, reason });
            if (allowed) this.permissions[name] = true;
            return !!allowed;
          } catch (e) {
            // fallback to main approach below
          }
        }

        // If we're in main process, show a blocking dialog
        if (electron.dialog) {
          const { dialog, BrowserWindow } = electron;
          const focused = BrowserWindow.getFocusedWindow();
          const title = 'Permission request';
          const message = `Action Executor requests permission: ${name}\n${reason || ''}\n\nAllow?`;
          const buttons = ['Allow', 'Deny'];
          const resp = dialog.showMessageBoxSync(focused || undefined, {
            type: 'question',
            buttons,
            defaultId: 1,
            cancelId: 1,
            title,
            message,
          });
          const allowed = resp === 0;
          if (allowed) this.permissions[name] = true;
          return allowed;
        }
      }
    } catch (e) {
      // not running with electron or something failed - continue to fallback
    }

    // fallback: set permission to false and require explicit programmatic grant.
    return false;
  }

  grantPermission(name: PermissionName) {
    this.permissions[name] = true;
  }

  revokePermission(name: PermissionName) {
    this.permissions[name] = false;
  }

  hasPermission(name: PermissionName) {
    return !!this.permissions[name];
  }

  /* ---------------------------
   * Safety check wrapper
   * ---------------------------
   */
  private async checkSafety(step: TaskStep): Promise<{ allowed: boolean; reason?: string }> {
    try {
      if (!this.safetyControl || !this.safetyControl.isBlocked) return { allowed: true };

      const blocked = await this.safetyControl.isBlocked(step);
      if (!blocked) return { allowed: true };
      const reason = this.safetyControl.reason ? this.safetyControl.reason(step) : 'Blocked by safetyControl';
      return { allowed: false, reason };
    } catch (e) {
      // on error, be conservative
      return { allowed: false, reason: 'safetyControl check failed' };
    }
  }

  /* ---------------------------
   * High-level step executor
   * ---------------------------
   */
  async executeStep(step: TaskStep): Promise<ExecutionResult> {
    // safety check
    const safe = await this.checkSafety(step);
    if (!safe.allowed) {
      return { success: false, message: 'Blocked by safety rules', error: safe.reason };
    }

    const skill = (step.skill || '').toLowerCase();

    try {
      switch (skill) {
        case 'open_app':
        case 'launch':
          return await this.openApp(step.parameters?.app || step.parameters?.path || step.parameters?.target);
        case 'open_url':
        case 'openurl':
        case 'browse':
          return await this.openUrl(step.parameters?.url || step.parameters?.target);
        case 'create_file':
          return await this.createFile(step.parameters?.path, step.parameters?.content || '', step.parameters?.encoding || 'utf8');
        case 'read_file':
          return await this.readFile(step.parameters?.path, step.parameters?.encoding || 'utf8');
        case 'write_file':
        case 'append_file':
          return await this.writeFile(step.parameters?.path, step.parameters?.content || '', !!(step.action && step.action.includes('append')));
        case 'delete_file':
          return await this.deleteFile(step.parameters?.path);
        case 'list_dir':
        case 'ls':
          return await this.listDir(step.parameters?.path || '.', step.parameters?.options || {});
        case 'run_command':
        case 'exec':
          return await this.runCommand(step.parameters?.command, step.parameters?.options || {});
        case 'type_text':
        case 'type':
          return await this.typeText(step.parameters?.text || '', step.parameters);
        case 'click':
          return await this.click(step.parameters || {});
        case 'move_mouse':
          return await this.moveMouse(step.parameters || {});
        default:
          return { success: false, message: `Unknown skill: ${skill}` };
      }
    } catch (err: any) {
      return { success: false, message: 'Execution error', error: err?.message ?? String(err) };
    }
  }

  /* ---------------------------
   * File system & process helpers
   * --------------------------- */

  async createFile(filePath?: string, content = '', encoding: BufferEncoding = 'utf8'): Promise<ExecutionResult> {
    if (!filePath) return { success: false, message: 'No file path provided' };

    if (!this.hasFs || !this.hasPath) {
      return { success: true, message: 'Simulation: would create file', data: { path: filePath, content, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('filesystem')) {
      return { success: false, message: 'Filesystem permission required' };
    }

    try {
      const dir = this.path!.dirname(filePath);
      await this.fs!.promises.mkdir(dir, { recursive: true });
      await this.fs!.promises.writeFile(filePath, content, { encoding });
      return { success: true, message: `File created: ${filePath}`, data: { path: filePath } };
    } catch (e: any) {
      return { success: false, message: 'Failed to create file', error: e.message ?? String(e) };
    }
  }

  async readFile(filePath?: string, encoding: BufferEncoding = 'utf8'): Promise<ExecutionResult> {
    if (!filePath) return { success: false, message: 'No file path provided' };

    if (!this.hasFs) {
      return { success: true, message: 'Simulation: would read file', data: { path: filePath, content: null, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('filesystem')) {
      return { success: false, message: 'Filesystem permission required' };
    }

    try {
      const data = await this.fs!.promises.readFile(filePath, { encoding });
      return { success: true, message: `Read file: ${filePath}`, data: { path: filePath, content: data } };
    } catch (e: any) {
      return { success: false, message: 'Failed to read file', error: e.message ?? String(e) };
    }
  }

  async writeFile(filePath?: string, content = '', append = false, encoding: BufferEncoding = 'utf8'): Promise<ExecutionResult> {
    if (!filePath) return { success: false, message: 'No file path provided' };

    if (!this.hasFs) {
      return { success: true, message: `Simulation: would ${append ? 'append' : 'write'} file`, data: { path: filePath, content, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('filesystem')) {
      return { success: false, message: 'Filesystem permission required' };
    }

    try {
      await this.fs!.promises.mkdir(this.path!.dirname(filePath), { recursive: true });
      if (append) {
        await this.fs!.promises.appendFile(filePath, content, { encoding });
      } else {
        await this.fs!.promises.writeFile(filePath, content, { encoding });
      }
      return { success: true, message: `Wrote file: ${filePath}`, data: { path: filePath } };
    } catch (e: any) {
      return { success: false, message: 'Failed to write file', error: e.message ?? String(e) };
    }
  }

  async deleteFile(filePath?: string): Promise<ExecutionResult> {
    if (!filePath) return { success: false, message: 'No file path provided' };

    if (!this.hasFs) {
      return { success: true, message: 'Simulation: would delete file', data: { path: filePath, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('filesystem')) {
      return { success: false, message: 'Filesystem permission required' };
    }

    try {
      await this.fs!.promises.unlink(filePath);
      return { success: true, message: `Deleted file: ${filePath}`, data: { path: filePath } };
    } catch (e: any) {
      return { success: false, message: 'Failed to delete file', error: e.message ?? String(e) };
    }
  }

  async listDir(dirPath = '.', options: { recursive?: boolean } = {}): Promise<ExecutionResult> {
    if (!this.hasFs) {
      return { success: true, message: 'Simulation: would list directory', data: { path: dirPath, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('filesystem')) {
      return { success: false, message: 'Filesystem permission required' };
    }

    try {
      const entries = await this.fs!.promises.readdir(dirPath, { withFileTypes: true });
      const result = entries.map((ent: any) => ({
        name: ent.name,
        isFile: ent.isFile(),
        isDirectory: ent.isDirectory(),
      }));
      return { success: true, message: `Listed dir: ${dirPath}`, data: result };
    } catch (e: any) {
      return { success: false, message: 'Failed to list directory', error: e.message ?? String(e) };
    }
  }

  /* ---------------------------
   * Command / app launching
   * --------------------------- */

  async openApp(appOrCommand?: string): Promise<ExecutionResult> {
    if (!appOrCommand) return { success: false, message: 'No app/command given' };

    if (!this.hasChildProcess) {
      // Browser fallback: if it's a URL open it in window
      if (typeof window !== 'undefined' && /^https?:\/\//.test(appOrCommand)) {
        window.open(appOrCommand, '_blank');
        return { success: true, message: `Opened URL in browser (simulated app): ${appOrCommand}` };
      }
      return { success: true, message: 'Simulation: would open app/command', data: { cmd: appOrCommand, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('process')) {
      return { success: false, message: 'Process permission required to launch apps/commands' };
    }

    try {
      const platform = this.os ? this.os.platform() : process.platform;
      // Best-effort heuristics:
      if (/^https?:\/\//.test(appOrCommand)) {
        // open URL using platform default opener
        await this.openUrl(appOrCommand);
        return { success: true, message: `Opened URL: ${appOrCommand}` };
      }

      if (platform === 'win32') {
        this.child_process!.exec(`start "" "${appOrCommand}"`);
      } else if (platform === 'darwin') {
        // try -a if it looks like an app name otherwise try open the path
        this.child_process!.exec(`open -a "${appOrCommand}" || open "${appOrCommand}"`);
      } else {
        // on linux try to run the command in background, or xdg-open for files/urls
        this.child_process!.exec(`${appOrCommand} >/dev/null 2>&1 &`, (err) => {
          if (err) {
            // fallback to xdg-open if looks like a file/url
            if (/^\/|\.html$|\.pdf$/.test(appOrCommand) || /^https?:\/\//.test(appOrCommand)) {
              this.child_process!.exec(`xdg-open "${appOrCommand}"`);
            }
          }
        });
      }
      return { success: true, message: `Launched: ${appOrCommand}`, data: { cmd: appOrCommand } };
    } catch (e: any) {
      return { success: false, message: 'Failed to launch', error: e.message ?? String(e) };
    }
  }

  async openUrl(url?: string): Promise<ExecutionResult> {
    if (!url) return { success: false, message: 'No URL provided' };

    if (!/^https?:\/\//i.test(url)) {
      url = `http://${url}`;
    }

    if (typeof window !== 'undefined') {
      // browser / renderer fallback
      try {
        window.open(url, '_blank');
        return { success: true, message: `Opened URL in browser: ${url}` };
      } catch (e: any) {
        // continue to server-side approach
      }
    }

    if (!this.hasChildProcess) {
      return { success: true, message: 'Simulation: would open URL', data: { url, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('network')) {
      return { success: false, message: 'Network permission required to open URLs' };
    }

    try {
      const platform = this.os ? this.os.platform() : process.platform;
      if (platform === 'win32') {
        this.child_process!.exec(`start "" "${url.replace(/"/g, '\\"')}"`);
      } else if (platform === 'darwin') {
        this.child_process!.exec(`open "${url.replace(/"/g, '\\"')}"`);
      } else {
        this.child_process!.exec(`xdg-open "${url.replace(/"/g, '\\"')}"`);
      }
      return { success: true, message: `Opened URL: ${url}` };
    } catch (e: any) {
      return { success: false, message: 'Failed to open URL', error: e.message ?? String(e) };
    }
  }

  async runCommand(command?: string, options: SpawnOptions = {}): Promise<ExecutionResult> {
    if (!command) return { success: false, message: 'No command provided' };

    if (!this.hasChildProcess) {
      return { success: true, message: 'Simulation: would run command', data: { command, simulated: true } };
    }

    if (!this.hasPermissionOrAsk('process')) {
      return { success: false, message: 'Process permission required to run commands' };
    }

    try {
      return await new Promise<ExecutionResult>((resolve) => {
        this.child_process!.exec(command!, options, (err, stdout, stderr) => {
          if (err) {
            resolve({ success: false, message: 'Command failed', error: err.message, data: { stdout, stderr } });
            return;
          }
          resolve({ success: true, message: 'Command executed', data: { stdout, stderr } });
        });
      });
    } catch (e: any) {
      return { success: false, message: 'Failed to run command', error: e.message ?? String(e) };
    }
  }

  /* ---------------------------
   * Keyboard & mouse (automation)
   * --------------------------- */

  private async ensureAutomationReady(): Promise<boolean> {
    if (!this.automationAvailable) return false;
    // ensure runtime permission
    if (!this.hasPermissionOrAsk('automation')) return false;
    return true;
  }

  async typeText(text: string, options: { speed?: number } = {}): Promise<ExecutionResult> {
    if (!text) return { success: false, message: 'No text to type' };

    if (!await this.ensureAutomationReady()) {
      return { success: false, message: 'Automation not available or not permitted' };
    }

    try {
      // nut-js API
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      await this.nut.keyboard.type(text);
      return { success: true, message: 'Typed text' };
    } catch (e: any) {
      return { success: false, message: 'Failed to type text', error: e.message ?? String(e) };
    }
  }

  async click(params: { x?: number; y?: number; button?: 'left' | 'right' | 'middle' } = {}): Promise<ExecutionResult> {
    if (!await this.ensureAutomationReady()) {
      return { success: false, message: 'Automation not available or not permitted' };
    }

    try {
      if (typeof params.x === 'number' && typeof params.y === 'number') {
        await this.nut.mouse.setPosition({ x: Math.round(params.x), y: Math.round(params.y) });
      }
      const button = params.button || 'left';
      await this.nut.mouse.click(button === 'left' ? this.nut.Button.LEFT : (button === 'right' ? this.nut.Button.RIGHT : this.nut.Button.MIDDLE));
      return { success: true, message: `Clicked ${button}` };
    } catch (e: any) {
      return { success: false, message: 'Failed to click', error: e.message ?? String(e) };
    }
  }

  async moveMouse(params: { x: number; y: number; speed?: number }): Promise<ExecutionResult> {
    if (!await this.ensureAutomationReady()) {
      return { success: false, message: 'Automation not available or not permitted' };
    }

    try {
      await this.nut.mouse.setPosition({ x: Math.round(params.x), y: Math.round(params.y) });
      return { success: true, message: `Moved mouse to ${params.x},${params.y}` };
    } catch (e: any) {
      return { success: false, message: 'Failed to move mouse', error: e.message ?? String(e) };
    }
  }

  /* ---------------------------
   * Helpers
   * --------------------------- */

  private hasPermissionOrAsk(name: PermissionName): boolean {
    if (this.permissions[name]) return true;
    // attempt to request permission synchronously (best-effort)
    // Note: requestPermission is async; here we prefer explicit grant via grantPermission or await requestPermission externally.
    return false;
  }
}

export default ActionExecutor;
