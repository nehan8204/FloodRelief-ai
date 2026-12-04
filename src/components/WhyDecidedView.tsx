import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, HelpCircle, ShieldCheck } from 'lucide-react';
import type { PlanningArea, SystemState } from '../types/relief';
import { StatusIndicator } from './StatusIndicator';

interface WhyDecidedViewProps {
  state: SystemState;
}

const AREA_STYLES: Record<PlanningArea | 'governance', string> = {
  shelter: 'bg-[#FF9B45]/15 text-[#9A4A05] border-[#FF9B45]/40',
  food: 'bg-[#239B75]/12 text-[#17684E] border-[#239B75]/35',
  transport: 'bg-[#00AFA0]/12 text-[#007B70] border-[#00AFA0]/35',
  medical: 'bg-[#263B50]/10 text-[#172638] border-[#263B50]/25',
  budget: 'bg-[#FF9B45]/12 text-[#9A4A05] border-[#FF9B45]/35',
  shifts: 'bg-[#263B50]/12 text-[#263B50] border-[#263B50]/30',
  governance: 'bg-[#F3F6F9] text-[#172638] border-[#172638]/20',
};

export function WhyDecidedView({ state }: WhyDecidedViewProps) {
  const plan = state.plan;
  const [filter, setFilter] = useState<'all' | 'rejected' | PlanningArea>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!plan || plan.decisionExplanations.length === 0) {
    return (
      <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-3">
        <HelpCircle className="w-8 h-8 text-[#172638]/40 mx-auto" />
        <div className="text-base font-bold text-[#172638]">
          Explainable Decision Log Empty
        </div>
        <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">
          Process a message pack in Relief Command to inspect the exact source message, conflict
          rule, mathematical calculation, and final impact behind every planning decision.
        </p>
        <div className="pt-1">
          <Link
            to="/command"
            className="inline-flex items-center px-4 py-2 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors"
          >
            Go to Relief Command
          </Link>
        </div>
      </div>
    );
  }

  const items = plan.decisionExplanations.filter((d) => {
    if (filter === 'all') return true;
    if (filter === 'rejected') return d.status === 'rejected';
    return d.area === filter;
  });

  const rejectedCount = plan.decisionExplanations.filter((d) => d.status === 'rejected').length;

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007B70]">
              Full Decision Traceability
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#172638] mt-0.5">
              WHY DID THE AI DECIDE THIS?
            </h2>
            <p className="text-xs text-[#263B50] mt-1 max-w-3xl">
              Every major number, restriction, conflict resolution, and blocked proposal traces
              through 7 deterministic steps back to the original field message.
            </p>
          </div>
          <div className="text-xs font-mono font-semibold text-[#263B50] tabular-nums">
            {plan.decisionExplanations.length} documented decisions · {rejectedCount} rejected
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            ['all', 'shelter', 'food', 'transport', 'medical', 'budget', 'shifts', 'rejected'] as const
          ).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? 'bg-[#172638] text-[#FFFFFF]'
                  : 'bg-[#F3F6F9] text-[#263B50] hover:text-[#172638] border border-[#172638]/12'
              }`}
            >
              {tab === 'rejected' ? `Rejected (${rejectedCount})` : tab}
            </button>
          ))}
        </div>
      </section>

      {/* Expandable 7-Element Explanations */}
      <div className="space-y-3">
        {items.map((dec, idx) => {
          const isOpen = expandedId === dec.id || (expandedId === null && idx === 0);
          return (
            <div
              key={dec.id}
              className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl overflow-hidden"
            >
              <button
                onClick={() => setExpandedId(isOpen ? '__none__' : dec.id)}
                className="w-full px-5 py-4 text-left hover:bg-[#F3F6F9] transition-colors flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#172638] shrink-0 mt-0.5" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#263B50] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded border ${
                          AREA_STYLES[dec.area]
                        }`}
                      >
                        {dec.area}
                      </span>
                      <span className="text-sm font-bold text-[#172638]">{dec.title}</span>
                    </div>
                    <div className="text-xs text-[#263B50]">
                      Source: <span className="font-mono font-semibold">{dec.sourceMessage.messageId}</span> ({dec.sourceMessage.sender}
                      {dec.sourceMessage.date ? `, ${dec.sourceMessage.date}` : ''})
                    </div>
                  </div>
                </div>

                <StatusIndicator
                  status={
                    dec.status === 'accepted'
                      ? 'VALID'
                      : dec.status === 'warning'
                        ? 'WARNING'
                        : 'REJECTED'
                  }
                />
              </button>

              {isOpen && (
                <div className="px-6 pb-6 pt-4 border-t border-[#172638]/10 bg-[#F3F6F9] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                      1. Original Source Message
                    </div>
                    <div className="font-mono text-[11px] text-[#172638]">
                      {dec.sourceMessage.messageId} · {dec.sourceMessage.sender} ·{' '}
                      {dec.sourceMessage.date || 'Date unspecified'}
                    </div>
                    <p className="text-[#172638] leading-relaxed italic">
                      &ldquo;{dec.sourceMessage.excerpt}&rdquo;
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                      2. Extracted Operational Fact
                    </div>
                    <div className="font-mono text-[#172638] font-semibold">
                      {dec.extractedFact}
                    </div>
                    <div className="pt-2 text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                      3. Conflict Detected
                    </div>
                    <div className={dec.conflict ? 'text-[#9A4A05] font-medium' : 'text-[#263B50]'}>
                      {dec.conflict || 'None — single authoritative source.'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                      4. Applicable Rule
                    </div>
                    <p className="text-[#172638] leading-relaxed">{dec.rule}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                      5. Exact Calculation
                    </div>
                    <p className="font-mono tabular-nums text-[#172638] leading-relaxed">
                      {dec.calculation}
                    </p>
                  </div>

                  <div className="md:col-span-2 p-4 rounded-xl bg-[#FFFFFF] border border-[#172638]/15 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-[240px]">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#172638]">
                        6. Final Decision
                      </div>
                      <p className="text-sm font-semibold text-[#172638]">{dec.finalDecision}</p>
                    </div>
                    <div className="space-y-1 shrink-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                        7. Affected Operations
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {dec.affectedOperations.map((op) => (
                          <span
                            key={op}
                            className="px-2 py-0.5 rounded bg-[#00AFA0]/15 text-[#007B70] font-semibold text-[11px]"
                          >
                            {op}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {rejectedCount === 0 && (
        <div className="p-4 rounded-xl bg-[#239B75]/10 border border-[#239B75]/30 text-xs text-[#17684E] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>No rule-violating proposals have been rejected in the current session.</span>
        </div>
      )}
    </div>
  );
}
