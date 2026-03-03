export interface AgentContext {
  userId?: string;
  sessionId: string;
  preferences: Record<string, any>;
  activeApps: string[];
  workingDirectory: string;
  recentTasks: string[];
  timestamp: Date;
}

export interface TaskIntent {
  action: string;
  target?: string;
  parameters: Record<string, any>;
  confidence: number;
}

export interface TaskPlan {
  steps: TaskStep[];
  estimatedTime: number;
  requiredSkills: string[];
  safetyLevel: 'safe' | 'caution' | 'dangerous';
}

export interface TaskStep {
  id: string;
  skill: string;
  action: string;
  parameters: Record<string, any>;
  requiresConfirmation: boolean;
  status: 'pending' | 'executing' | 'completed' | 'failed';
}

export interface TaskHistory {
  id: string;
  command: string;
  intent: TaskIntent;
  plan: TaskPlan;
  status: 'pending' | 'executing' | 'completed' | 'failed';
  result?: any;
  success: boolean;
  executionTimeMs: number;
  createdAt: Date;
  completedAt?: Date;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  // category: 'app_control' | 'file_mgmt' | 'web' | 'system' | 'text' | 'media';
  category: 'app_control' | 'file_mgmt' | 'web' | 'system' | 'text' | 'media' | 'input' | 'analysis' | 'control_flow';
  parametersSchema: Record<string, any>;
  enabled: boolean;
  usageCount: number;
  successRate: number;
}

export interface SafetyRule {
  id: string;
  ruleType: 'whitelist' | 'blacklist' | 'confirmation_required';
  pattern: string;
  enabled: boolean;
  description: string;
}

export interface LearningPattern {
  id: string;
  patternType: 'workflow' | 'preference' | 'shortcut';
  patternData: Record<string, any>;
  confidence: number;
  usageCount: number;
  lastUsedAt: Date;
}
