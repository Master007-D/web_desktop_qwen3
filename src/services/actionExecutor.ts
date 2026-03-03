
// src/services/actionExecutor.ts (FULLY UPDATED)
console.log('[DEBUG] Starting to load actionExecutor.ts...');

import puppeteer, { Browser, Page } from 'puppeteer';
console.log('[DEBUG] Puppeteer imported successfully.');

import { TaskStep, TaskPlan } from '../types/agent';
console.log('[DEBUG] Types imported successfully.');

import { skillSystem } from './skillSystem';
console.log('[DEBUG] skillSystem imported successfully.');

import { safetyControl } from './safetyControl';
console.log('[DEBUG] safetyControl imported successfully.');

import * as os from 'os';
import * as pathModule from 'path';
console.log('[DEBUG] os imported successfully.');

// Use dynamic imports for Node.js modules to ensure ES Module compatibility
let childProcessModule: typeof import('node:child_process') | null = null;
let fsModule: typeof import('node:fs') | null = null;
let robotModule: any | null = null;

// An async function to initialize the modules
const initializeNodeModules = async () => {
  if (childProcessModule && fsModule) {
    return; // Already initialized
  }
  try {
    childProcessModule = await import('node:child_process');
    fsModule = await import('node:fs');
    // Try to load robotjs for desktop automation. It's optional and may fail to load
    // if native build tools are missing. We catch errors and fall back to simulation.
    try {
      // Use dynamic import for robotjs which is a CommonJS native module
      // @ts-ignore
      robotModule = await import('robotjs');
      console.log('[DEBUG] robotjs imported successfully. Desktop automation enabled.');
    } catch (e) {
      robotModule = null;
      console.warn('[DEBUG] robotjs not available. Desktop automation disabled. Install robotjs to enable real keyboard/mouse automation.');
    }
  } catch (e) {
    console.warn("Could not import Node.js modules. Running in browser compatibility mode.");
    childProcessModule = null;
    fsModule = null;
    robotModule = null;
  }
};

export interface ExecutionResult {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
}
export class ActionExecutor {
  private executing = false;
  private currentStep: TaskStep | null = null;

  async executePlan(
    plan: TaskPlan,
    onStepUpdate?: (step: TaskStep) => void,
    onConfirmation?: (step: TaskStep) => Promise<boolean>,
    realMode = false
  ): Promise<ExecutionResult> {
    if (this.executing) {
      return { success: false, message: 'Another task is already executing', error: 'BUSY' };
    }

    this.executing = true;
    const results: ExecutionResult[] = [];
    let browser: Browser | null = null;
    let page: Page | null = null;

    try {
      // Ensure node modules (fs) are available for saving artifacts
      await initializeNodeModules();

      // Prepare a runId if provided on plan or generate one to group artifacts
      const runId = (plan as any)?.runId || `run_${Date.now()}`;
      // base dir for saving artifacts (screenshots, logs)
      const artifactsBase = (fsModule && (pathModule.join(process.cwd(), 'data', 'tasks', runId))) || null;
      if (artifactsBase && fsModule) {
        try { await fsModule.promises.mkdir(artifactsBase, { recursive: true }); } catch (e) {}
      }
      if (realMode) {
        console.log("[ActionExecutor] Launching browser in real mode...");

        // Allow callers to specify a system Chrome/Chromium executable via env vars.
        // Prefer PUPPETEER_EXECUTABLE_PATH, then CHROME_PATH. If none provided, Puppeteer
        // will try to use its bundled Chromium (if installed) which may fail if not present.
        const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH || undefined;

        // Allow server settings in the plan to influence headless/headful mode
        const serverSettings = (plan as any)?.serverSettings || {};
        const launchOptions: any = {
          headless: !(serverSettings.headfulBrowser === true),
          defaultViewport: { width: 1280, height: 800 }
        };
        // If server requests real Chrome, prefer environment-provided path
        if (serverSettings.useRealChrome) {
          const execFromEnv = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH || undefined;
          if (execFromEnv) {
            launchOptions.executablePath = execFromEnv;
            console.log(`[ActionExecutor] Using executablePath from env: ${execFromEnv}`);
          }
        } else if (executablePath) {
          launchOptions.executablePath = executablePath;
          console.log(`[ActionExecutor] Using executablePath from env: ${executablePath}`);
        }

        try {
          browser = await puppeteer.launch(launchOptions);
          page = await browser.newPage();
          // Increase default timeouts to be more tolerant of slow networks / system
          try {
            page.setDefaultNavigationTimeout(60000); // 60s navigation timeout
            page.setDefaultTimeout(30000); // 30s for waits
          } catch (e) {
            // ignore if API not available in some puppeteer builds
          }
        } catch (err: any) {
          // Provide a clearer, actionable error for common Puppeteer/Chromium installation problems.
          console.error('[ActionExecutor] Failed to launch browser:', err?.message || err);
          const guidance = `Could not find or launch Chrome/Chromium. Either install the browsers Puppeteer expects or point to an existing Chrome/Chromium binary via the PUPPETEER_EXECUTABLE_PATH (or CHROME_PATH) environment variable. Example on Windows (PowerShell): $env:PUPPETEER_EXECUTABLE_PATH='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' ; npm run dev\n
To install the Chromium binary for Puppeteer, run:\n  npx puppeteer browsers install chrome\n`;
          return { success: false, message: 'Execution failed: could not launch browser', error: `${err?.message || err}\n\n${guidance}` } as ExecutionResult;
        }
      }

      for (const step of plan.steps) {
        this.currentStep = step;
        step.status = 'executing';
        onStepUpdate?.(step);

        const safetyCheck = safetyControl.checkStep(step);
        if (!safetyCheck.allowed) {
          step.status = 'failed';
          onStepUpdate?.(step);
          return { success: false, message: `Safety check failed: ${safetyCheck.reason}`, error: 'SAFETY_BLOCKED' };
        }

        if (safetyCheck.requiresConfirmation && onConfirmation) {
          const confirmed = await onConfirmation(step);
          if (!confirmed) {
            step.status = 'failed';
            onStepUpdate?.(step);
            return { success: false, message: 'User cancelled execution', error: 'USER_CANCELLED' };
          }
        }

        const result = await this.executeStep(step, page);
        // If a page is available, try to capture a screenshot and attach path to result
        try {
          if (page && fsModule) {
            const screenshotPath = pathModule.join('data', 'tasks', (plan as any)?.runId || runId, `step_${step.id}.png`);
            const absScreenshot = pathModule.join(process.cwd(), screenshotPath);
            try {
              await (page as any).screenshot({ path: absScreenshot, fullPage: false });
              // attach to result data
              if (!result.data) result.data = {};
              result.data.screenshot = screenshotPath;
            } catch (e) {
              // ignore screenshot failures
            }
          }
        } catch (e) {}

        results.push(result);

        step.status = result.success ? "completed" : "failed";
        skillSystem.updateSkillStats(step.skill, result.success);
        onStepUpdate?.(step);

        if (!result.success) {
          return result;
        }
      }

      return { success: true, message: 'All steps completed successfully', data: results };
    } catch (error) {
      console.error("[ActionExecutor] Critical error during execution:", error);
      return { success: false, message: 'Execution failed with error', error: error instanceof Error ? error.message : 'Unknown error' };
    } finally {
      if (browser) {
        await browser.close();
        console.log("[ActionExecutor] Browser closed.");
      }
      this.executing = false;
      this.currentStep = null;
    }
  }

  private async executeStep(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    try {
      await this.simulateDelay(500);
      switch (step.skill) {
        case 'open_app': return this.executeOpenApp(step);
        case 'type_text': return this.executeTypeText(step, page);
        case 'search_web': return this.executeSearchWeb(step, page);
        case 'create_file': return this.executeCreateFile(step);
        case 'press_key': return this.executePressKey(step, page);
        case 'click': return this.executeClick(step, page);
        default: return this.executeGeneric(step);
      }
    } catch (err: any) {
      return { success: false, message: `Error executing step "${step.skill}" (${step.action})`, error: err.message };
    }
  }

  private async executeOpenApp(step: TaskStep): Promise<ExecutionResult> {
    await initializeNodeModules(); // Ensure modules are loaded
    if (!childProcessModule) {
      return { success: false, message: 'child_process module not available. Cannot open app.', error: 'MODULE_NOT_FOUND' };
    }
    // const appName = step.parameters.appName || step.parameters.target;
    const appName = step.parameters.app_name || step.parameters.app || step.parameters.appName || step.parameters.target;

    // ADD THIS SAFETY CHECK
    if (!appName) {
      return {
        success: false,
        message: 'AI plan is missing the application name. Cannot execute.',
        error: 'MISSING_PARAMETER'
      };
    }
    const platform = os.platform();
    let command: string;
    let args: string[];
    try {
      if (platform === 'darwin') {
        command = 'open';
        args = ['-a', appName];
      } else if (platform === 'win32') {
        command = 'cmd.exe';
        args = ['/c', 'start', '', appName];
      } else {
        command = 'xdg-open';
        args = [appName];
      }
      childProcessModule.spawn(command, args, { detached: true });
      return { success: true, message: `Opened application: ${appName}`, data: { action: 'open_app', app: appName, simulated: false } };
    } catch (error: any) {
      return { success: false, message: `Failed to open ${appName}`, error: error.message };
    }
  }

  private async executeTypeText(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const text = step.parameters.text;
    if (page) {
      await page.keyboard.type(text);
      return { success: true, message: `Typed text: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`, data: { action: 'type_text', text, simulated: false } };
    }

    // Try robotjs if available
    await initializeNodeModules();
    if (robotModule) {
      try {
        // handle import('robotjs') returning a default export object
        const robot = (robotModule && (robotModule.default || robotModule));
        robot.typeString(robot.typeString ? text : text);
        return { success: true, message: `Typed text via robotjs: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`, data: { action: 'type_text', text, simulated: false } };
      } catch (err: any) {
        return { success: false, message: `robotjs failed to type text`, error: err?.message || err };
      }
    }

    return { success: true, message: `Would type: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`, data: { action: 'type_text', text, simulated: true } };
  }

  private async executeSearchWeb(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const query = step.parameters.query;
    const engine = step.parameters.engine || 'google';
    const url = `https://www.${engine}.com/search?q=${encodeURIComponent(query)}`;
    if (page) {
      // Try navigation with retry logic because network or browser startup can be flaky
      const maxAttempts = 3;
      let lastError: any = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
          // Try to wait for a search input, but don't fail the whole step if not found
          try {
            await page.waitForSelector('input[name="q"]', { timeout: 5000 });
          } catch (e) {
            // not a blocker; many search pages differ or block selectors in headful mode
          }
          return { success: true, message: `Performed web search for: ${query}`, data: { action: 'search_web', query, url, simulated: false } };
        } catch (err: any) {
          lastError = err;
          // small backoff before retry
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
      return { success: false, message: `Failed to navigate to search engine: ${url}`, error: lastError?.message || String(lastError) };
    } else {
      return { success: true, message: `Would perform web search for: ${query}`, data: { action: 'search_web', query, url, simulated: true } };
    }
  }

  private async executeCreateFile(step: TaskStep): Promise<ExecutionResult> {
    await initializeNodeModules(); // Ensure modules are loaded
    if (!fsModule) {
      return { success: false, message: 'fs module not available. Cannot create file.', error: 'MODULE_NOT_FOUND' };
    }
    // Accept multiple common parameter names: path, filename, target
    let targetPath: string | undefined = step.parameters.path || step.parameters.target || step.parameters.filename || step.parameters.fileName;
    const content = step.parameters.content || '';

    // If caller provided only a filename, default to the user's Desktop folder
    if (targetPath && !pathModule.isAbsolute(targetPath)) {
      // if looks like a simple filename (no path separators), place on Desktop
      if (!targetPath.includes('/') && !targetPath.includes('\\')) {
        const desktop = pathModule.join(os.homedir(), 'Desktop');
        targetPath = pathModule.join(desktop, targetPath);
      } else {
        // convert to platform-correct separators
        targetPath = pathModule.resolve(targetPath);
      }
    }

    // If still no path, default to Desktop/unnamed.txt
    if (!targetPath) {
      const desktop = pathModule.join(os.homedir(), 'Desktop');
      targetPath = pathModule.join(desktop, `new_file_${Date.now()}.txt`);
    }

    try {
      await fsModule.promises.writeFile(targetPath, content, 'utf8');
      return { success: true, message: `Successfully created file: ${targetPath}`, data: { action: 'create_file', path: targetPath, content, simulated: false } };
    } catch (error: any) {
      return { success: false, message: `Failed to create file: ${targetPath}`, error: error.message };
    }
  }

  private async executePressKey(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const key = step.parameters.key;
    const modifiers = step.parameters.modifiers || [];
    if (page) {
      for (const modifier of modifiers) {
        await page.keyboard.down(modifier);
      }
      await page.keyboard.press(key);
      for (const modifier of [...modifiers].reverse()) {
        await page.keyboard.up(modifier);
      }
      return { success: true, message: `Pressed key combination: ${[...modifiers, key].join('+')}`, data: { action: 'press_key', key, modifiers, simulated: false } };
    } else {
      // Try robotjs
      await initializeNodeModules();
      if (robotModule) {
        try {
          const robot = (robotModule && (robotModule.default || robotModule));
          const mods = modifiers.length ? modifiers : undefined;
          robot.keyTap(key, mods);
          return { success: true, message: `Pressed key combination via robotjs: ${[...modifiers, key].join('+')}`, data: { action: 'press_key', key, modifiers, simulated: false } };
        } catch (err: any) {
          return { success: false, message: `robotjs failed to press keys`, error: err?.message || err };
        }
      }

      return { success: true, message: `Would press: ${[...modifiers, key].join('+')}`, data: { action: 'press_key', key, modifiers, simulated: true } };
    }
  }

  private async executeClick(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const { x, y, button = 'left' } = step.parameters;
    if (page) {
      await page.mouse.click(x, y, { button: button as any });
      return { success: true, message: `Clicked at (${x}, ${y}) with ${button} button`, data: { action: 'click', x, y, button, simulated: false } };
    } else {
      await initializeNodeModules();
      if (robotModule) {
        try {
          const robot = (robotModule && (robotModule.default || robotModule));
          robot.moveMouse(x, y);
          robot.mouseClick(button === 'left' ? 'left' : button === 'right' ? 'right' : 'middle');
          return { success: true, message: `Clicked at (${x}, ${y}) with ${button} button via robotjs`, data: { action: 'click', x, y, button, simulated: false } };
        } catch (err: any) {
          return { success: false, message: `robotjs failed to click`, error: err?.message || err };
        }
      }

      return { success: true, message: `Would click at (${x}, ${y}) with ${button} button`, data: { action: 'click', x, y, button, simulated: true } };
    }
  }

  private async executeGeneric(step: TaskStep): Promise<ExecutionResult> {
    return { success: true, message: `Executed ${step.skill}: ${step.action} (simulated)`, data: { action: step.skill, parameters: step.parameters, simulated: true } };
  }

  private simulateDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  isExecuting(): boolean {
    return this.executing;
  }

  getCurrentStep(): TaskStep | null {
    return this.currentStep;
  }
}

export const actionExecutor = new ActionExecutor();