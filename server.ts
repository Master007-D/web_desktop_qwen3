// server.js
import express from 'express';
import cors from 'cors';
import path from 'path';
import http from 'http';
import { WebSocketServer } from 'ws';
import fs from 'fs';

// IMPORTANT: We import the ActionExecutor implementation.
import { actionExecutor as _ae } from './src/services/actionExecutor_real.js';
// actionExecutor implementation comes from a runtime JS module. Provide a weak type here
const actionExecutor: any = _ae as any;

const app = express();
const PORT = 3001; // Use a different port than your React app

app.use(cors()); // Allow requests from your frontend
app.use(express.json()); // To parse JSON request bodies

// Serve persisted artifacts (screenshots, results) under /data
app.use('/data', express.static(path.join(process.cwd(), 'data')));

// Create HTTP server (so we can attach a WebSocket server to it)
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast(obj: any) {
  const data = JSON.stringify(obj);
  for (const ws of wss.clients) {
    if (ws.readyState === ws.OPEN) ws.send(data);
  }
}

// WebSocket auth and connection handling
wss.on('connection', (ws, req) => {
  try {
    const url = req.url || '';
    const qp = new URL('http://localhost' + url).searchParams;
    const token = qp.get('token');
    const expected = process.env.WEBSOCKET_TOKEN || '';
    if (expected && token !== expected) {
      // unauthorized
      try { ws.close(1008, 'Unauthorized'); } catch (e) {}
      return;
    }
  } catch (e) {
    // ignore
  }
  ws.send(JSON.stringify({ type: 'ws_connected', time: Date.now() }));
});

// In-memory server settings and pending confirmations
const serverSettings: { desktopMode: boolean; requireConfirm: boolean; useRealChrome: boolean; headfulBrowser: boolean; autoLearn: boolean } = {
  desktopMode: process.env.DESKTOP_MODE === 'true' || false,
  requireConfirm: false,
  useRealChrome: false,
  headfulBrowser: false,
  autoLearn: false,
};

type Pending = { step: any; resolve: (approved: boolean) => void };
const pendingConfirmations: Map<string, Pending> = new Map();

// Settings endpoints
app.get('/settings', (_req: any, res: any) => {
  res.json(serverSettings);
});

app.post('/settings', (req: any, res: any) => {
  const { desktopMode, requireConfirm, useRealChrome, headfulBrowser, autoLearn } = req.body;
  if (typeof desktopMode === 'boolean') serverSettings.desktopMode = desktopMode;
  if (typeof requireConfirm === 'boolean') serverSettings.requireConfirm = requireConfirm;
  if (typeof useRealChrome === 'boolean') serverSettings.useRealChrome = useRealChrome;
  if (typeof headfulBrowser === 'boolean') serverSettings.headfulBrowser = headfulBrowser;
  if (typeof autoLearn === 'boolean') serverSettings.autoLearn = autoLearn;
  res.json(serverSettings);
});

// Pending confirmations list
app.get('/pending', (_req: any, res: any) => {
  const list = Array.from(pendingConfirmations.entries()).map(([id, p]) => ({ id, step: p.step }));
  res.json(list);
});

// Confirm endpoint called by frontend to approve/deny a pending step
app.post('/confirm', (req: any, res: any) => {
  const { stepId, approve } = req.body;
  if (!stepId || typeof approve !== 'boolean') return res.status(400).json({ success: false, message: 'Invalid body' });
  const pending = pendingConfirmations.get(stepId);
  if (!pending) return res.status(404).json({ success: false, message: 'Pending confirmation not found' });
  pending.resolve(approve);
  pendingConfirmations.delete(stepId);
  res.json({ success: true });
});

// The main API endpoint to execute a plan
app.post('/execute', async (req: any, res: any) => {
  const { plan } = req.body;

  if (!plan) {
    return res.status(400).json({ success: false, message: 'No plan provided.' });
  }

  console.log('Received plan from frontend (brief):', { steps: plan.steps?.length || 0 });

  // Create a runId for grouping live updates and persisted artifacts
  const runId = `run_${Date.now()}`;
  try { (plan as any).runId = runId; } catch (e) {}

  // prepare directory for this run
  const runDir = path.join(process.cwd(), 'data', 'tasks', runId);
  try { fs.mkdirSync(runDir, { recursive: true }); } catch (e) {}
  // Broadcast run_started so clients can map live updates to this plan
  try { broadcast({ type: 'run_started', runId, plan }); } catch (e) {}

  // Attach server settings snapshot to the plan so the executor can honor headful/useRealChrome
  try { (plan as any).serverSettings = { ...serverSettings }; } catch (e) {}

  try {
    // interactive skills that should require confirmation when enabled
    const interactiveSkills = new Set(['press_key', 'type_text', 'click', 'open_app']);

    const result = await actionExecutor.executePlan(
      plan,
      // onStepUpdate callback
      (step: any) => {
        console.log(`[SERVER] Step Update: ${step.skill} - ${step.status}`);
        // Broadcast step update with runId so clients can correlate
        try {
          broadcast({ type: 'step_update', runId, step });
          // if step includes textual output or logs, send as a separate log event
          try {
            const maybeLog = (step.data && (step.data.output || step.data.log || null));
            if (maybeLog) broadcast({ type: 'step_log', runId, stepId: step.id, log: maybeLog });
          } catch (e) {}
        } catch (e) {}
      },
      // onConfirmation callback - if serverSettings.requireConfirm and the skill is interactive,
      // create a pending confirmation and wait for frontend to approve/deny (5s timeout auto-approve)
      async (step: any) => {
        if (!serverSettings.requireConfirm || !interactiveSkills.has(step.skill)) {
          return true;
        }

        console.log(`[SERVER] Waiting for user confirmation for step ${step.id} (${step.skill})`);

        return await new Promise<boolean>((resolve) => {
          pendingConfirmations.set(step.id, { step, resolve });
          // auto-approve after 5 seconds if no response
          setTimeout(() => {
            if (pendingConfirmations.has(step.id)) {
              pendingConfirmations.get(step.id)?.resolve(true);
              pendingConfirmations.delete(step.id);
              console.log(`[SERVER] Auto-approved step ${step.id} after timeout`);
            }
          }, 5000);
        });
      },
      // Pass realMode = !desktopMode (if desktopMode true, we avoid launching Puppeteer)
      !serverSettings.desktopMode
    );

    // Attach executed plan and runId to result
    try { (result as any).plan = plan; (result as any).runId = runId; } catch (e) {}

    // Persist result to disk for inspection (alongside any screenshots the executor saved)
    try {
      const outPath = path.join(runDir, 'result.json');
      fs.writeFileSync(outPath, JSON.stringify({ result, plan, runId }, null, 2), 'utf8');
    } catch (e) {
      console.warn('Failed to persist task result to disk:', String(e));
    }

    // Append to simple JSON DB for long-term history
    try {
      const dbDir = path.join(process.cwd(), 'data', 'db');
      try { fs.mkdirSync(dbDir, { recursive: true }); } catch (e) {}
      const dbFile = path.join(dbDir, 'tasks.json');
      let db: any[] = [];
      try {
        if (fs.existsSync(dbFile)) {
          const raw = fs.readFileSync(dbFile, 'utf8');
          db = JSON.parse(raw || '[]');
        }
      } catch (e) { db = []; }
      db.push({ id: runId, createdAt: new Date().toISOString(), result: result, plan });
      fs.writeFileSync(dbFile, JSON.stringify(db, null, 2), 'utf8');
    } catch (e) {
      console.warn('Failed to append task to DB:', String(e));
    }

    console.log('Execution finished:', result);
    res.json(result);

  } catch (err: any) {
    console.error('[SERVER] Error during execution:', err);
    res.status(500).json({ success: false, message: 'An internal error occurred.', error: err?.message || String(err) });
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Backend server (HTTP+WS) is running on http://localhost:${PORT}`);
});








      