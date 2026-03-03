import React from 'react';
import { memoryContext, getShortcuts } from '../services/memoryContext';

interface Shortcut {
  name: string;
  description?: string;
  plan?: any;
}

interface Props {
  onRunShortcut?: (plan: any) => void;
}

export function ShortcutsPanel({ onRunShortcut }: Props) {
  const shortcuts = getShortcuts();

  if (!shortcuts || shortcuts.length === 0) {
    return (
      <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
        <h3 className="text-lg font-semibold">Shortcuts</h3>
        <p className="text-sm text-slate-500 mt-4">No shortcuts learned yet. Enable Auto-learn or create a shortcut from a task.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border-2 border-slate-200 p-6">
      <h3 className="text-lg font-semibold mb-4">Shortcuts</h3>
      <div className="space-y-3">
        {shortcuts.map((s: any) => (
          <div key={s.name} className="flex items-center justify-between p-3 border rounded">
            <div>
              <div className="font-medium">{s.name}</div>
              <div className="text-xs text-slate-500">{s.description}</div>
            </div>
            <div className="flex gap-2">
              <button
                className="px-3 py-1 bg-blue-600 text-white rounded"
                onClick={() => onRunShortcut?.(s.plan)}
              >Run</button>
              <button
                className="px-3 py-1 border rounded"
                onClick={() => {
                  // remove shortcut
                  const prefs = memoryContext.getContext().preferences;
                  prefs.shortcuts = (prefs.shortcuts || []).filter((x: any) => x.name !== s.name);
                  memoryContext.updateContext({ preferences: prefs });
                }}
              >Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
