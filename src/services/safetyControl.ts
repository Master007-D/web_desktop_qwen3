import { SafetyRule, TaskStep } from '../types/agent';

export class SafetyControl {
  private rules: SafetyRule[] = [];

  constructor() {
    this.initializeDefaultRules();
  }

  private initializeDefaultRules() {
    this.rules = [
      {
        id: '1',
        ruleType: 'confirmation_required',
        pattern: 'delete_*',
        enabled: true,
        description: 'Require confirmation for all delete operations',
      },
      {
        id: '2',
        ruleType: 'confirmation_required',
        pattern: 'run_command',
        enabled: true,
        description: 'Require confirmation for system commands',
      },
      {
        id: '3',
        ruleType: 'blacklist',
        pattern: '/system/*',
        enabled: true,
        description: 'Prevent operations on system directories',
      },
      {
        id: '4',
        ruleType: 'blacklist',
        pattern: 'rm -rf /*',
        enabled: true,
        description: 'Prevent dangerous deletion commands',
      },
      {
        id: '5',
        ruleType: 'confirmation_required',
        pattern: 'move_file',
        enabled: true,
        description: 'Confirm file moves to prevent accidental data loss',
      },
    ];
  }

  checkStep(step: TaskStep): { allowed: boolean; reason?: string; requiresConfirmation: boolean } {
    for (const rule of this.rules) {
      if (!rule.enabled) continue;

      const matches = this.matchesPattern(step, rule.pattern);

      if (matches) {
        if (rule.ruleType === 'blacklist') {
          return {
            allowed: false,
            reason: `Blocked by safety rule: ${rule.description}`,
            requiresConfirmation: false,
          };
        }

        if (rule.ruleType === 'confirmation_required') {
          return {
            allowed: true,
            requiresConfirmation: true,
          };
        }
      }
    }

    const isDangerous = this.isDangerousOperation(step);

    return {
      allowed: true,
      requiresConfirmation: isDangerous || step.requiresConfirmation,
    };
  }

  private matchesPattern(step: TaskStep, pattern: string): boolean {
    const wildcardPattern = pattern.replace(/\*/g, '.*');
    const regex = new RegExp(`^${wildcardPattern}$`, 'i');

    if (regex.test(step.skill) || regex.test(step.action)) {
      return true;
    }

    const paramValues = Object.values(step.parameters).map(v => String(v));
    return paramValues.some(val => regex.test(val));
  }

  private isDangerousOperation(step: TaskStep): boolean {
    const dangerousActions = ['delete', 'remove', 'kill', 'terminate', 'format', 'wipe'];
    const dangerousKeywords = ['system32', 'windows', 'program files', '/usr', '/bin', '/etc'];

    const actionLower = step.action.toLowerCase();
    if (dangerousActions.some(action => actionLower.includes(action))) {
      return true;
    }

    const paramValues = Object.values(step.parameters).map(v => String(v).toLowerCase());
    return paramValues.some(val =>
      dangerousKeywords.some(keyword => val.includes(keyword))
    );
  }

  addRule(rule: Omit<SafetyRule, 'id'>): SafetyRule {
    const newRule: SafetyRule = {
      ...rule,
      id: Date.now().toString(),
    };
    this.rules.push(newRule);
    return newRule;
  }

  removeRule(id: string) {
    this.rules = this.rules.filter(r => r.id !== id);
  }

  toggleRule(id: string) {
    const rule = this.rules.find(r => r.id === id);
    if (rule) {
      rule.enabled = !rule.enabled;
    }
  }

  getAllRules(): SafetyRule[] {
    return [...this.rules];
  }
}

export const safetyControl = new SafetyControl();
