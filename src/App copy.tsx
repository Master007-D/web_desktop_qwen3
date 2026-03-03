import { useState, useEffect } from 'react';
import { Brain, Settings, Activity, Shield, Zap, BarChart3 } from 'lucide-react';
import { CommandInput } from './components/CommandInput';
import { TaskExecutionView } from './components/TaskExecutionView';
import { TaskHistoryPanel } from './components/TaskHistoryPanel';
import { StatisticsPanel } from './components/StatisticsPanel';
import { SkillsPanel } from './components/SkillsPanel';
import { SafetyRulesPanel } from './components/SafetyRulesPanel';
import { ConfirmationModal } from './components/ConfirmationModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { qwenService } from './services/qwenService';
import { skillSystem } from './services/skillSystem';
import { safetyControl } from './services/safetyControl';
import { memoryContext } from './services/memoryContext';
import { actionExecutor } from './services/actionExecutor';
import { TaskHistory, TaskPlan, TaskStep } from './types/agent';

type Tab = 'dashboard' | 'skills' | 'safety' | 'stats';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [executing, setExecuting] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<TaskPlan | null>(null);
  const [currentStep, setCurrentStep] = useState<TaskStep | null>(null);
  const [taskHistory, setTaskHistory] = useState<TaskHistory[]>([]);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pendingStep, setPendingStep] = useState<TaskStep | null>(null);
  const [confirmationResolver, setConfirmationResolver] = useState<((confirmed: boolean) => void) | null>(null);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [resultMessage, setResultMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const hasSeenApiModal = localStorage.getItem('has_seen_api_modal');
    if (!hasSeenApiModal) {
      setShowApiKeyModal(true);
      localStorage.setItem('has_seen_api_modal', 'true');
    }
  }, []);

  const handleCommand = async (command: string) => {
    setExecuting(true);
    setResultMessage(null);
    const startTime = Date.now();

    try {
      const context = memoryContext.getContext();
      const intent = await qwenService.parseCommand(command, context);
      console.log('[Intent]', intent);

      const availableSkills = skillSystem.getEnabledSkills().map(s => s.id);
      await new Promise(resolve => setTimeout(resolve, 8000)); // 8 sec delay
      const plan = await qwenService.generatePlan(intent, availableSkills);

      plan.steps = plan.steps.map((step: any, idx: number) => ({
        ...step,
        id: `${Date.now()}_${idx}`,
        status: 'pending',
      }));

      setCurrentPlan(plan);

      const result = await actionExecutor.executePlan(
        plan,
        (step) => {
          setCurrentStep({ ...step });
        },
        async (step) => {
          return new Promise<boolean>((resolve) => {
            setPendingStep(step);
            setShowConfirmation(true);
            setConfirmationResolver(() => resolve);
          });
        }
      );

      const endTime = Date.now();
      const executionTime = endTime - startTime;

      const task: TaskHistory = {
        id: Date.now().toString(),
        command,
        intent,
        plan,
        status: result.success ? 'completed' : 'failed',
        result: result.data,
        success: result.success,
        executionTimeMs: executionTime,
        createdAt: new Date(),
        completedAt: new Date(),
      };

      memoryContext.addTaskToHistory(task);
      setTaskHistory(memoryContext.getTaskHistory(20));

      setResultMessage({
        text: result.message,
        type: result.success ? 'success' : 'error',
      });

      setTimeout(() => {
        setResultMessage(null);
      }, 5000);
    } catch (error) {
      console.error('Command execution failed:', error);
      setResultMessage({
        text: error instanceof Error ? error.message : 'Unknown error occurred',
        type: 'error',
      });
    } finally {
      setExecuting(false);
      setTimeout(() => {
        setCurrentPlan(null);
        setCurrentStep(null);
      }, 3000);
    }
  };

  const handleConfirmation = (confirmed: boolean) => {
    if (confirmationResolver) {
      confirmationResolver(confirmed);
      setConfirmationResolver(null);
    }
    setShowConfirmation(false);
    setPendingStep(null);
  };

  const handleApiKeySave = (apiKey: string) => {
    qwenService.setApiKey(apiKey);
    localStorage.setItem('qwen_api_key', apiKey);
  };

  useEffect(() => {
    const savedKey = localStorage.getItem('qwen_api_key');
    if (savedKey) {
      qwenService.setApiKey(savedKey);
    }
  }, []);

  const stats = memoryContext.getStatistics();
  const skills = skillSystem.getAllSkills();
  const safetyRules = safetyControl.getAllRules();

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'skills', label: 'Skills', icon: Zap },
    { id: 'safety', label: 'Safety', icon: Shield },
    { id: 'stats', label: 'Statistics', icon: BarChart3 },
  ] as const;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="max-w-7xl mx-auto px-4 py-6">
        <header className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl shadow-lg">
                <Brain className="text-white" size={32} />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-800">AI Desktop Agent</h1>
                <p className="text-slate-600">Powered by Qwen3 Coder</p>
              </div>
            </div>
            <button
              onClick={() => setShowApiKeyModal(true)}
              className="p-3 bg-white rounded-lg border-2 border-slate-200 hover:border-slate-300 transition-colors"
              title="Configure API Key"
            >
              <Settings className="text-slate-600" size={20} />
            </button>
          </div>

          <div className="flex gap-2 mb-6">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as Tab)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border-2 border-slate-200'
                }`}
              >
                <tab.icon size={18} />
                {tab.label}
              </button>
            ))}
          </div>

          <CommandInput onSubmit={handleCommand} disabled={executing} />

          {resultMessage && (
            <div
              className={`mt-4 p-4 rounded-lg border-2 ${
                resultMessage.type === 'success'
                  ? 'bg-green-50 border-green-200 text-green-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {resultMessage.text}
            </div>
          )}
        </header>

        <main>
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {currentPlan && (
                <TaskExecutionView plan={currentPlan} currentStep={currentStep} />
              )}
              <TaskHistoryPanel tasks={taskHistory} />
            </div>
          )}

          {activeTab === 'skills' && <SkillsPanel skills={skills} />}

          {activeTab === 'safety' && (
            <SafetyRulesPanel
              rules={safetyRules}
              onToggleRule={(id) => safetyControl.toggleRule(id)}
            />
          )}

          {activeTab === 'stats' && <StatisticsPanel stats={stats} />}
        </main>
      </div>

      {showConfirmation && pendingStep && (
        <ConfirmationModal
          step={pendingStep}
          onConfirm={() => handleConfirmation(true)}
          onCancel={() => handleConfirmation(false)}
        />
      )}

      {showApiKeyModal && (
        <ApiKeyModal
          onSave={handleApiKeySave}
          onClose={() => setShowApiKeyModal(false)}
        />
      )}
    </div>
  );
}

export default App;
