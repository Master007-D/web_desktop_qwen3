import { TrendingUp, CheckCircle, XCircle, Clock, Zap } from 'lucide-react';

interface StatisticsData {
  totalTasks: number;
  successfulTasks: number;
  failedTasks: number;
  successRate: number;
  averageExecutionTime: number;
  topActions: Array<{ action: string; count: number }>;
  learningPatternsCount: number;
}

interface StatisticsPanelProps {
  stats: StatisticsData;
}

export function StatisticsPanel({ stats }: StatisticsPanelProps) {
  const statCards = [
    {
      label: 'Total Tasks',
      value: stats.totalTasks,
      icon: Clock,
      color: 'blue',
    },
    {
      label: 'Success Rate',
      value: `${stats.successRate.toFixed(0)}%`,
      icon: TrendingUp,
      color: 'green',
    },
    {
      label: 'Avg Time',
      value: `${(stats.averageExecutionTime / 1000).toFixed(1)}s`,
      icon: Zap,
      color: 'orange',
    },
    {
      label: 'Patterns',
      value: stats.learningPatternsCount,
      icon: CheckCircle,
      color: 'purple',
    },
  ];

  const colorClasses = {
    blue: 'bg-blue-100 text-blue-600',
    green: 'bg-green-100 text-green-600',
    orange: 'bg-orange-100 text-orange-600',
    purple: 'bg-purple-100 text-purple-600',
  };

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <h3 className="text-lg font-semibold text-slate-800 mb-4">Statistics</h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {statCards.map((stat) => (
          <div key={stat.label} className="text-center">
            <div className={`inline-flex p-3 rounded-lg ${colorClasses[stat.color as keyof typeof colorClasses]} mb-2`}>
              <stat.icon size={24} />
            </div>
            <div className="text-2xl font-bold text-slate-800">{stat.value}</div>
            <div className="text-xs text-slate-500">{stat.label}</div>
          </div>
        ))}
      </div>

      {stats.topActions.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Top Actions</h4>
          <div className="space-y-2">
            {stats.topActions.map((action, idx) => (
              <div key={action.action} className="flex items-center gap-3">
                <div className="text-sm font-medium text-slate-600 w-6">#{idx + 1}</div>
                <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-blue-500 h-full"
                    style={{
                      width: `${(action.count / stats.topActions[0].count) * 100}%`,
                    }}
                  />
                </div>
                <div className="text-sm text-slate-800 font-medium min-w-[120px]">
                  {action.action}
                </div>
                <div className="text-sm text-slate-500 min-w-[40px] text-right">
                  {action.count}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
