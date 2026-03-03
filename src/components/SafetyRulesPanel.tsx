import { SafetyRule } from '../types/agent';
import { Shield, AlertTriangle } from 'lucide-react';

interface SafetyRulesPanelProps {
  rules: SafetyRule[];
  onToggleRule?: (id: string) => void;
}

export function SafetyRulesPanel({ rules, onToggleRule }: SafetyRulesPanelProps) {
  const getRuleTypeColor = (type: string) => {
    switch (type) {
      case 'blacklist':
        return 'bg-red-100 text-red-700';
      case 'whitelist':
        return 'bg-green-100 text-green-700';
      case 'confirmation_required':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Shield className="text-blue-600" size={20} />
        <h3 className="text-lg font-semibold text-slate-800">Safety Rules</h3>
      </div>

      <div className="space-y-3">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className={`p-4 rounded-lg border-2 transition-all ${
              rule.enabled
                ? 'border-slate-200 bg-white'
                : 'border-slate-100 bg-slate-50 opacity-60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-1">
                <AlertTriangle
                  size={18}
                  className={rule.enabled ? 'text-orange-500' : 'text-slate-400'}
                />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-xs font-medium px-2 py-1 rounded ${getRuleTypeColor(rule.ruleType)}`}>
                    {rule.ruleType.replace('_', ' ').toUpperCase()}
                  </span>
                  <code className="text-sm font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {rule.pattern}
                  </code>
                </div>
                <p className="text-sm text-slate-600">{rule.description}</p>
              </div>
              {onToggleRule && (
                <button
                  onClick={() => onToggleRule(rule.id)}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                    rule.enabled
                      ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                      : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                  }`}
                >
                  {rule.enabled ? 'Disable' : 'Enable'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
