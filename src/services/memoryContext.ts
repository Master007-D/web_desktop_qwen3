import { AgentContext, TaskHistory, LearningPattern } from '../types/agent';

export class MemoryContext {
  private context: AgentContext;
  private taskHistory: TaskHistory[] = [];
  private learningPatterns: LearningPattern[] = [];
  private maxHistorySize = 100;

  constructor() {
    this.context = {
      sessionId: this.generateSessionId(),
      preferences: this.loadPreferences(),
      activeApps: [],
      workingDirectory: '~',
      recentTasks: [],
      timestamp: new Date(),
    };
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private loadPreferences(): Record<string, any> {
    const stored = localStorage.getItem('agent_preferences');
    return stored ? JSON.parse(stored) : {
      defaultBrowser: 'chrome',
      confirmDestructive: true,
      verboseLogging: false,
      learningEnabled: true,
      autoLearn: false,
      shortcuts: [],
    };
  }

  getContext(): AgentContext {
    return { ...this.context };
  }

  updateContext(updates: Partial<AgentContext>) {
    this.context = {
      ...this.context,
      ...updates,
      timestamp: new Date(),
    };
  }

  setPreference(key: string, value: any) {
    this.context.preferences[key] = value;
    localStorage.setItem('agent_preferences', JSON.stringify(this.context.preferences));
  }

  addTaskToHistory(task: TaskHistory) {
    this.taskHistory.unshift(task);

    if (this.taskHistory.length > this.maxHistorySize) {
      this.taskHistory = this.taskHistory.slice(0, this.maxHistorySize);
    }

    this.context.recentTasks = this.taskHistory
      .slice(0, 10)
      .map(t => t.command);

    if (this.context.preferences.learningEnabled && task.success) {
      this.learnFromTask(task);
    }
  }

  getTaskHistory(limit?: number): TaskHistory[] {
    return limit ? this.taskHistory.slice(0, limit) : [...this.taskHistory];
  }

  getSuccessfulTasks(): TaskHistory[] {
    return this.taskHistory.filter(t => t.success);
  }

  getFailedTasks(): TaskHistory[] {
    return this.taskHistory.filter(t => !t.success);
  }

  getRecentTasks(minutes: number = 60): TaskHistory[] {
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);
    return this.taskHistory.filter(t => t.createdAt >= cutoff);
  }

  private learnFromTask(task: TaskHistory) {
    if (task.intent.confidence < 0.6) return;

    const existingPattern = this.learningPatterns.find(
      p => p.patternType === 'workflow' &&
           JSON.stringify(p.patternData.intent) === JSON.stringify(task.intent)
    );

    if (existingPattern) {
      existingPattern.usageCount++;
      existingPattern.confidence = Math.min(1, existingPattern.confidence + 0.05);
      existingPattern.lastUsedAt = new Date();
    } else {
      this.learningPatterns.push({
        id: Date.now().toString(),
        patternType: 'workflow',
        patternData: {
          intent: task.intent,
          plan: task.plan,
          averageTime: task.executionTimeMs,
        },
        confidence: 0.6,
        usageCount: 1,
        lastUsedAt: new Date(),
      });
    }

    // If auto-learn preference is enabled, try to extract shortcuts from frequent patterns
    if (this.context.preferences.autoLearn) {
      this.extractShortcuts();
    }
  }

  setAutoLearn(enabled: boolean) {
    this.context.preferences.autoLearn = !!enabled;
    localStorage.setItem('agent_preferences', JSON.stringify(this.context.preferences));
  }

  extractShortcuts(minUsage = 2) {
    const candidates = this.learningPatterns.filter(p => p.usageCount >= minUsage && p.patternType === 'workflow');
    for (const c of candidates) {
      const name = `shortcut_${c.id}`;
      const exists = (this.context.preferences.shortcuts || []).some((s: any) => s.name === name);
      if (!exists) {
        const shortcut = {
          name,
          description: `Auto-learned from repeated task (${c.usageCount} runs)`,
          plan: c.patternData.plan,
          createdAt: new Date(),
        };
        this.context.preferences.shortcuts = [...(this.context.preferences.shortcuts || []), shortcut];
      }
    }
    localStorage.setItem('agent_preferences', JSON.stringify(this.context.preferences));
    return this.context.preferences.shortcuts;
  }

  findSimilarTasks(command: string, limit: number = 5): TaskHistory[] {
    const lowerCommand = command.toLowerCase();
    const keywords = lowerCommand.split(/\s+/).filter(w => w.length > 3);

    return this.taskHistory
      .filter(t => {
        const taskCommand = t.command.toLowerCase();
        return keywords.some(kw => taskCommand.includes(kw));
      })
      .slice(0, limit);
  }

  getLearningPatterns(): LearningPattern[] {
    return [...this.learningPatterns].sort((a, b) => b.usageCount - a.usageCount);
  }

  suggestOptimization(task: TaskHistory): string | null {
    const similar = this.findSimilarTasks(task.command, 3);

    if (similar.length >= 2) {
      const avgTime = similar.reduce((sum, t) => sum + t.executionTimeMs, 0) / similar.length;

      if (task.executionTimeMs > avgTime * 1.5) {
        return 'This task took longer than usual. Consider checking system resources.';
      }
    }

    const failureRate = this.taskHistory
      .slice(0, 20)
      .filter(t => !t.success).length / Math.min(20, this.taskHistory.length);

    if (failureRate > 0.3) {
      return 'Recent failure rate is high. Consider reviewing recent commands.';
    }

    return null;
  }

  getStatistics() {
    const total = this.taskHistory.length;
    const successful = this.getSuccessfulTasks().length;
    const failed = this.getFailedTasks().length;

    const avgExecutionTime = this.taskHistory.length > 0
      ? this.taskHistory.reduce((sum, t) => sum + t.executionTimeMs, 0) / total
      : 0;

    const actionCounts: Record<string, number> = {};
    this.taskHistory.forEach(t => {
      const action = t.intent.action;
      actionCounts[action] = (actionCounts[action] || 0) + 1;
    });

    return {
      totalTasks: total,
      successfulTasks: successful,
      failedTasks: failed,
      successRate: total > 0 ? (successful / total) * 100 : 0,
      averageExecutionTime: Math.round(avgExecutionTime),
      topActions: Object.entries(actionCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([action, count]) => ({ action, count })),
      learningPatternsCount: this.learningPatterns.length,
    };
  }

  clearHistory() {
    this.taskHistory = [];
    this.context.recentTasks = [];
  }

  exportData() {
    return {
      context: this.context,
      taskHistory: this.taskHistory,
      learningPatterns: this.learningPatterns,
      exportedAt: new Date(),
    };
  }

  importData(data: any) {
    if (data.context) this.context = { ...this.context, ...data.context };
    if (data.taskHistory) this.taskHistory = data.taskHistory;
    if (data.learningPatterns) this.learningPatterns = data.learningPatterns;
  }
}

export const memoryContext = new MemoryContext();

// Add helper to get shortcuts (preferences.shortcuts)
export function getShortcuts() {
  try {
    const prefs = memoryContext.getContext().preferences;
    return prefs.shortcuts || [];
  } catch (e) {
    return [];
  }
}
