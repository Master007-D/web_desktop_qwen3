import { Skill } from '../types/agent';
import { Zap, CheckCircle } from 'lucide-react';

interface SkillsPanelProps {
  skills: Skill[];
}

export function SkillsPanel({ skills }: SkillsPanelProps) {
  const categories = Array.from(new Set(skills.map(s => s.category)));

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Zap className="text-yellow-500" size={20} />
        <h3 className="text-lg font-semibold text-slate-800">Available Skills</h3>
      </div>

      <div className="space-y-4">
        {categories.map((category) => {
          const categorySkills = skills.filter(s => s.category === category);

          return (
            <div key={category}>
              <h4 className="text-sm font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                {category.replace('_', ' ')}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {categorySkills.map((skill) => (
                  <div
                    key={skill.id}
                    className={`p-3 rounded-lg border ${
                      skill.enabled
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-100 bg-slate-50 opacity-50'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <CheckCircle
                        size={16}
                        className={skill.enabled ? 'text-green-500' : 'text-slate-300'}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-800">
                          {skill.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {skill.description}
                        </div>
                        {skill.usageCount > 0 && (
                          <div className="flex items-center gap-3 mt-1 text-xs text-slate-600">
                            <span>Used: {skill.usageCount}</span>
                            <span>•</span>
                            <span>Success: {(skill.successRate * 100).toFixed(0)}%</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
