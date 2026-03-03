// electron/preload.ts
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('actionExecutor', {
  requestPermission: async (name: string, reason?: string) => {
    return await ipcRenderer.invoke('action-executor-request-permission', { name, reason });
  },

  executeStep: async (step: any) => {
    // Basic client-side validation if desired (e.g. sanitize step)
    return await ipcRenderer.invoke('action-executor-execute-step', step);
  }
});
