import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { APP_CONFIG } from './server/config';
import { parseRawMessages } from './server/ai/messageReader';
import { loadPersistedState } from './server/engine/stateStore';
import {
  formatHumanOperationalReport,
  formatTraceText,
} from './server/engine/traceManager';
import { processLiveUpdate, runInitialPack } from './server/engine/updateManager';

/**
 * Unified CLI entry point:
 *   npx tsx cli.ts <path-to-text-file>
 *
 * Takes every message file in the exact same way through one command without flags or hints:
 * - If the file contains multiple messages (or no active plan exists yet), runs full planning.
 * - If an active plan already exists and the file contains a single incoming message, applies it as a live update.
 * - Prints the complete operational plan, trace, and token totals to stdout and saves exports.
 */
async function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error('Usage: npx tsx cli.ts <path-to-message-file.txt>');
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: file not found at ${resolvedPath}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(resolvedPath, 'utf-8');
  const parsedProbe = parseRawMessages(rawText);
  const existingState = loadPersistedState();

  let finalState = existingState;

  if (existingState.plan && parsedProbe.length === 1) {
    console.log(`Applying live update from ${path.basename(resolvedPath)}...`);
    const result = await processLiveUpdate(existingState, rawText);
    finalState = result.state;
    console.log(`\nUpdate Status: ${result.updateRecord.status.toUpperCase()}`);
    console.log(`Reason: ${result.updateRecord.statusReason}`);
    if (result.updateRecord.affectedAreas.length > 0) {
      console.log(`Affected Areas: ${result.updateRecord.affectedAreas.join(', ')}`);
    }
  } else {
    console.log(`Running full 5-day planning on ${path.basename(resolvedPath)} (${parsedProbe.length} messages)...`);
    finalState = await runInitialPack(rawText, path.basename(resolvedPath));
  }

  if (!fs.existsSync(APP_CONFIG.exportsDir)) {
    fs.mkdirSync(APP_CONFIG.exportsDir, { recursive: true });
  }

  const reportText = formatHumanOperationalReport(finalState);
  const traceText = formatTraceText(finalState);

  fs.writeFileSync(path.join(APP_CONFIG.exportsDir, 'floodrelief_plan.json'), JSON.stringify(finalState.plan, null, 2));
  fs.writeFileSync(path.join(APP_CONFIG.exportsDir, 'floodrelief_trace.txt'), traceText);
  fs.writeFileSync(path.join(APP_CONFIG.exportsDir, 'floodrelief_report.txt'), reportText);

  console.log('\n' + reportText);
  console.log('\n' + traceText);
  console.log(`\nSaved outputs to ${APP_CONFIG.exportsDir}/`);
}

main().catch((err) => {
  console.error('CLI error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
