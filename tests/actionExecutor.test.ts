import { describe, it, expect, vi, beforeAll } from 'vitest';

// Mock robotjs so tests don't interact with the OS
vi.mock('robotjs', () => ({
  default: {
    typeString: vi.fn(),
    keyTap: vi.fn(),
    moveMouse: vi.fn(),
    mouseClick: vi.fn(),
  }
}));

import { actionExecutor as _ae } from '../src/services/actionExecutor_real.js';
const actionExecutor: any = _ae as any;

describe('ActionExecutor (desktop mode with mocked robotjs)', () => {
  it('should create a file and type text using robotjs (mocked)', async () => {
    const plan: any = {
      steps: [
        {
          id: 't1',
          skill: 'create_file',
          action: 'create_file',
          parameters: { path: './tests/tmp_test_file.txt', content: 'hello test' },
          requiresConfirmation: false,
          status: 'pending',
        },
        {
          id: 't2',
          skill: 'type_text',
          action: 'type_text',
          parameters: { text: 'test typing' },
          requiresConfirmation: false,
          status: 'pending',
        },
      ],
      estimatedTime: 100,
      requiredSkills: ['create_file', 'type_text'],
      safetyLevel: 'safe',
    };

    const result = await actionExecutor.executePlan(plan, undefined, undefined, false);
    if (!result.success) console.error('Result:', result);
    expect(result.success).toBe(true);
  });
});
