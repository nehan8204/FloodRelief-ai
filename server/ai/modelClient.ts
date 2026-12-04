import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import { APP_CONFIG } from '../config';
import type { AreaTag, ModelCallTrace, TokenTotals } from '../../src/types/relief';

export interface ModelCallOptions {
  areaTag: AreaTag;
  phase: 'initial_run' | 'live_update';
  updateIndex: number | null;
  systemInstruction: string;
  prompt: string;
  responseSchema?: Schema;
  modelOverride?: string;
}

export interface ModelCallResult<T = unknown> {
  ok: boolean;
  data: T | null;
  rawText: string;
  trace: ModelCallTrace;
  error?: string;
}

export class TrackedModelClient {
  private callCounter = 0;
  private traces: ModelCallTrace[] = [];

  constructor(initialTraces: ModelCallTrace[] = []) {
    this.traces = [...initialTraces];
    this.callCounter = initialTraces.reduce((max, t) => Math.max(max, t.callNumber), 0);
  }

  public getTraces(): ModelCallTrace[] {
    return [...this.traces];
  }

  public resetTraces(): void {
    this.traces = [];
    this.callCounter = 0;
  }

  public getCallCountForUpdate(updateIndex: number): number {
    return this.traces.filter(
      (t) => t.phase === 'live_update' && t.updateIndex === updateIndex
    ).length;
  }

  private createClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return null;
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  public async callJson<T>(options: ModelCallOptions): Promise<ModelCallResult<T>> {
    const model = options.modelOverride || APP_CONFIG.modelName;
    const callNumber = ++this.callCounter;
    const startMs = Date.now();
    const timestamp = new Date().toISOString();

    const ai = this.createClient();
    if (!ai) {
      const errorMsg =
        'GEMINI_API_KEY is not configured in environment secrets. Configure GEMINI_API_KEY in Settings > Secrets.';
      const trace: ModelCallTrace = {
        callNumber,
        timestamp,
        phase: options.phase,
        updateIndex: options.updateIndex,
        model,
        areaTag: options.areaTag,
        input: options.prompt,
        output: '',
        usageMetadataAvailable: false,
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        latencyMs: Date.now() - startMs,
        status: 'error',
        errorMessage: errorMsg,
      };
      this.traces.push(trace);
      return { ok: false, data: null, rawText: '', trace, error: errorMsg };
    }

    const maxAttempts = 2;
    let lastError = 'Unknown model invocation error';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const apiPromise = ai.models.generateContent({
          model,
          contents: options.prompt,
          config: {
            systemInstruction: options.systemInstruction,
            responseMimeType: 'application/json',
            ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
            ...(model.startsWith('gemini-4')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`Model call timed out after ${APP_CONFIG.modelTimeoutMs}ms`)),
            APP_CONFIG.modelTimeoutMs
          )
        );

        const response = await Promise.race([apiPromise, timeoutPromise]);
        const rawText = (response.text ?? '').trim();

        const usage = response.usageMetadata;
        const hasUsage =
          usage !== undefined &&
          (typeof usage.promptTokenCount === 'number' ||
            typeof usage.candidatesTokenCount === 'number' ||
            typeof usage.totalTokenCount === 'number');

        const inputTokens =
          typeof usage?.promptTokenCount === 'number' ? usage.promptTokenCount : null;
        const outputTokens =
          typeof usage?.candidatesTokenCount === 'number' ? usage.candidatesTokenCount : null;
        const totalTokens =
          typeof usage?.totalTokenCount === 'number'
            ? usage.totalTokenCount
            : inputTokens !== null && outputTokens !== null
              ? inputTokens + outputTokens
              : null;

        let parsed: T;
        try {
          const cleanedJson = rawText
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();
          parsed = JSON.parse(cleanedJson) as T;
        } catch (parseErr) {
          const msg = `Model returned invalid JSON: ${
            parseErr instanceof Error ? parseErr.message : String(parseErr)
          }`;
          const trace: ModelCallTrace = {
            callNumber,
            timestamp,
            phase: options.phase,
            updateIndex: options.updateIndex,
            model,
            areaTag: options.areaTag,
            input: options.prompt,
            output: rawText,
            usageMetadataAvailable: hasUsage,
            inputTokens,
            outputTokens,
            totalTokens,
            latencyMs: Date.now() - startMs,
            status: 'error',
            errorMessage: msg,
          };
          this.traces.push(trace);
          return { ok: false, data: null, rawText, trace, error: msg };
        }

        const trace: ModelCallTrace = {
          callNumber,
          timestamp,
          phase: options.phase,
          updateIndex: options.updateIndex,
          model,
          areaTag: options.areaTag,
          input: options.prompt,
          output: rawText,
          usageMetadataAvailable: hasUsage,
          inputTokens,
          outputTokens,
          totalTokens,
          latencyMs: Date.now() - startMs,
          status: 'success',
          errorMessage: null,
        };
        this.traces.push(trace);
        return { ok: true, data: parsed, rawText, trace };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        const isTransient =
          /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|timeout|ECONNRESET/i.test(lastError);
        if (attempt < maxAttempts && isTransient) {
          await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
          continue;
        }
        break;
      }
    }

    const trace: ModelCallTrace = {
      callNumber,
      timestamp,
      phase: options.phase,
      updateIndex: options.updateIndex,
      model,
      areaTag: options.areaTag,
      input: options.prompt,
      output: '',
      usageMetadataAvailable: false,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      latencyMs: Date.now() - startMs,
      status: 'error',
      errorMessage: lastError,
    };
    this.traces.push(trace);
    return { ok: false, data: null, rawText: '', trace, error: lastError };
  }
}

export function computeTokenSummary(traces: ModelCallTrace[]): {
  initialRun: TokenTotals;
  updates: Array<{ updateIndex: number } & TokenTotals>;
  grandTotal: TokenTotals;
} {
  const summarize = (subset: ModelCallTrace[]): TokenTotals => {
    if (subset.length === 0) {
      return {
        callCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usageMetadataComplete: true,
      };
    }

    let complete = true;
    let inputSum = 0;
    let outputSum = 0;
    let totalSum = 0;
    let anyInput = false;
    let anyOutput = false;
    let anyTotal = false;

    for (const item of subset) {
      if (!item.usageMetadataAvailable) {
        complete = false;
        continue;
      }
      if (item.inputTokens !== null) {
        inputSum += item.inputTokens;
        anyInput = true;
      } else {
        complete = false;
      }
      if (item.outputTokens !== null) {
        outputSum += item.outputTokens;
        anyOutput = true;
      } else {
        complete = false;
      }
      if (item.totalTokens !== null) {
        totalSum += item.totalTokens;
        anyTotal = true;
      } else {
        complete = false;
      }
    }

    return {
      callCount: subset.length,
      inputTokens: anyInput ? inputSum : null,
      outputTokens: anyOutput ? outputSum : null,
      totalTokens: anyTotal ? totalSum : null,
      usageMetadataComplete: complete,
    };
  };

  const initialRun = summarize(traces.filter((t) => t.phase === 'initial_run'));
  const updateIndices = Array.from(
    new Set(
      traces
        .filter((t) => t.phase === 'live_update' && t.updateIndex !== null)
        .map((t) => t.updateIndex as number)
    )
  ).sort((a, b) => a - b);

  const updates = updateIndices.map((idx) => ({
    updateIndex: idx,
    ...summarize(traces.filter((t) => t.phase === 'live_update' && t.updateIndex === idx)),
  }));

  const grandTotal = summarize(traces);

  return { initialRun, updates, grandTotal };
}
