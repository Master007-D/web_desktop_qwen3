import React, { useState, useEffect } from 'react';
import { Brain, Settings, Activity, Shield, Zap, BarChart3 } from 'lucide-react';
import { CommandInput } from './components/CommandInput';
import { TaskExecutionView } from './components/TaskExecutionView';
import { TaskHistoryPanel } from './components/TaskHistoryPanel';
import { StatisticsPanel } from './components/StatisticsPanel';
import { SkillsPanel } from './components/SkillsPanel';
import { ShortcutsPanel } from './components/ShortcutsPanel';
import { SafetyRulesPanel } from './components/SafetyRulesPanel';
import { ApiKeyModal } from './components/ApiKeyModal';
import { qwenService } from './services/qwenService';
import { skillSystem } from './services/skillSystem';
import { safetyControl } from './services/safetyControl';
import { memoryContext } from './services/memoryContext';
// The actionExecutor is now handled by the backend, so we can remove this import.
// import { actionExecutor } from './services/actionExecutor';
import { TaskHistory, TaskPlan, TaskStep } from './types/agent';
import { ConfirmationModal } from './components/ConfirmationModal';
import { StepOutputModal } from './components/StepOutputModal';

type Tab = 'dashboard' | 'skills' | 'shortcuts' | 'safety' | 'stats';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [executing, setExecuting] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<TaskPlan | null>(null);
  const [currentStep, setCurrentStep] = useState<TaskStep | null>(null);
  const [taskHistory, setTaskHistory] = useState<TaskHistory[]>([]);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [desktopMode, setDesktopMode] = useState<boolean>(false);
  const [requireConfirm, setRequireConfirm] = useState<boolean>(false);
  const [useRealChrome, setUseRealChrome] = useState<boolean>(false);
  const [headfulBrowser, setHeadfulBrowser] = useState<boolean>(false);
  const [autoLearn, setAutoLearn] = useState<boolean>(false);
  const [pendingStep, setPendingStep] = useState<TaskStep | null>(null);
  const [resultMessage, setResultMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskHistory | null>(null);

  useEffect(() => {
    const hasSeenApiModal = localStorage.getItem('has_seen_api_modal');
    if (!hasSeenApiModal) {
      setShowApiKeyModal(true);
      localStorage.setItem('has_seen_api_modal', 'true');
    }
  }, []);

  const addLog = (message: string) => {
    setLog(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const handleCommand = async (command: string) => {
    setExecuting(true);
    setResultMessage(null);
    setLog([]);
    const startTime = Date.now();

    try {
      const context = memoryContext.getContext();
      const intent = await qwenService.parseCommand(command, context);
      console.log('[Intent]', intent);

      const availableSkills = skillSystem.getEnabledSkills().map(s => s.id);
      // The 8-second delay is likely for UI effect; we can keep it or remove it.
      // await new Promise(resolve => setTimeout(resolve, 8000));
      const plan = await qwenService.generatePlan(intent, availableSkills);

      // ADD THIS LINE
      console.log('[AI Generated Plan]:', JSON.stringify(plan, null, 2));

      plan.steps = plan.steps.map((step: any, idx: number) => ({
        ...step,
        id: `${Date.now()}_${idx}`,
        status: 'pending',
      }));

      setCurrentPlan(plan);
      addLog(`Plan generated with ${plan.steps.length} steps.`);
      addLog("Sending plan to backend server...");

      // --- NEW: Fetch call to the backend ---
      const response = await fetch('http://localhost:3001/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ plan }),
      });

      if (!response.ok) {
        // Handle HTTP errors from the server
        const errorData = await response.json();
        throw new Error(errorData.message || `Server error: ${response.statusText}`);
      }

  const result = await response.json();
      // --- End of new block ---

      const endTime = Date.now();
      const executionTime = endTime - startTime;

      // If server returned an executed plan (with step statuses), prefer that
      const executedPlan: TaskPlan = result.plan ?? plan;

      const task: TaskHistory = {
        id: Date.now().toString(),
        command,
        intent,
        plan: executedPlan,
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
    } catch (error: any) {
      console.error('Command execution failed:', error);
      addLog(`Error: ${error.message}`);
      setResultMessage({
        text: error.message || 'An unknown error occurred.',
        type: 'error',
      });
    } finally {
      setExecuting(false);
      setTimeout(() => {
        setCurrentPlan(null);
        setCurrentStep(null);
        setLog([]);
      }, 5000); // Keep plan/log visible for a bit longer
    }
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
    // fetch server settings
    (async () => {
      try {
        const r = await fetch('http://localhost:3001/settings');
        if (r.ok) {
          const json = await r.json();
          setDesktopMode(!!json.desktopMode);
          setRequireConfirm(!!json.requireConfirm);
          // other flags
          if (typeof json.useRealChrome === 'boolean') {
            // persist in preferences if needed
          }
          if (typeof json.autoLearn === 'boolean') {
            // persist in preferences if needed
          }
        }
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  // WebSocket for live updates (step updates and run_started)
  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket('ws://localhost:3001');
      ws.onopen = () => addLog('WS connected');
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'run_started') {
            // If we have a currentPlan without runId, and the plan matches roughly, attach runId
            const runId = msg.runId;
            const planFromServer = msg.plan;
            if (currentPlan && !((currentPlan as any).runId)) {
              // attach runId to currentPlan
              setCurrentPlan((prev) => prev ? { ...prev, runId, steps: planFromServer?.steps ?? prev.steps } : prev);
            }
          }
          if (msg.type === 'step_update') {
            const { runId, step } = msg;
            // update currentPlan if matches runId
            setCurrentPlan((prev) => {
              if (!prev) return prev;
              if ((prev as any).runId && (prev as any).runId !== runId) return prev;
              const steps = prev.steps.map((s) => (s.id === step.id ? { ...s, ...step } : s));
              return { ...prev, steps };
            });

            // also update any matching task in history
            setTaskHistory((prev) => prev.map((t) => {
              if (t.plan && (t.plan as any).runId === runId) {
                const newPlan = { ...t.plan, steps: t.plan.steps.map((s: any) => s.id === step.id ? { ...s, ...step } : s) };
                return { ...t, plan: newPlan };
              }
              return t;
            }));
            // append textual logs for the step
            if ((step as any).data && ((step as any).data.output || (step as any).data.log)) {
              const text = JSON.stringify((step as any).data.output || (step as any).data.log);
              addLog(`run:${runId} step:${step.id} -> ${text}`);
            } else {
              addLog(`run:${runId} step:${step.id} -> ${step.status}`);
            }
          }
          if (msg.type === 'step_log') {
            addLog(`run:${msg.runId} step:${msg.stepId} log: ${JSON.stringify(msg.log)}`);
          }
        } catch (e) {
          // ignore parse errors
        }
      };
      ws.onclose = () => addLog('WS disconnected');
    } catch (e) {
      // ignore ws errors in dev
    }
    return () => { try { ws?.close(); } catch (e) {} };
  }, [currentPlan]);

  // Poll for pending confirmations if desktop mode is enabled or when executing
  useEffect(() => {
    let id: any;
    const poll = async () => {
      try {
        const r = await fetch('http://localhost:3001/pending');
        if (r.ok) {
          const list = await r.json();
          if (list && list.length > 0) {
            setPendingStep(list[0].step as TaskStep);
            return;
          }
        }
        setPendingStep(null);
      } catch (e) {
        // ignore
      }
      id = setTimeout(poll, 1000);
    };
    if (desktopMode || executing) poll();
    return () => clearTimeout(id);
  }, [desktopMode, executing]);

  const updateSettings = async (settings: any) => {
    try {
      const r = await fetch('http://localhost:3001/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
      if (r.ok) {
        const json = await r.json();
        setDesktopMode(!!json.desktopMode);
        setRequireConfirm(!!json.requireConfirm);
        setUseRealChrome(!!json.useRealChrome);
        setHeadfulBrowser(!!json.headfulBrowser);
        setAutoLearn(!!json.autoLearn);
      }
    } catch (e) {
      console.warn('Failed to update settings', e);
    }
  };

  const stats = memoryContext.getStatistics();
  const skills = skillSystem.getAllSkills();
  const safetyRules = safetyControl.getAllRules();
  const shortcuts = memoryContext.getContext().preferences.shortcuts || [];

  const runShortcut = async (plan: any) => {
    if (!plan) return;
    setCurrentPlan(plan);
    addLog('Running shortcut...');
    try {
      const response = await fetch('http://localhost:3001/execute', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan })
      });
      const result = await response.json();
      addLog(`Shortcut finished: ${result.message}`);
      const task = {
        id: Date.now().toString(),
        command: `Shortcut: ${plan.summary || 'shortcut'}`,
        intent: { action: 'shortcut', parameters: {}, confidence: 1 },
        plan: result.plan ?? plan,
        status: result.success ? 'completed' : 'failed',
        result: result.data,
        success: result.success,
        executionTimeMs: 0,
        createdAt: new Date(),
        completedAt: new Date(),
      } as any;
      memoryContext.addTaskToHistory(task);
      setTaskHistory(memoryContext.getTaskHistory(20));
    } catch (e: any) {
      addLog('Shortcut failed: ' + String(e));
    }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'skills', label: 'Skills', icon: Zap },
    { id: 'shortcuts', label: 'Shortcuts', icon: Brain },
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
            <div className="ml-4 flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={desktopMode} onChange={(e) => updateSettings({ desktopMode: e.target.checked })} />
                <span className="ml-1">Desktop Mode</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={requireConfirm} onChange={(e) => updateSettings({ requireConfirm: e.target.checked })} />
                <span className="ml-1">Require Confirm</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={useRealChrome} onChange={(e) => { setUseRealChrome(e.target.checked); updateSettings({ useRealChrome: e.target.checked }); }} />
                <span className="ml-1">Use real Chrome</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={headfulBrowser} onChange={(e) => { setHeadfulBrowser(e.target.checked); updateSettings({ headfulBrowser: e.target.checked }); }} />
                <span className="ml-1">Headful Browser</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={autoLearn} onChange={(e) => { setAutoLearn(e.target.checked); updateSettings({ autoLearn: e.target.checked }); }} />
                <span className="ml-1">Auto-learn</span>
              </label>
            </div>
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
              {log.length > 0 && (
                <div className="bg-white p-4 rounded-lg shadow border border-slate-200">
                  <h3 className="font-semibold text-slate-700 mb-2">Execution Log</h3>
                  <pre className="text-xs text-slate-600 whitespace-pre-wrap bg-slate-50 p-2 rounded">
                    {log.join('\n')}
                  </pre>
                </div>
              )}
              <TaskHistoryPanel
                tasks={taskHistory}
                onTaskClick={(t) => {
                  // when a history item is clicked, display its plan and switch to dashboard
                  setCurrentPlan(t.plan);
                  setSelectedTask(t);
                  setActiveTab('dashboard');
                }}
              />
            </div>
          )}

          {activeTab === 'skills' && <SkillsPanel skills={skills} />}
          {activeTab === 'shortcuts' && (
            <ShortcutsPanel onRunShortcut={(plan) => runShortcut(plan)} />
          )}

          {activeTab === 'safety' && (
            <SafetyRulesPanel
              rules={safetyRules}
              onToggleRule={(id) => safetyControl.toggleRule(id)}
            />
          )}

          {activeTab === 'stats' && <StatisticsPanel stats={stats} />}
        </main>
      </div>

      {showApiKeyModal && (
        <ApiKeyModal
          onSave={handleApiKeySave}
          onClose={() => setShowApiKeyModal(false)}
        />
      )}
      {selectedTask && (
        // lazy load StepOutputModal
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        <React.Suspense fallback={null}>
          {/* import the modal component dynamically to avoid startup overhead */}
          <StepOutputModal task={selectedTask} onClose={() => setSelectedTask(null)} />
        </React.Suspense>
      )}
      {pendingStep && (
        <ConfirmationModal
          step={pendingStep}
          onConfirm={async () => {
            await fetch('http://localhost:3001/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stepId: pendingStep.id, approve: true }) });
            setPendingStep(null);
          }}
          onCancel={async () => {
            await fetch('http://localhost:3001/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stepId: pendingStep.id, approve: false }) });
            setPendingStep(null);
          }}
        />
      )}
    </div>
  );
}

export default App;



//I change script's part from package.json 
// "scripts": {
  //   "dev": "vite",
  //   "build": "vite build",
  //   "lint": "eslint .",
  //   "preview": "vite preview",
  //   "typecheck": "tsc --noEmit -p tsconfig.app.json"
  // },