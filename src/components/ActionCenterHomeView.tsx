import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FileText,
  HeartPulse,
  Home,
  Loader2,
  Play,
  Send,
  Truck,
  Upload,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { PlanningArea, SystemState } from '../types/relief';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';
import { AiActivityPanel } from './AiActivityPanel';
import { StatusIndicator } from './StatusIndicator';

interface ActionCenterHomeViewProps {
  state: SystemState;
  dataFiles: string[];
  isProcessing: boolean;
  apiKeyConfigured: boolean | null;
  onRunDataFile: (filename: string) => Promise<void>;
  onProcessRawText: (rawText: string, filename: string) => Promise<void>;
  onSubmitLiveMessage: (messageText: string) => Promise<void>;
  onNavigate: (tab: string) => void;
}

const AREA_BADGE_STYLE: Record<PlanningArea, string> = {
  shelter: 'bg-[#FF9B45]/15 text-[#9A4A05] border-[#FF9B45]/40',
  food: 'bg-[#239B75]/12 text-[#17684E] border-[#239B75]/35',
  transport: 'bg-[#00AFA0]/12 text-[#007B70] border-[#00AFA0]/35',
  medical: 'bg-[#263B50]/10 text-[#172638] border-[#263B50]/25',
  budget: 'bg-[#FF9B45]/12 text-[#9A4A05] border-[#FF9B45]/35',
  shifts: 'bg-[#263B50]/12 text-[#263B50] border-[#263B50]/30',
};

const ALL_AREAS: PlanningArea[] = [
  'shelter',
  'food',
  'transport',
  'medical',
  'budget',
  'shifts',
];

export function ActionCenterHomeView({
  state,
  dataFiles,
  isProcessing,
  apiKeyConfigured,
  onRunDataFile,
  onProcessRawText,
  onSubmitLiveMessage,
  onNavigate,
}: ActionCenterHomeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | 'attention' | PlanningArea>('all');
  const [expandedActionId, setExpandedActionId] = useState<string | null>(null);

  const plan = state.plan;
  const latestUpdate =
    state.updates.length > 0 ? state.updates[state.updates.length - 1] : null;

  const animPeople = useAnimatedNumber(plan?.summary.totalPeople ?? 0);
  const animFoodKg = useAnimatedNumber(plan?.summary.totalFoodKg ?? 0);
  const animTrips = useAnimatedNumber(plan?.transport.totalTrips ?? 0);
  const animMedPacks = useAnimatedNumber(plan?.medical.medicinePacksRequired ?? 0);
  const animSpend = useAnimatedNumber(plan?.summary.totalPlannedSpend ?? 0);
  const animShifts = useAnimatedNumber(plan?.shifts.availableVolunteerShiftsPerDay ?? 0);

  const handleFileSelected = async (file: File) => {
    const text = await file.text();
    if (!text.trim()) return;
    await onProcessRawText(text, file.name);
  };

  const handleLiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveMessage.trim() || isProcessing || !plan) return;
    const msg = liveMessage.trim();
    setLiveMessage('');
    await onSubmitLiveMessage(msg);
  };

  const filteredActions = (plan?.coordinatorActions ?? []).filter((act) => {
    if (actionFilter === 'all') return true;
    if (actionFilter === 'attention') {
      return act.status === 'Warning' || act.status === 'Blocked' || act.status === 'Needs review';
    }
    return act.area === actionFilter;
  });

  const attentionCount = (plan?.coordinatorActions ?? []).filter(
    (a) => a.status === 'Warning' || a.status === 'Blocked' || a.status === 'Needs review'
  ).length;

  const shelterUtilPct =
    plan && plan.shelter.totalCampCapacity > 0
      ? Math.min(
          100,
          Math.round(
            (plan.shelter.camps.reduce((s, c) => s + c.allocatedPeople, 0) /
              plan.shelter.totalCampCapacity) *
              100
          )
        )
      : 0;
  const foodBudgetPct =
    plan && plan.food.foodBudgetPool > 0
      ? Math.min(100, Math.round((plan.food.totalFoodCost / plan.food.foodBudgetPool) * 100))
      : 0;
  const medBudgetPct =
    plan && plan.medical.medicalBudgetPool > 0
      ? Math.min(
          100,
          Math.round((plan.medical.totalMedicalCost / plan.medical.medicalBudgetPool) * 100)
        )
      : 0;
  const budgetPct =
    plan && plan.budget.totalAvailableFunds > 0
      ? Math.min(
          100,
          Math.round(
            (plan.budget.totalPlannedExpenditure / plan.budget.totalAvailableFunds) * 100
          )
        )
      : 0;
  const shiftsPct =
    plan && plan.shifts.requiredVolunteerShiftsPerDay > 0
      ? Math.min(
          100,
          Math.round(
            (plan.shifts.availableVolunteerShiftsPerDay /
              plan.shifts.requiredVolunteerShiftsPerDay) *
              100
          )
        )
      : 0;
  const transportUtilPct =
    plan && plan.transport.vehicleAllocations.length > 0
      ? Math.min(
          100,
          Math.round(
            plan.transport.vehicleAllocations.reduce(
              (s, v) => s + v.capacityUtilizationPct,
              0
            ) / plan.transport.vehicleAllocations.length
          )
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* API Key Warning Banner */}
      {apiKeyConfigured === false && (
        <div className="p-4 rounded-xl bg-[#E65353]/10 border border-[#E65353]/35 flex items-start gap-3 text-xs text-[#B42828]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Gemini API Key Required:</span> Set{' '}
            <code className="font-mono">GEMINI_API_KEY</code> in Secrets so Relief Command can
            extract English and Roman Urdu messages and compute the 5-day plan.
          </div>
        </div>
      )}

      {/* Command Hero + Ingestion Strip */}
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007B70]">
              FloodRelief AI · Emergency Operations Center
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172638]">
              Intelligent Humanitarian Relief Coordination
            </h1>
            <p className="text-xs sm:text-sm text-[#263B50] leading-relaxed">
              Ingest district field messages in English or Roman Urdu to resolve conflicts, verify
              isolated donor budgets, enforce vehicle and cold-chain constraints, and build a
              day-by-day five-day operational schedule.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {dataFiles.includes('sample_pack.txt') && (
              <button
                onClick={() => void onRunDataFile('sample_pack.txt')}
                disabled={isProcessing}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {isProcessing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AFA0]" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#00AFA0]" />
                )}
                <span>{isProcessing ? 'Processing...' : 'Run Sample Pack'}</span>
              </button>
            )}
            {dataFiles.includes('synthetic_pack_2.txt') && (
              <button
                onClick={() => void onRunDataFile('synthetic_pack_2.txt')}
                disabled={isProcessing}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F3F6F9] hover:bg-[#E7EEF5] text-[#172638] border border-[#172638]/15 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#007B70]" />
                <span>Run Synthetic Pack</span>
              </button>
            )}
          </div>
        </div>

        {/* File Dropzone + Live Update Composer */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileSelected(file);
            }}
            onClick={() => !isProcessing && fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-4 cursor-pointer transition-colors flex items-center justify-between gap-4 ${
              isDragging
                ? 'border-[#00AFA0] bg-[#00AFA0]/10'
                : 'border-[#172638]/20 bg-[#F3F6F9] hover:border-[#00AFA0]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileSelected(f);
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#172638] text-[#00AFA0] flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#172638] truncate">
                  {state.sourceFilename
                    ? `Active File: ${state.sourceFilename} (${state.messages.length} messages)`
                    : 'Drop or select any .txt message pack'}
                </div>
                <div className="text-[11px] text-[#263B50]/80 truncate">
                  Reads exact unmodified text · Bilingual English &amp; Roman Urdu extraction
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#007B70] shrink-0 underline">
              Browse .txt
            </span>
          </div>

          <form
            onSubmit={(e) => void handleLiveSubmit(e)}
            className="rounded-xl border border-[#172638]/15 bg-[#F3F6F9] p-3 flex flex-col justify-center gap-2"
          >
            <div className="flex items-center justify-between text-[11px] text-[#263B50]">
              <span className="font-bold text-[#172638]">Incoming Live Field Update</span>
              <span className="font-mono">Max 5 calls · Preserves plan on violation</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={liveMessage}
                onChange={(e) => setLiveMessage(e.target.value)}
                disabled={isProcessing || !plan}
                placeholder={
                  plan
                    ? 'Paste new WhatsApp, email, or notice (English or Roman Urdu)...'
                    : 'Run a message pack first to enable live updates'
                }
                className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#172638]/15 text-xs text-[#172638] placeholder:text-[#263B50]/55 focus:outline-none focus:border-[#00AFA0] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isProcessing || !plan || !liveMessage.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00AFA0] hover:bg-[#00C4B3] text-[#172638] text-xs font-extrabold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Update</span>
              </button>
            </div>
          </form>
        </div>

        {/* Live Update Diff Callout */}
        {latestUpdate && (
          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-[#172638] tabular-nums">
                <span className="font-bold">Live Update #{latestUpdate.updateIndex}</span> (
                {latestUpdate.messageId}) · {latestUpdate.modelCallsUsed} call(s) ·{' '}
                {latestUpdate.durationMs} ms ·{' '}
                {latestUpdate.updateTokens.totalTokens !== null
                  ? `${latestUpdate.updateTokens.totalTokens.toLocaleString()} tokens`
                  : 'Tokens N/A'}{' '}
                ·{' '}
                {latestUpdate.planPreserved
                  ? 'Previous Valid Plan Preserved'
                  : 'Plan Recomputed'}
              </div>
              <StatusIndicator status={latestUpdate.status} />
            </div>

            <div className="text-xs text-[#263B50]">{latestUpdate.statusReason}</div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {ALL_AREAS.map((area) => {
                const affected = latestUpdate.affectedAreas.includes(area);
                return (
                  <span
                    key={area}
                    className={`px-2 py-0.5 rounded border capitalize font-medium ${
                      affected
                        ? AREA_BADGE_STYLE[area]
                        : 'bg-[#FFFFFF] text-[#263B50]/70 border-[#172638]/10'
                    }`}
                  >
                    {area}: {affected ? 'Updated' : 'Unchanged'}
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
                      <th className="py-1.5 pr-4">Changed Metric</th>
                      <th className="py-1.5 pr-4">Before</th>
                      <th className="py-1.5">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172638]/8">
                    {latestUpdate.diffSummary.map((d, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-4 capitalize font-semibold">{d.area}</td>
                        <td className="py-1.5 pr-4">{d.field}</td>
                        <td className="py-1.5 pr-4 font-mono tabular-nums text-[#263B50]/80">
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

      {/* AI Processing & Model Trace Panel */}
      <AiActivityPanel
        state={state}
        isProcessing={isProcessing}
        onInspectTrace={() => onNavigate('/trace')}
      />

      {/* Loading Skeleton when Processing Initial Plan */}
      {isProcessing && !plan ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#007B70]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Extracting messages and generating 5-day relief modules...</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-xl bg-[#F3F6F9] border border-[#172638]/8 p-4 space-y-2.5"
              >
                <div className="h-3 w-24 bg-[#E2E9F0] rounded" />
                <div className="h-6 w-32 bg-[#E2E9F0] rounded" />
                <div className="h-2 w-full bg-[#E2E9F0] rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ) : !plan ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-3">
          <div className="text-base font-bold text-[#172638]">
            Coordinator Action Center Standby
          </div>
          <p className="text-xs text-[#263B50] max-w-lg mx-auto leading-relaxed">
            Select <span className="font-semibold text-[#172638]">Run Sample Pack</span>,{' '}
            <span className="font-semibold text-[#172638]">Run Synthetic Pack</span>, or upload any
            unstructured <code className="font-mono">.txt</code> message pack above to compute your
            5-day schedule, six module dashboards, operational checklist, and decision audit.
          </p>
        </div>
      ) : (
        <>
          {/* Clickable 6-Module Summary Cards with Animated Counters & Progress Bars */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#263B50]">
                Six Operational Modules — Click to Inspect
              </h2>
              <span className="text-[11px] font-mono text-[#263B50]/80 tabular-nums">
                {plan.operationDays}-Day Window: {plan.operationWindow}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* 01 Shelter */}
              <button
                type="button"
                onClick={() => onNavigate('/shelter')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#FF9B45]/15 text-[#C86414] flex items-center justify-center">
                      <Home className="w-3.5 h-3.5" />
                    </div>
                    <span>01. Shelter Operations</span>
                  </div>
                  <StatusIndicator status={plan.shelter.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    {animPeople.toLocaleString()} ppl
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50] tabular-nums">
                    {plan.summary.totalFamilies} families · {plan.summary.activeCamps} camps
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      plan.shelter.unhousedPeople > 0 ? 'bg-[#FF9B45]' : 'bg-[#239B75]'
                    }`}
                    style={{ width: `${shelterUtilPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>{shelterUtilPct}% camp capacity used</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>

              {/* 02 Food */}
              <button
                type="button"
                onClick={() => onNavigate('/food')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#239B75]/15 text-[#17684E] flex items-center justify-center">
                      <Utensils className="w-3.5 h-3.5" />
                    </div>
                    <span>02. Food Distribution</span>
                  </div>
                  <StatusIndicator status={plan.food.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    {animFoodKg.toLocaleString()} kg
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50] tabular-nums">
                    Rs {plan.food.rationPricePerKg}/kg · {plan.food.dailyFoodKg} kg/day
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      plan.food.remainingFoodBudget < 0 ? 'bg-[#E65353]' : 'bg-[#239B75]'
                    }`}
                    style={{ width: `${foodBudgetPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>{foodBudgetPct}% food pool allocated</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>

              {/* 03 Transport */}
              <button
                type="button"
                onClick={() => onNavigate('/transport')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#00AFA0]/15 text-[#007B70] flex items-center justify-center">
                      <Truck className="w-3.5 h-3.5" />
                    </div>
                    <span>03. Transport &amp; Motion</span>
                  </div>
                  <StatusIndicator status={plan.transport.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    {animTrips} trips
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50] tabular-nums">
                    {plan.transport.coldChainCompliant ? 'Cold-chain ready' : 'Cold-chain issue'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#00AFA0] transition-all duration-500"
                    style={{ width: `${transportUtilPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>{transportUtilPct}% avg payload utilization</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Simulate <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>

              {/* 04 Medical */}
              <button
                type="button"
                onClick={() => onNavigate('/medical')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#263B50]/12 text-[#172638] flex items-center justify-center">
                      <HeartPulse className="w-3.5 h-3.5" />
                    </div>
                    <span>04. Medical Operations</span>
                  </div>
                  <StatusIndicator status={plan.medical.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    {animMedPacks.toLocaleString()} packs
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50] truncate">
                    {plan.medical.uncoveredOperatingHours
                      ? `Gap ${plan.medical.uncoveredOperatingHours}`
                      : plan.medical.doctorAvailabilityWindow}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      plan.medical.remainingMedicalBudget < 0 ? 'bg-[#E65353]' : 'bg-[#00AFA0]'
                    }`}
                    style={{ width: `${medBudgetPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>{medBudgetPct}% medical pool used</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>

              {/* 05 Budget */}
              <button
                type="button"
                onClick={() => onNavigate('/budget')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#FF9B45]/15 text-[#C86414] flex items-center justify-center">
                      <Wallet className="w-3.5 h-3.5" />
                    </div>
                    <span>05. Budget Control</span>
                  </div>
                  <StatusIndicator status={plan.budget.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    Rs {animSpend.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50] tabular-nums">
                    / Rs {plan.summary.totalBudgetAvailable.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      plan.budget.totalRemainingBalance < 0 ? 'bg-[#E65353]' : 'bg-[#239B75]'
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>{plan.budget.pools.length} isolated donor pools</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>

              {/* 06 Volunteer Shifts */}
              <button
                type="button"
                onClick={() => onNavigate('/volunteers')}
                className="group bg-[#FFFFFF] hover:border-[#00AFA0] border border-[#172638]/12 rounded-xl p-4 text-left transition-all hover:shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                    <div className="w-7 h-7 rounded-lg bg-[#172638]/10 text-[#172638] flex items-center justify-center">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                    <span>06. Volunteer Shifts</span>
                  </div>
                  <StatusIndicator status={plan.shifts.status} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
                    {animShifts}/{plan.shifts.requiredVolunteerShiftsPerDay} slots
                  </span>
                  <span className="text-[11px] font-mono text-[#263B50]">
                    {plan.shifts.staffingSurplusOrDeficit < 0
                      ? `${Math.abs(plan.shifts.staffingSurplusOrDeficit)} short/day`
                      : 'Covered'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#F3F6F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      plan.shifts.staffingSurplusOrDeficit < 0 ? 'bg-[#FF9B45]' : 'bg-[#239B75]'
                    }`}
                    style={{ width: `${shiftsPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#263B50]/80">
                  <span>Max {plan.shifts.maxHoursPerVolunteerPerDay}h/volunteer/day</span>
                  <span className="font-bold text-[#007B70] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            </div>
          </section>

          {/* Quick Jump Strip to Key Views */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={() => onNavigate('/five-day-plan')}
              className="p-4 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#00AFA0] uppercase tracking-wider">
                  Day-by-Day Schedule
                </div>
                <div className="text-sm font-bold mt-0.5">
                  Open {plan.operationDays}-Day Relief Plan ({plan.operationWindow})
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#00AFA0] shrink-0" />
            </button>

            <button
              onClick={() => onNavigate('/resources')}
              className="p-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/15 text-[#172638] text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#007B70] uppercase tracking-wider">
                  Capacity &amp; Shortages
                </div>
                <div className="text-sm font-bold mt-0.5">
                  Smart Resource Overview &amp; Topology
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#172638] shrink-0" />
            </button>

            <button
              onClick={() => onNavigate('/decisions')}
              className="p-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/15 text-[#172638] text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#C86414] uppercase tracking-wider">
                  Explainable Decisions
                </div>
                <div className="text-sm font-bold mt-0.5">
                  Why Did the AI Decide This? ({plan.decisionExplanations.length} rules)
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#172638] shrink-0" />
            </button>
          </div>

          {/* Smart Coordinator Action Center */}
          <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#172638]/10">
              <div>
                <h2 className="text-base font-extrabold text-[#172638]">
                  Coordinator Action Center
                </h2>
                <p className="text-xs text-[#263B50] mt-0.5">
                  Concrete actions computed from field messages and operational constraints. Expand
                  any row to inspect exact restrictions and source rationale.
                </p>
              </div>
              <div className="text-xs font-mono font-semibold text-[#263B50] tabular-nums">
                {plan.coordinatorActions.length} actions · {attentionCount} requiring attention
              </div>
            </div>

            {/* Filter Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setActionFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  actionFilter === 'all'
                    ? 'bg-[#172638] text-[#FFFFFF]'
                    : 'bg-[#F3F6F9] text-[#263B50] hover:text-[#172638] border border-[#172638]/12'
                }`}
              >
                All ({plan.coordinatorActions.length})
              </button>
              <button
                onClick={() => setActionFilter('attention')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  actionFilter === 'attention'
                    ? 'bg-[#172638] text-[#FFFFFF]'
                    : 'bg-[#FF9B45]/15 text-[#9A4A05] border border-[#FF9B45]/35'
                }`}
              >
                Warnings &amp; Blocked ({attentionCount})
              </button>
              {ALL_AREAS.map((area) => (
                <button
                  key={area}
                  onClick={() => setActionFilter(area)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    actionFilter === area
                      ? 'bg-[#172638] text-[#FFFFFF]'
                      : 'bg-[#F3F6F9] text-[#263B50] hover:text-[#172638] border border-[#172638]/12'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>

            {/* Action Rows */}
            <div className="divide-y divide-[#172638]/10 border border-[#172638]/12 rounded-xl overflow-hidden bg-[#FFFFFF]">
              {filteredActions.map((act) => {
                const isOpen = expandedActionId === act.id;
                return (
                  <div key={act.id} className="transition-colors">
                    <button
                      onClick={() => setExpandedActionId(isOpen ? null : act.id)}
                      className="w-full px-4 py-3.5 text-left hover:bg-[#F3F6F9] flex flex-wrap items-center justify-between gap-3"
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
                                AREA_BADGE_STYLE[act.area]
                              }`}
                            >
                              {act.area}
                            </span>
                            <span className="text-xs font-bold text-[#172638]">{act.task}</span>
                          </div>
                          <div className="text-xs text-[#263B50] flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-mono font-medium text-[#172638] tabular-nums">
                              {act.quantity}
                            </span>
                            <span>·</span>
                            <span>{act.destination}</span>
                            <span>·</span>
                            <span>Due: {act.deadline}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline font-mono text-[11px] text-[#263B50]">
                          {act.sourceMessageId}
                        </span>
                        <StatusIndicator status={act.status} />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-11 pb-4 pt-2 bg-[#F3F6F9] border-t border-[#172638]/10 text-xs space-y-1.5">
                        <div>
                          <span className="font-bold text-[#172638]">Active Restriction: </span>
                          <span className="text-[#172638]">{act.restriction}</span>
                        </div>
                        <div>
                          <span className="font-bold text-[#172638]">Operational Rationale: </span>
                          <span className="text-[#263B50]">{act.rationale}</span>
                        </div>
                        <div className="font-mono text-[11px] text-[#263B50]">
                          Source Reference: {act.sourceMessageId}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
