import { TaskStep, TaskPlan } from '../types/agent';
import { CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';

interface TaskExecutionViewProps {
  plan: TaskPlan;
  currentStep?: TaskStep | null;
}

export function TaskExecutionView({ plan, currentStep }: TaskExecutionViewProps) {
  const getStepIcon = (step: TaskStep) => {
    switch (step.status) {
      case 'completed':
        return <CheckCircle className="text-green-600" size={20} />;
      case 'failed':
        return <XCircle className="text-red-600" size={20} />;
      case 'executing':
        return <Clock className="text-blue-600 animate-spin" size={20} />;
      default:
        return <Clock className="text-slate-400" size={20} />;
    }
  };

  const getSafetyBadge = () => {
    const colors = {
      safe: 'bg-green-100 text-green-800',
      caution: 'bg-yellow-100 text-yellow-800',
      dangerous: 'bg-red-100 text-red-800',
    };

    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${colors[plan.safetyLevel]}`}>
        {plan.safetyLevel.toUpperCase()}
      </span>
    );
  };

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-800">Execution Plan</h3>
        {getSafetyBadge()}
      </div>

      <div className="space-y-3">
        {plan.steps.map((step, idx) => (
          <div
            key={step.id}
            className={`p-3 rounded-lg border-2 transition-all ${
              step.status === 'executing'
                ? 'border-blue-500 bg-blue-50'
                : step.status === 'completed'
                ? 'border-green-200 bg-green-50'
                : step.status === 'failed'
                ? 'border-red-200 bg-red-50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-0.5">{getStepIcon(step)}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-slate-600">Step {idx + 1}</span>
                  <span className="text-sm text-slate-500">→</span>
                  <span className="text-sm font-semibold text-slate-800">{step.action}</span>
                  {step.requiresConfirmation && (
                    <span className="flex items-center gap-1 text-xs text-orange-600 bg-orange-100 px-2 py-0.5 rounded">
                      <AlertTriangle size={12} />
                      Confirmation Required
                    </span>
                  )}
                </div>
                {Object.keys(step.parameters).length > 0 && (
                  <div className="text-xs text-slate-600 mt-1">
                    {Object.entries(step.parameters).map(([key, value]) => (
                      <div key={key}>
                        <span className="font-medium">{key}:</span>{' '}
                        <span className="font-mono">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {/* Thumbnail if screenshot available */}
                {((step as any).data && (step as any).data.screenshot) && (
                  <div className="mt-2">
                    <img
                      src={`http://localhost:3001/${(step as any).data.screenshot}`}
                      alt="thumb"
                      className="max-w-xs rounded shadow cursor-pointer"
                      onClick={() => {
                        // open in new tab (StepOutputModal also available via TaskHistory click)
                        window.open(`http://localhost:3001/${(step as any).data.screenshot}`, '_blank');
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>Estimated time: {(plan.estimatedTime / 1000).toFixed(1)}s</span>
          <span>Required skills: {plan.requiredSkills.length}</span>
        </div>
      </div>
    </div>
  );
}
