import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ModelCallTrace, SystemState } from '../types/relief';

interface AiActivityPanelProps {
  state: SystemState;
  isProcessing: boolean;
  onInspectTrace?: () => void;
  compact?: boolean;
}

export function AiActivityPanel({
  state,
  isProcessing,
  onInspectTrace,
  compact = false,
}: AiActivityPanelProps) {
  const [selectedCall, setSelectedCall] = useState<ModelCallTrace | null>(null);

  const hasMessages = state.messages.length > 0;
  const hasFacts = state.acceptedFacts.length > 0 || state.originalFacts.length > 0;
  const hasConflictsChecked = hasMessages && state.extractedMessages.length > 0;
  const hasPlan = Boolean(state.plan);
  const validationPassed =
    state.plan?.overallStatus === 'VALID' || state.plan?.overallStatus === 'WARNING';

  const stages = [
    {
      label: 'Ingestion',
      done: hasMessages,
      active: isProcessing && !hasMessages,
    },
    {
      label: 'Extraction',
      done: hasFacts,
      active: isProcessing && hasMessages && !hasFacts,
    },
    {
      label: 'Conflict Check',
      done: hasConflictsChecked,
      active: isProcessing && hasFacts && !hasPlan,
    },
    {
      label: '6-Module Plan',
      done: hasPlan,
      active: isProcessing && hasConflictsChecked && !hasPlan,
    },
    {
      label: 'Validation',
      done: hasPlan && validationPassed,
      active: false,
      flagged: state.plan?.overallStatus === 'REJECTED' || state.plan?.overallStatus === 'NEEDS REVIEW',
    },
  ];

  const totalCalls = state.tokenSummary.grandTotal.callCount;
  const inputTok = state.tokenSummary.grandTotal.inputTokens;
  const outputTok = state.tokenSummary.grandTotal.outputTokens;
  const totalTok = state.tokenSummary.grandTotal.totalTokens;
  const lastTrace = state.traces[state.traces.length - 1] ?? null;

  return (
    <>
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#172638] text-[#FFFFFF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#00AFA0]/20 text-[#00AFA0] flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold tracking-wide uppercase">
                AI Processing &amp; Model Trace
              </div>
              <div className="text-[11px] text-[#FFFFFF]/70 font-mono">
                Model: <span className="text-[#00AFA0] font-bold">{state.modelName}</span>
                {state.lastRunDurationMs !== null && (
                  <> · Last run {(state.lastRunDurationMs / 1000).toFixed(2)}s</>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isProcessing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FF9B45]/20 text-[#FF9B45] text-[11px] font-bold whitespace-nowrap">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Running Gemini Pipeline</span>
              </span>
            ) : state.lastError ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E65353]/25 text-[#FFD6D6] text-[11px] font-bold whitespace-nowrap">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Error Reported</span>
              </span>
            ) : state.plan ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#239B75]/25 text-[#9EEAD0] text-[11px] font-bold whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Validation: {state.plan.overallStatus}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#263B50] text-[#FFFFFF]/80 text-[11px] font-bold whitespace-nowrap">
                <Activity className="w-3.5 h-3.5" />
                <span>Standby</span>
              </span>
            )}

            {onInspectTrace && (
              <button
                type="button"
                onClick={onInspectTrace}
                className="px-2.5 py-1 rounded-md bg-[#263B50] hover:bg-[#00AFA0] text-[#FFFFFF] hover:text-[#172638] text-[11px] font-bold transition-colors whitespace-nowrap"
              >
                Full Trace
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Real Provider Token Accounting Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#F3F6F9] border border-[#172638]/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#263B50]/70">
                API Calls
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[#172638] tabular-nums">
                {totalCalls}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F3F6F9] border border-[#172638]/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#263B50]/70">
                Input Tokens
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[#172638] tabular-nums">
                {inputTok !== null ? inputTok.toLocaleString() : 'N/A'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F3F6F9] border border-[#172638]/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#263B50]/70">
                Output Tokens
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[#172638] tabular-nums">
                {outputTok !== null ? outputTok.toLocaleString() : 'N/A'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F3F6F9] border border-[#00AFA0]/35">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#007B70]">
                Total Provider Tokens
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[#172638] tabular-nums">
                {totalTok !== null ? totalTok.toLocaleString() : 'N/A'}
              </div>
            </div>
          </div>

          {/* Pipeline Stages */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#263B50]/70 mb-2">
              Pipeline Stages
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {stages.map((st, idx) => (
                <div
                  key={st.label}
                  className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                    st.flagged
                      ? 'bg-[#E65353]/10 border-[#E65353]/35 text-[#B42828]'
                      : st.done
                        ? 'bg-[#239B75]/10 border-[#239B75]/35 text-[#17684E]'
                        : st.active
                          ? 'bg-[#FF9B45]/15 border-[#FF9B45]/45 text-[#9A4A05]'
                          : 'bg-[#F3F6F9] border-[#172638]/10 text-[#263B50]/70'
                  }`}
                >
                  {st.active ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : st.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <span className="font-mono text-[10px] font-bold opacity-70 shrink-0">
                      0{idx + 1}
                    </span>
                  )}
                  <span className="font-semibold truncate">{st.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Call Trace Preview */}
          {!compact && state.traces.length > 0 && (
            <div className="pt-2 border-t border-[#172638]/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#263B50]/70">
                  Recorded Model Calls ({state.traces.length})
                </span>
                {lastTrace && (
                  <button
                    type="button"
                    onClick={() => setSelectedCall(lastTrace)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#007B70] hover:text-[#172638] transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect Latest Payload</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {state.traces.slice(-6).map((tr) => (
                  <button
                    key={`${tr.callNumber}-${tr.timestamp}`}
                    type="button"
                    onClick={() => setSelectedCall(tr)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono transition-colors flex items-center gap-2 ${
                      tr.status === 'error'
                        ? 'bg-[#E65353]/10 border-[#E65353]/35 text-[#B42828]'
                        : 'bg-[#F3F6F9] hover:bg-[#E7EEF5] border-[#172638]/12 text-[#172638]'
                    }`}
                  >
                    <span className="font-bold">#{tr.callNumber}</span>
                    <span className="text-[#263B50]/80">{tr.areaTag}</span>
                    <span className="text-[#007B70] tabular-nums">
                      {tr.totalTokens !== null ? `${tr.totalTokens} tok` : 'N/A'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Smooth Payload Inspection Modal */}
      <AnimatePresence>
        {selectedCall && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] bg-[#172638]/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedCall(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#FFFFFF] border border-[#172638]/15 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-[#172638] text-[#FFFFFF] flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wide">
                    Model Call #{selectedCall.callNumber} · {selectedCall.areaTag}
                  </div>
                  <div className="text-[11px] font-mono text-[#FFFFFF]/75 mt-0.5 tabular-nums">
                    {selectedCall.model} · {selectedCall.latencyMs}ms ·{' '}
                    {selectedCall.totalTokens !== null
                      ? `${selectedCall.inputTokens ?? 0} in / ${selectedCall.outputTokens ?? 0} out (${selectedCall.totalTokens} total)`
                      : 'Provider usage metadata unavailable'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCall(null)}
                  className="p-1.5 rounded-lg bg-[#263B50] hover:bg-[#00AFA0] text-[#FFFFFF] hover:text-[#172638] transition-colors"
                  aria-label="Close trace modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {selectedCall.errorMessage && (
                  <div className="p-3 rounded-xl bg-[#E65353]/10 border border-[#E65353]/35 text-[#B42828] font-mono">
                    {selectedCall.errorMessage}
                  </div>
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#263B50] mb-1.5">
                    Prompt Input
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 font-mono text-[11px] text-[#172638] whitespace-pre-wrap overflow-x-auto max-h-56">
                    {selectedCall.input}
                  </pre>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#263B50] mb-1.5">
                    Model Output
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 font-mono text-[11px] text-[#172638] whitespace-pre-wrap overflow-x-auto max-h-64">
                    {selectedCall.output}
                  </pre>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
