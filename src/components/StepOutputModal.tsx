import React from 'react';
import { TaskHistory, TaskStep } from '../types/agent';
import { X } from 'lucide-react';

interface Props {
  task: TaskHistory;
  onClose: () => void;
}

export function StepOutputModal({ task, onClose }: Props) {
  const runId = (task.plan as any)?.runId || 'unknown';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg w-11/12 max-w-3xl p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Task Outputs</h3>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X /></button>
        </div>

        <div className="space-y-4 max-h-[60vh] overflow-y-auto">
          <div className="text-sm text-slate-600">Command: <span className="font-mono">{task.command}</span></div>
          <div className="text-sm text-slate-600">Run ID: <span className="font-mono">{runId}</span></div>

          {task.plan.steps.map((step: TaskStep, idx: number) => (
            <div key={step.id} className="p-3 rounded border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium">Step {idx + 1}: {step.action}</div>
                <div className="text-xs text-slate-500">Status: {step.status}</div>
              </div>

              <div className="text-xs text-slate-600 mb-2">
                {Object.entries(step.parameters).map(([k, v]) => (
                  <div key={k}><span className="font-medium">{k}:</span> <span className="font-mono">{String(v)}</span></div>
                ))}
              </div>

              {/* show screenshot if available in step.parameters or step.data */}
              {((step as any).data && (step as any).data.screenshot) ? (
                <div>
                  <img src={`http://localhost:3001/${(step as any).data.screenshot}`} alt="screenshot" className="max-w-full rounded shadow" />
                </div>
              ) : null}

              {/* show any textual output */}
              {((step as any).data && (step as any).data.output) ? (
                <pre className="mt-2 text-xs bg-slate-50 p-2 rounded">{String((step as any).data.output)}</pre>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
