import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { APP_CONFIG, resolveSafeFile } from './server/config';
import {
  createEmptyState,
  loadPersistedState,
  savePersistedState,
} from './server/engine/stateStore';
import {
  formatHumanOperationalReport,
  formatTraceText,
} from './server/engine/traceManager';
import { processLiveUpdate, runInitialPack } from './server/engine/updateManager';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  let currentState = loadPersistedState();

  // API Routes
  app.get('/api/health', (_req, res) => {
    const key = process.env.GEMINI_API_KEY?.trim();
    const apiKeyConfigured = Boolean(key && key !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, model: APP_CONFIG.modelName, apiKeyConfigured });
  });

  app.get('/api/state', (_req, res) => {
    res.json(currentState);
  });

  app.get('/api/data-files', (_req, res) => {
    try {
      if (!fs.existsSync(APP_CONFIG.dataDir)) {
        return res.json({ files: [] });
      }
      const files = fs
        .readdirSync(APP_CONFIG.dataDir)
        .filter((f) => f.endsWith('.txt'))
        .sort();
      return res.json({ files });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list data directory.',
      });
    }
  });

  app.post('/api/ingest', async (req, res) => {
    try {
      const { rawText, filename, dataFilename } = req.body as {
        rawText?: string;
        filename?: string;
        dataFilename?: string;
      };

      let textToProcess = '';
      let resolvedSourceName = 'uploaded_messages.txt';

      if (typeof dataFilename === 'string' && dataFilename.trim()) {
        const safePath = resolveSafeFile(APP_CONFIG.dataDir, dataFilename.trim());
        if (!fs.existsSync(safePath)) {
          return res.status(404).json({ error: `File "${dataFilename}" not found in data/.` });
        }
        textToProcess = fs.readFileSync(safePath, 'utf-8');
        resolvedSourceName = path.basename(safePath);
      } else if (typeof rawText === 'string' && rawText.trim()) {
        textToProcess = rawText;
        resolvedSourceName =
          typeof filename === 'string' && filename.trim()
            ? path.basename(filename.trim())
            : 'uploaded_messages.txt';
      } else {
        return res
          .status(400)
          .json({ error: 'Provide either rawText or a valid dataFilename.' });
      }

      const nextState = await runInitialPack(textToProcess, resolvedSourceName);
      currentState = nextState;

      if (nextState.lastError && !nextState.plan) {
        return res.status(502).json({
          error: nextState.lastError,
          state: nextState,
        });
      }

      return res.json(nextState);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process message pack.',
      });
    }
  });

  app.post('/api/update', async (req, res) => {
    try {
      const { messageText } = req.body as { messageText?: string };
      if (typeof messageText !== 'string' || !messageText.trim()) {
        return res.status(400).json({ error: 'messageText is required.' });
      }
      if (!currentState.plan) {
        return res.status(400).json({
          error: 'No active operational plan exists. Run an initial message pack first.',
        });
      }

      const result = await processLiveUpdate(currentState, messageText.trim());
      currentState = result.state;

      return res.json({
        state: currentState,
        updateRecord: result.updateRecord,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process live update.',
      });
    }
  });

  app.post('/api/reset', (_req, res) => {
    currentState = createEmptyState();
    savePersistedState(currentState);
    res.json(currentState);
  });

  app.get('/api/export/plan.json', (_req, res) => {
    if (!currentState.plan) {
      return res.status(404).json({ error: 'No operational plan available to export.' });
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="floodrelief_plan.json"');
    return res.send(JSON.stringify(currentState.plan, null, 2));
  });

  app.get('/api/export/trace.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="floodrelief_trace.json"');
    return res.send(
      JSON.stringify(
        {
          runId: currentState.runId,
          sourceFilename: currentState.sourceFilename,
          modelName: currentState.modelName,
          modelJustification: currentState.modelJustification,
          tokenSummary: currentState.tokenSummary,
          traces: currentState.traces,
          rejectedProposals: currentState.rejectedProposals,
          updates: currentState.updates,
        },
        null,
        2
      )
    );
  });

  app.get('/api/export/trace.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="floodrelief_trace.txt"');
    return res.send(formatTraceText(currentState));
  });

  app.get('/api/export/report.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="floodrelief_report.txt"');
    return res.send(formatHumanOperationalReport(currentState));
  });

  // Vite middleware in development; static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(APP_CONFIG.port, '0.0.0.0', () => {
    console.log(`FloodRelief AI server listening on http://0.0.0.0:${APP_CONFIG.port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
