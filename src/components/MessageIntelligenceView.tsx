import { useState } from 'react';
import { ChevronDown, ChevronRight, Languages, Search, Send } from 'lucide-react';
import type { PlanningArea, SystemState } from '../types/relief';
import { StatusIndicator } from './StatusIndicator';

interface MessageIntelligenceViewProps {
  state: SystemState;
  isProcessing: boolean;
  onSubmitLiveMessage: (text: string) => Promise<void>;
}

type MessageFilter =
  | 'all'
  | 'accepted'
  | 'superseded'
  | 'rejected'
  | 'irrelevant'
  | 'needs_review';

const ALL_AREAS: PlanningArea[] = [
  'shelter',
  'food',
  'transport',
  'medical',
  'budget',
  'shifts',
];

export function MessageIntelligenceView({
  state,
  isProcessing,
  onSubmitLiveMessage,
}: MessageIntelligenceViewProps) {
  const [filter, setFilter] = useState<MessageFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [incomingText, setIncomingText] = useState('');

  const extractedLookup = new Map(state.extractedMessages.map((m) => [m.messageId, m]));

  const filteredMessages = state.messages.filter((msg) => {
    const ext = extractedLookup.get(msg.id);
    if (filter !== 'all' && ext?.classification !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        msg.rawText.toLowerCase().includes(q) ||
        msg.id.toLowerCase().includes(q) ||
        (ext?.sender ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomingText.trim() || isProcessing || !state.plan) return;
    const text = incomingText.trim();
    setIncomingText('');
    await onSubmitLiveMessage(text);
  };

  const latestUpdate =
    state.updates.length > 0 ? state.updates[state.updates.length - 1] : null;

  return (
    <div className="space-y-6">
      {/* Live Update Submission & Comparison */}
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
              English &amp; Roman Urdu Ingestion
            </div>
            <h2 className="text-xl font-extrabold text-[#172638] mt-0.5">
              Messages &amp; Live Field Updates
            </h2>
          </div>
          <div className="text-xs font-mono text-[#263B50]">
            Max 5 model calls · 60s budget per live message
          </div>
        </div>

        {!state.plan ? (
          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 text-xs text-[#263B50]">
            Ingest an initial message pack on Relief Command first to unlock live incremental
            updates.
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitUpdate(e)} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={incomingText}
              onChange={(e) => setIncomingText(e.target.value)}
              disabled={isProcessing}
              placeholder="Submit incoming WhatsApp, email, or official notice (English or Roman Urdu)..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#F3F6F9] border border-[#172638]/15 text-sm text-[#172638] placeholder:text-[#263B50]/60 focus:outline-none focus:border-[#00AFA0]"
            />
            <button
              type="submit"
              disabled={isProcessing || !incomingText.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-[#00AFA0]" />
              <span>{isProcessing ? 'Extracting & Validating...' : 'Apply Live Message'}</span>
            </button>
          </form>
        )}

        {latestUpdate && (
          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-[#172638] tabular-nums">
                Update #{latestUpdate.updateIndex} ({latestUpdate.messageId}) ·{' '}
                {latestUpdate.modelCallsUsed} call(s) · {latestUpdate.durationMs} ms ·{' '}
                {latestUpdate.planPreserved
                  ? 'Previous Valid Plan Preserved'
                  : 'Plan Recomputed'}
              </div>
              <StatusIndicator status={latestUpdate.status} />
            </div>

            <div className="text-xs text-[#263B50]">{latestUpdate.statusReason}</div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {ALL_AREAS.map((area) => {
                const changed = latestUpdate.affectedAreas.includes(area);
                return (
                  <span
                    key={area}
                    className={`px-2.5 py-1 rounded border capitalize font-semibold ${
                      changed
                        ? 'border-[#00AFA0]/40 bg-[#00AFA0]/15 text-[#007B70]'
                        : 'border-[#172638]/10 bg-[#FFFFFF] text-[#263B50]'
                    }`}
                  >
                    {area}: {changed ? 'Affected' : 'Unchanged'}
                  </span>
                );
              })}
            </div>

            {latestUpdate.diffSummary.length > 0 && (
              <div className="overflow-x-auto pt-1 bg-[#FFFFFF] rounded-lg border border-[#172638]/10 p-3">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#172638]/12 text-[#263B50]">
                      <th className="py-1.5 pr-4">Area</th>
                      <th className="py-1.5 pr-4">Metric</th>
                      <th className="py-1.5 pr-4">Before</th>
                      <th className="py-1.5">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172638]/8">
                    {latestUpdate.diffSummary.map((d, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-4 capitalize text-[#263B50]">{d.area}</td>
                        <td className="py-1.5 pr-4 font-semibold text-[#172638]">{d.field}</td>
                        <td className="py-1.5 pr-4 font-mono tabular-nums text-[#263B50]">
                          {d.previous}
                        </td>
                        <td className="py-1.5 font-mono tabular-nums font-bold text-[#239B75]">
                          {d.updated}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FFFFFF] border border-[#172638]/12 rounded-xl">
          {(
            ['all', 'accepted', 'superseded', 'rejected', 'irrelevant', 'needs_review'] as MessageFilter[]
          ).map((tab) => {
            const count =
              tab === 'all'
                ? state.messages.length
                : state.extractedMessages.filter((m) => m.classification === tab).length;
            const label = tab === 'needs_review' ? 'Needs review' : tab;
            return (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize whitespace-nowrap ${
                  filter === tab
                    ? 'bg-[#172638] text-[#FFFFFF]'
                    : 'text-[#263B50] hover:text-[#172638]'
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#263B50] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sender, ID, or wording..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#172638]/15 text-xs text-[#172638] placeholder:text-[#263B50]/60 focus:outline-none focus:border-[#00AFA0]"
          />
        </div>
      </div>

      {/* Message List with Expandable Detail */}
      {state.messages.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-2">
          <div className="text-sm font-bold text-[#172638]">No Messages Ingested Yet</div>
          <p className="text-xs text-[#263B50]">
            Upload a text file or run a pack from Relief Command to inspect extracted intelligence.
          </p>
        </div>
      ) : filteredMessages.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-8 text-center text-xs text-[#263B50]">
          No messages match your current filter or search query.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMessages.map((msg) => {
            const ext = extractedLookup.get(msg.id);
            const isOpen = expandedId === msg.id;

            return (
              <div
                key={msg.id}
                className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl overflow-hidden"
              >
                <button
                  onClick={() => setExpandedId(isOpen ? null : msg.id)}
                  className="w-full px-5 py-4 text-left hover:bg-[#F3F6F9] transition-colors flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#172638] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#263B50] shrink-0" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#172638]">{msg.id}</span>
                        <span className="text-[#263B50]/50">·</span>
                        <span className="font-bold text-[#172638]">
                          {ext?.sender || msg.parsedSenderHint || 'Unknown Sender'}
                        </span>
                        <span className="text-[#263B50]/50">·</span>
                        <span className="text-[#263B50]">
                          {ext?.messageDate || msg.parsedDateHint || 'Date unspecified'}
                        </span>
                        <span className="text-[#263B50]/50">·</span>
                        <span className="capitalize text-[#263B50]">
                          {ext?.channel || msg.parsedChannelHint || 'text'}
                        </span>
                        {ext?.detectedLanguage && (
                          <>
                            <span className="text-[#263B50]/50">·</span>
                            <span className="inline-flex items-center gap-1 text-[#007B70] font-semibold">
                              <Languages className="w-3 h-3" />
                              {ext.detectedLanguage}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-[#263B50] truncate max-w-3xl">{msg.rawText}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {ext && ext.affectedAreas.length > 0 && (
                      <span className="hidden md:inline text-[11px] text-[#263B50] capitalize">
                        {ext.affectedAreas.join(', ')}
                      </span>
                    )}
                    {ext && <StatusIndicator status={ext.classification} />}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-[#172638]/10 bg-[#F3F6F9] space-y-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70] mb-1.5">
                        Preserved Original Message
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 text-sm text-[#172638] whitespace-pre-wrap leading-relaxed">
                        {msg.rawText}
                      </div>
                    </div>

                    {ext && (
                      <>
                        <div className="text-xs text-[#263B50]">
                          <span className="font-bold text-[#172638]">Resolution Verdict: </span>
                          {ext.statusReason}
                        </div>

                        {ext.facts.length > 0 && (
                          <div className="overflow-x-auto bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-3">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-[#172638]/12 text-[#263B50]">
                                  <th className="py-1.5 pr-3">Area</th>
                                  <th className="py-1.5 pr-3">Fact Type</th>
                                  <th className="py-1.5 pr-3">Entity</th>
                                  <th className="py-1.5 pr-3">Extracted Value</th>
                                  <th className="py-1.5 pr-3">Restrictions</th>
                                  <th className="py-1.5 text-right">Fact Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#172638]/8">
                                {ext.facts.map((f) => (
                                  <tr key={f.id}>
                                    <td className="py-2 pr-3 capitalize font-bold text-[#172638]">
                                      {f.area}
                                    </td>
                                    <td className="py-2 pr-3 font-mono">{f.factType}</td>
                                    <td className="py-2 pr-3">{f.entityName || '—'}</td>
                                    <td className="py-2 pr-3 font-mono tabular-nums font-semibold">
                                      {f.value !== null
                                        ? `${f.value.toLocaleString()}${f.unit ? ` ${f.unit}` : ''}`
                                        : f.textValue || '—'}
                                    </td>
                                    <td className="py-2 pr-3 text-[#263B50]">
                                      {f.restrictions.length > 0 ? f.restrictions.join(', ') : '—'}
                                    </td>
                                    <td className="py-2 text-right font-mono uppercase text-[11px] font-bold">
                                      {f.status}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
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
