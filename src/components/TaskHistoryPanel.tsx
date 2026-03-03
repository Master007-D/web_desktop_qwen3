import { TaskHistory } from '../types/agent';
import { CheckCircle, XCircle, Clock } from 'lucide-react';

interface TaskHistoryPanelProps {
  tasks: TaskHistory[];
  onTaskClick?: (task: TaskHistory) => void;
}

export function TaskHistoryPanel({ tasks, onTaskClick }: TaskHistoryPanelProps) {
  const formatTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const formatDate = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <h3 className="text-lg font-semibold text-slate-800 mb-4">Task History</h3>

      {tasks.length === 0 ? (
        <div className="text-center py-8 text-slate-500">
          <Clock size={48} className="mx-auto mb-2 opacity-50" />
          <p>No tasks executed yet</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {tasks.map((task) => (
            <button
              key={task.id}
              onClick={() => onTaskClick?.(task)}
              className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all"
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-1">
                  {task.success ? (
                    <CheckCircle className="text-green-600" size={18} />
                  ) : (
                    <XCircle className="text-red-600" size={18} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">
                    {task.command}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                    <span>{task.intent.action}</span>
                    <span>•</span>
                    <span>{formatTime(task.executionTimeMs)}</span>
                    <span>•</span>
                    <span>{formatDate(task.createdAt)}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
