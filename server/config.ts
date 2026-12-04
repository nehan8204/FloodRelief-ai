import path from 'path';

export const APP_CONFIG = {
  port: Number(process.env.PORT || 3000),
  modelName: process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite',
  modelJustification:
    'gemini-3.1-flash-lite is selected from the approved small-model list for fast, low-token structured extraction of bilingual (English + Roman Urdu) operational messages, while all arithmetic and constraint validation run deterministically in code.',
  modelTimeoutMs: 45_000,
  maxUpdateModelCalls: 5,
  dataDir: path.resolve(process.cwd(), 'data'),
  exportsDir: path.resolve(process.cwd(), 'exports'),
  stateFilePath: path.resolve(process.cwd(), 'exports', 'state.json'),
};

export function resolveSafeFile(baseDir: string, filename: string): string {
  const cleanName = path.basename(filename);
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path outside allowed directory.');
  }
  return resolved;
}
