import fs from 'fs';
import { APP_CONFIG } from '../config';
import type { SystemState } from '../../src/types/relief';

export function createEmptyState(): SystemState {
  return {
    runId: null,
    sourceFilename: null,
    modelName: APP_CONFIG.modelName,
    modelJustification: APP_CONFIG.modelJustification,
    lastRunDurationMs: null,
    messages: [],
    extractedMessages: [],
    originalFacts: [],
    acceptedFacts: [],
    supersededFacts: [],
    rejectedProposals: [],
    plan: null,
    traces: [],
    updates: [],
    tokenSummary: {
      initialRun: {
        callCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usageMetadataComplete: true,
      },
      updates: [],
      grandTotal: {
        callCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usageMetadataComplete: true,
      },
    },
    lastError: null,
  };
}

export function loadPersistedState(): SystemState {
  try {
    if (!fs.existsSync(APP_CONFIG.exportsDir)) {
      fs.mkdirSync(APP_CONFIG.exportsDir, { recursive: true });
    }
    if (fs.existsSync(APP_CONFIG.stateFilePath)) {
      const raw = fs.readFileSync(APP_CONFIG.stateFilePath, 'utf-8');
      const parsed = JSON.parse(raw) as SystemState;
      return {
        ...createEmptyState(),
        ...parsed,
        modelName: APP_CONFIG.modelName,
        modelJustification: APP_CONFIG.modelJustification,
      };
    }
  } catch {
    // Fall back safely to empty state if state file is corrupted
  }
  return createEmptyState();
}

export function savePersistedState(state: SystemState): void {
  if (!fs.existsSync(APP_CONFIG.exportsDir)) {
    fs.mkdirSync(APP_CONFIG.exportsDir, { recursive: true });
  }
  fs.writeFileSync(APP_CONFIG.stateFilePath, JSON.stringify(state, null, 2), 'utf-8');
}
