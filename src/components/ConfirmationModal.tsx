import { TaskStep } from '../types/agent';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmationModalProps {
  step: TaskStep;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({ step, onConfirm, onCancel }: ConfirmationModalProps) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
        <div className="p-6">
          <div className="flex items-start gap-4 mb-4">
            <div className="flex-shrink-0 p-3 bg-orange-100 rounded-full">
              <AlertTriangle className="text-orange-600" size={24} />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-slate-800 mb-1">
                Confirmation Required
              </h3>
              <p className="text-sm text-slate-600">
                This action requires your confirmation before proceeding.
              </p>
            </div>
            <button
              onClick={onCancel}
              className="flex-shrink-0 p-1 hover:bg-slate-100 rounded transition-colors"
            >
              <X size={20} className="text-slate-500" />
            </button>
          </div>

          <div className="bg-slate-50 rounded-lg p-4 mb-6">
            <div className="text-sm font-medium text-slate-700 mb-2">Action Details:</div>
            <div className="space-y-2 text-sm">
              <div>
                <span className="text-slate-600">Skill:</span>{' '}
                <span className="font-semibold text-slate-800">{step.skill}</span>
              </div>
              <div>
                <span className="text-slate-600">Action:</span>{' '}
                <span className="font-semibold text-slate-800">{step.action}</span>
              </div>
              {Object.entries(step.parameters).map(([key, value]) => (
                <div key={key}>
                  <span className="text-slate-600">{key}:</span>{' '}
                  <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">
                    {String(value)}
                  </code>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              className="flex-1 px-4 py-2.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors font-medium"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Confirm & Execute
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
