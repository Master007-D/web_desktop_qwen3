import { Skill } from '../types/agent';

export class SkillSystem {
  private skills: Map<string, Skill> = new Map();

  constructor() {
    this.initializeSkills();
  }

  private initializeSkills() {
    const defaultSkills: Skill[] = [
      {
        id: 'open_app',
        name: 'Open Application',
        description: 'Launches or switches to a specified application. Use this to start a program.',
        category: 'app_control',
        parametersSchema: { app_name: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'close_app',
        name: 'Close Application',
        description: 'Close a running application',
        category: 'app_control',
        parametersSchema: { appName: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'type_text',
        name: 'Type Text',
        description: 'Simulates keyboard text input into the currently active element.',
        category: 'input',
        parametersSchema: { text: 'string', selector: 'string (optional)' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'press_key',
        name: 'Press Key',
        description: 'Simulate keyboard shortcut or key press',
        category: 'system',
        parametersSchema: { key: 'string', modifiers: 'array' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'click',
        name: 'Click Element',
        description: 'Finds and clicks a UI element on the screen using a CSS selector or coordinates.',
        category: 'input',
        parametersSchema: { selector: 'string', x: 'number', y: 'number', button: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'search_web',
        name: 'Web Search',
        description: 'Opens a browser and performs a web search for a given query.',
        category: 'web',
        parametersSchema: { query: 'string', engine: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'create_file',
        name: 'Create File',
        description: 'Creates a new file at a specified path with given content.',
        category: 'file_mgmt',
        parametersSchema: { path: 'string', content: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'delete_file',
        name: 'Delete File',
        description: 'Delete a file (requires confirmation)',
        category: 'file_mgmt',
        parametersSchema: { path: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'move_file',
        name: 'Move File',
        description: 'Move or rename a file',
        category: 'file_mgmt',
        parametersSchema: { source: 'string', destination: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'read_file',
        name: 'Read File',
        description: 'Reads and returns the content of a specified file.',
        category: 'file_mgmt',
        parametersSchema: { path: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'write_file',
        name: 'Write File',
        description: 'Write content to a file',
        category: 'file_mgmt',
        parametersSchema: { path: 'string', content: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'take_screenshot',
        name: 'Take Screenshot',
        description: 'Capture screen or window',
        category: 'media',
        parametersSchema: { region: 'string', savePath: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'run_command',
        name: 'Run Command',
        description: 'Execute system command (requires confirmation)',
        category: 'system',
        parametersSchema: { command: 'string', args: 'array' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      // --- Advanced Skills for Reasoning & Analysis ---
      {
        id: 'get_page_content',
        name: 'Get Web Page Content',
        description: 'Extracts all visible text from the current web page. Crucial for understanding search results or page content.',
        category: 'analysis',
        parametersSchema: {},
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'get_active_window',
        name: 'Get Active Window',
        description: 'Returns the title of the currently active window. Use this to understand the current context.',
        category: 'analysis',
        parametersSchema: {},
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'list_files',
        name: 'List Files in Directory',
        description: 'Lists all files and folders in a specified directory. Use this to analyze file structures.',
        category: 'analysis',
        parametersSchema: { path: 'string' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
      {
        id: 'wait_for_element',
        name: 'Wait for Element',
        description: 'Pauses execution until a specific UI element appears on the page. Essential for handling dynamic content.',
        category: 'control_flow',
        parametersSchema: { selector: 'string', timeout: 'number' },
        enabled: true,
        usageCount: 0,
        successRate: 0,
      },
    ];

    defaultSkills.forEach(skill => {
      this.skills.set(skill.id, skill);
    });
  }

  getAllSkills(): Skill[] {
    return Array.from(this.skills.values());
  }

  getEnabledSkills(): Skill[] {
    return this.getAllSkills().filter(s => s.enabled);
  }

  getSkill(id: string): Skill | undefined {
    return this.skills.get(id);
  }

  updateSkillStats(id: string, success: boolean) {
    const skill = this.skills.get(id);
    if (skill) {
      skill.usageCount++;
      skill.successRate = ((skill.successRate * (skill.usageCount - 1)) + (success ? 1 : 0)) / skill.usageCount;
    }
  }

  getSkillsByCategory(category: string): Skill[] {
    return this.getAllSkills().filter(s => s.category === category);
  }
}

export const skillSystem = new SkillSystem();
