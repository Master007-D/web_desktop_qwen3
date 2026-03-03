// import puppeteer from "puppeteer";
// import puppeteer, { Browser, Page } from "puppeteer";
import { TaskStep, TaskPlan } from '../types/agent';
import { skillSystem } from './skillSystem';
import { safetyControl } from './safetyControl';
// near top of file
import * as os from 'os';
let child_process: typeof import('child_process') | null = null;
let fs: typeof import('fs') | null = null;
try {
  // dynamic require so file can also be imported in browser without throwing
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  child_process = require('child_process');
  fs = require('fs');
} catch (e) {
  // not running in Node (likely browser), keep them null => fall back to simulation
}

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
    // onStepUpdate?: (step: TaskStep, page: puppeteer.Page) => void,
    // onConfirmation?: (step: TaskStep, page: puppeteer.Page) => Promise<boolean>,
    // onStepUpdate?: (step: TaskStep, page: Page | null) => void,
    // onConfirmation?: (step: TaskStep, page: Page | null) => Promise<boolean>,
    realMode = false // ✅ toggle between simulation and Puppeteer mode
  ): Promise<ExecutionResult> {
    if (this.executing) {
      return {
        success: false,
        message: 'Another task is already executing',
        error: 'BUSY',
      };
    }

    this.executing = true;
    const results: ExecutionResult[] = [];

    try {
      // const browser = realMode ? await puppeteer.launch({ headless: false }) : null;
      // const page = browser ? await browser.newPage() : null;

      for (const step of plan.steps) {
        this.currentStep = step;
        step.status = 'executing';
        // onStepUpdate?.(step, page);
        onStepUpdate?.(step);

        const safetyCheck = safetyControl.checkStep(step);

        if (!safetyCheck.allowed) {
          step.status = 'failed';
          // onStepUpdate?.(step, page);
          onStepUpdate?.(step);
          return {
            success: false,
            message: `Safety check failed: ${safetyCheck.reason}`,
            error: 'SAFETY_BLOCKED',
          };
        }

        if (safetyCheck.requiresConfirmation && onConfirmation) {
          // const confirmed = await onConfirmation(step, page);
          const confirmed = await onConfirmation(step);
          if (!confirmed) {
            step.status = 'failed';
            // onStepUpdate?.(step, page);
            onStepUpdate?.(step);
            return {
              success: false,
              message: 'User cancelled execution',
              error: 'USER_CANCELLED',
            };
          }
        }

        // const result = await this.executeStep(step, page);
        const result = await this.executeStep(step);
        results.push(result);

        // const result = realMode
        //   // ? await this.executeRealStep(step, page!)
        //   // : await this.executeSimulatedStep(step, page);
        //   ? await this.executeStep(step, page!)
        //   : await this.executeStep(step, page);
        step.status = result.success ? "completed" : "failed";
        skillSystem.updateSkillStats(step.skill, result.success);
        // onStepUpdate?.(step, page);
        onStepUpdate?.(step);

        if (!result.success) break;

        if (result.success) {
          step.status = 'completed';
          skillSystem.updateSkillStats(step.skill, true);
        } else {
          step.status = 'failed';
          skillSystem.updateSkillStats(step.skill, false);
         // onStepUpdate?.(step, page);
          onStepUpdate?.(step);
          return result;
        }

        // onStepUpdate?.(step, page);
        onStepUpdate?.(step);
      }

      // if (browser) await browser.close();

      return {
        success: true,
        message: 'All steps completed successfully',
        data: results,
      };
    } catch (error) {
      return {
        success: false,
        message: 'Execution failed with error',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    } finally {
      this.executing = false;
      this.currentStep = null;
    }
  }

  private async executeStep(step: TaskStep): Promise<ExecutionResult> {
  // private async executeStep(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeStep(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    try {
      await this.simulateDelay(300);

      switch (step.skill) {
        case 'open_app':
          // return this.executeOpenApp(step, page);
          return this.executeOpenApp(step);
        case 'type_text':
          // return this.executeTypeText(step, page);
          return this.executeTypeText(step);
        case 'search_web':
          // return this.executeSearchWeb(step, page);
          return this.executeSearchWeb(step);
        case 'create_file':
          // return this.executeCreateFile(step, page);
          return this.executeCreateFile(step);
        case 'press_key':
          // return this.executePressKey(step, page);
          return this.executePressKey(step);
        case 'click':
          // return this.executeClick(step, page);
          return this.executeClick(step);
        default:
          // return this.executeGeneric(step, page);
          return this.executeGeneric(step);
      }
    } catch (err: any) {
      return {
        success: false,
        // message: `Error executing real step: ${this.executeStep.step}`,
        message: `Error executing step "${step.skill}" (${step.action})`,
        error: err.message,
      };
    }
  }

  private async executeOpenApp(step: TaskStep): Promise<ExecutionResult> {
  // private async executeOpenApp(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeOpenApp(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    console.log("[ActionExecutor] Real action:", step.action);

    const appName = step.parameters.appName || step.parameters.target;

    return {
      success: true,
      message: `Would open application: ${appName}`,
      data: { action: 'open_app', app: appName, simulated: true },
    };
  }

  private async executeTypeText(step: TaskStep): Promise<ExecutionResult> {
  // private async executeTypeText(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeTypeText(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const text = step.parameters.text;

    return {
      success: true,
      message: `Would type: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`,
      data: { action: 'type_text', text, simulated: true },
    };
  }

  private async executeSearchWeb(step: TaskStep): Promise<ExecutionResult> {
  // private async executeSearchWeb(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeSearchWeb(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const query = step.parameters.query;
    const engine = step.parameters.engine || 'google';
    const url = `https://www.${engine}.com/search?q=${encodeURIComponent(query)}`;

    window.open(url, '_blank');
    // await page.goto(url);

    return {
      success: true,
      message: `Opened web search for: ${query}`,
      data: { action: 'search_web', query, url },
    };
  }

  private async executeCreateFile(step: TaskStep): Promise<ExecutionResult> {
  // private async executeCreateFile(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeCreateFile(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const path = step.parameters.path;
    const content = step.parameters.content || '';

    return {
      success: true,
      message: `Would create file: ${path}`,
      data: { action: 'create_file', path, content, simulated: true },
    };
  }

  private async executePressKey(step: TaskStep): Promise<ExecutionResult> {
  // private async executePressKey(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executePressKey(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const key = step.parameters.key;
    const modifiers = step.parameters.modifiers || [];

    return {
      success: true,
      message: `Would press: ${[...modifiers, key].join('+')}`,
      data: { action: 'press_key', key, modifiers, simulated: true },
    };
  }

  private async executeClick(step: TaskStep): Promise<ExecutionResult> {
  // private async executeClick(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeClick(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    const { x, y, button = 'left' } = step.parameters;

    return {
      success: true,
      message: `Would click at (${x}, ${y}) with ${button} button`,
      data: { action: 'click', x, y, button, simulated: true },
    };
  }

  private async executeGeneric(step: TaskStep): Promise<ExecutionResult> {
  // private async executeGeneric(step: TaskStep, page: puppeteer.Page): Promise<ExecutionResult> {
  // private async executeGeneric(step: TaskStep, page: Page | null): Promise<ExecutionResult> {
    return {
      success: true,
      message: `Executed ${step.skill}: ${step.action}`,
      data: { action: step.skill, parameters: step.parameters, simulated: true },
    };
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
