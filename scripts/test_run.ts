import { actionExecutor } from '../src/services/actionExecutor.js';

const plan: any = {
  steps: [
    {
      id: 'step1',
      skill: 'create_file',
      action: 'create_file',
      parameters: {
        path: 'C:/Users/Desai_Parag/Desktop/test_from_agent_direct.txt',
        content: 'Hello from direct test'
      },
      requiresConfirmation: false,
      status: 'pending'
    },
    {
      id: 'step2',
      skill: 'type_text',
      action: 'type_text',
      parameters: {
        text: 'Automated typing test'
      },
      requiresConfirmation: false,
      status: 'pending'
    }
  ],
  estimatedTime: 500,
  requiredSkills: ['create_file', 'type_text'],
  safetyLevel: 'safe'
};

(async () => {
  console.log('Starting local test run (desktopMode)...');
  // Force desktop mode by passing realMode = false
  const result = await actionExecutor.executePlan(plan, (step) => {
    console.log('[TEST] Step update:', step.skill, step.status);
  }, async (step) => {
    console.log('[TEST] Confirmation for', step.skill);
    return true;
  }, false);

  console.log('Test run finished:', result);
})();
