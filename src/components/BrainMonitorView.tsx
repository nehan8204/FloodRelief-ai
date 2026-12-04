import { useState } from 'react';
import { ChevronDown, ChevronRight, Cpu, Download } from 'lucide-react';
import type { SystemState } from '../types/relief';
import { AiActivityPanel } from './AiActivityPanel';
import { StatusIndicator } from './StatusIndicator';

interface BrainMonitorViewProps {
  state: SystemState;
}

export function BrainMonitorView({ state }: BrainMonitorViewProps) {
  const [expandedCalls, setExpandedCalls] = useState<Record<number, boolean>>({ 1: true });

  const toggleCall = (num: number) => {
    setExpandedCalls((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  const errorTraces = state.traces.filter((t) => t.status === 'error');

  return (
    <div className="space-y-6">
      <AiActivityPanel state={state} isProcessing={false} compact />

      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#172638] text-[#00AFA0] flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                Audit &amp; Token Accounting
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                Model Call Trace &amp; Provider Token Usage
              </h2>
              <p className="mt-1 text-xs text-[#263B50] max-w-3xl leading-relaxed">
                {state.modelJustification}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-[#F3F6F9] border border-[#172638]/15 font-mono text-xs font-semibold text-[#172638]">
              {state.modelName}
            </span>
            {state.traces.length > 0 && (
              <a
                href="/api/export/trace.txt"
                download="floodrelief_trace.txt"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#00AFA0]" />
                <span>Export Trace TXT</span>
              </a>
            )}
          </div>
        </div>

        {/* Provider-Reported Token Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12">
            <div className="text-[11px] font-semibold text-[#263B50]">
              Initial Full Run Tokens
            </div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
              {state.tokenSummary.initialRun.totalTokens !== null
                ? state.tokenSummary.initialRun.totalTokens.toLocaleString()
                : 'Unavailable'}
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-[#263B50]">
              {state.tokenSummary.initialRun.callCount} call(s) · In:{' '}
              {state.tokenSummary.initialRun.inputTokens?.toLocaleString() ?? 'N/A'} · Out:{' '}
              {state.tokenSummary.initialRun.outputTokens?.toLocaleString() ?? 'N/A'}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12">
            <div className="text-[11px] font-semibold text-[#263B50]">
              Live Update Tokens (Separate)
            </div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-[#239B75]">
              {state.tokenSummary.updates.length} update(s)
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-[#263B50] space-y-0.5">
              {state.tokenSummary.updates.length === 0 ? (
                <span>No incremental updates executed yet</span>
              ) : (
                state.tokenSummary.updates.map((u) => (
                  <div key={u.updateIndex}>
                    Update #{u.updateIndex}: {u.totalTokens?.toLocaleString() ?? 'N/A'} tokens (
                    {u.callCount} call)
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#00AFA0]/10 border border-[#00AFA0]/35">
            <div className="text-[11px] font-bold text-[#007B70]">
              Grand Total (Provider Metadata Only)
            </div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
              {state.tokenSummary.grandTotal.totalTokens !== null
                ? state.tokenSummary.grandTotal.totalTokens.toLocaleString()
                : 'Unavailable'}
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-[#007B70]">
              {state.tokenSummary.grandTotal.callCount} total calls · In:{' '}
              {state.tokenSummary.grandTotal.inputTokens?.toLocaleString() ?? 'N/A'} · Out:{' '}
              {state.tokenSummary.grandTotal.outputTokens?.toLocaleString() ?? 'N/A'}
            </div>
          </div>
        </div>

        {errorTraces.length > 0 && (
          <div className="p-4 rounded-xl bg-[#E65353]/12 border border-[#E65353]/35 text-xs text-[#B42828] space-y-1">
            <div className="font-bold">Model Execution Errors ({errorTraces.length})</div>
            {errorTraces.map((et) => (
              <div key={et.callNumber}>
                Call #{et.callNumber} ({et.areaTag}): {et.errorMessage}
              </div>
            ))}
          </div>
        )}
      </section>

      {state.traces.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-2">
          <Cpu className="w-8 h-8 text-[#172638]/40 mx-auto" />
          <div className="text-base font-bold text-[#172638]">No AI Trace Recorded Yet</div>
          <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">
            Run a message pack or live update to inspect every numbered Gemini model invocation,
            exact prompt input, structured JSON output, and real provider token usage.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {state.traces.map((t) => {
            const isOpen = !!expandedCalls[t.callNumber];
            return (
              <div
                key={t.callNumber}
                className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl overflow-hidden"
              >
                <button
                  onClick={() => toggleCall(t.callNumber)}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#F3F6F9] transition-colors flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#172638]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#263B50]" />
                    )}
                    <span className="font-mono font-bold text-[#172638]">
                      Call #{t.callNumber}
                    </span>
                    <span className="text-[#263B50]/60">·</span>
                    <span className="font-mono text-[#172638]">{t.model}</span>
                    <span className="text-[#263B50]/60">·</span>
                    <span className="capitalize font-bold text-[#007B70]">
                      Area: {t.areaTag}
                    </span>
                    <span className="text-[#263B50]/60">·</span>
                    <span className="text-[#263B50]">
                      {t.phase === 'initial_run'
                        ? 'Initial Full Run'
                        : `Live Update #${t.updateIndex}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs tabular-nums text-[#172638]">
                      {t.usageMetadataAvailable
                        ? `In ${t.inputTokens ?? 'N/A'} / Out ${t.outputTokens ?? 'N/A'} / Total ${
                            t.totalTokens ?? 'N/A'
                          }`
                        : 'Usage metadata omitted'}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#263B50]">
                      {t.latencyMs}ms
                    </span>
                    <StatusIndicator status={t.status === 'success' ? 'VALID' : 'error'} />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-[#172638]/10 bg-[#F3F6F9] space-y-3">
                    {t.errorMessage && (
                      <div className="p-3 rounded-lg bg-[#E65353]/12 border border-[#E65353]/35 text-xs text-[#B42828]">
                        {t.errorMessage}
                      </div>
                    )}
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#263B50] mb-1">
                        Exact Prompt Input
                      </div>
                      <pre className="p-3 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 text-xs font-mono text-[#172638] whitespace-pre-wrap max-h-64 overflow-y-auto">
                        {t.input}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70] mb-1">
                        Exact Model Output
                      </div>
                      <pre className="p-3 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 text-xs font-mono text-[#172638] whitespace-pre-wrap max-h-72 overflow-y-auto">
                        {t.output || '(empty response)'}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
