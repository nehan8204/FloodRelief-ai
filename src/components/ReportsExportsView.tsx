import { Download, FileCode, FileText } from 'lucide-react';
import type { SystemState } from '../types/relief';

interface ReportsExportsViewProps {
  state: SystemState;
}

export function ReportsExportsView({ state }: ReportsExportsViewProps) {
  const plan = state.plan;

  const downloads = [
    {
      title: 'Final Operational Plan (JSON)',
      desc: 'Structured 5-day relief plan covering all six modules, day-by-day schedule, coordinator actions, and decision explanations.',
      href: '/api/export/plan.json',
      filename: 'floodrelief_plan.json',
      disabled: !plan,
      icon: FileCode,
    },
    {
      title: 'Audited Model Call Trace (TXT)',
      desc: 'Standardized numbered model-call trace with area tags, exact I/O payloads, rejections, and provider token totals.',
      href: '/api/export/trace.txt',
      filename: 'floodrelief_trace.txt',
      disabled: state.traces.length === 0,
      icon: FileText,
    },
    {
      title: 'AI Execution Trace (JSON)',
      desc: 'Machine-readable execution ledger with usageMetadata token counts and live update diffs.',
      href: '/api/export/trace.json',
      filename: 'floodrelief_trace.json',
      disabled: state.traces.length === 0,
      icon: FileCode,
    },
    {
      title: 'Operational Field Report (TXT)',
      desc: 'Human-readable 5-day disaster relief operations report formatted for NGO coordinators and field directors.',
      href: '/api/export/report.txt',
      filename: 'floodrelief_report.txt',
      disabled: !plan,
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {downloads.map((d) => {
          const Icon = d.icon;
          return (
            <div
              key={d.filename}
              className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#172638]">
                  <Icon className="w-4 h-4 text-[#007B70]" />
                  <span>{d.title}</span>
                </div>
                <p className="mt-1.5 text-xs text-[#263B50] leading-relaxed">{d.desc}</p>
              </div>
              <div>
                {d.disabled ? (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3F6F9] border border-[#172638]/10 text-[#263B50]/65 text-xs font-medium cursor-not-allowed">
                    <Download className="w-3.5 h-3.5" />
                    <span>Unavailable (Process Pack First)</span>
                  </span>
                ) : (
                  <a
                    href={d.href}
                    download={d.filename}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#00AFA0]" />
                    <span>Download {d.filename}</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {plan ? (
        <div className="bg-[#FFFFFF] border border-[#172638]/15 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#172638]/12">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                Operational Summary
              </div>
              <h3 className="text-lg font-extrabold text-[#172638]">
                {plan.operationDays}-Day Relief Operation Plan ({plan.operationWindow})
              </h3>
            </div>
            <div className="text-xs font-mono font-bold px-3 py-1.5 rounded-lg bg-[#172638] text-[#00AFA0]">
              STATUS: {plan.overallStatus}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/10 space-y-1">
              <div className="font-bold text-[#172638]">Shelter &amp; Food</div>
              <div>
                Families: {plan.shelter.totalFamilies} ({plan.shelter.totalDisplacedPeople} ppl)
              </div>
              <div>5-Day Ration: {plan.food.totalFoodKg.toLocaleString()} kg</div>
              <div>Food Spend: Rs {plan.food.totalFoodCost.toLocaleString()}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/10 space-y-1">
              <div className="font-bold text-[#172638]">Transport &amp; Medical</div>
              <div>
                Trips: {plan.transport.totalTrips} (Rs{' '}
                {plan.transport.totalTransportCost.toLocaleString()})
              </div>
              <div>
                Cold-Chain: {plan.transport.coldChainCompliant ? 'Compliant' : 'Non-compliant'}
              </div>
              <div>
                Medicine Packs: {plan.medical.medicinePacksRequired} (Rs{' '}
                {plan.medical.totalMedicalCost.toLocaleString()})
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/10 space-y-1">
              <div className="font-bold text-[#172638]">Budget &amp; Shifts</div>
              <div>Total Funds: Rs {plan.budget.totalAvailableFunds.toLocaleString()}</div>
              <div>Planned Spend: Rs {plan.budget.totalPlannedExpenditure.toLocaleString()}</div>
              <div>
                Shifts/Day: {plan.shifts.availableVolunteerShiftsPerDay}/
                {plan.shifts.requiredVolunteerShiftsPerDay}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#172638]/15 text-[#263B50]">
                  <th className="py-2 pr-4">Area</th>
                  <th className="py-2 pr-4">Validated Rule</th>
                  <th className="py-2 pr-4">Actual</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172638]/8">
                {plan.validations.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 pr-4 capitalize font-bold text-[#172638]">{v.area}</td>
                    <td className="py-2 pr-4">{v.rule}</td>
                    <td className="py-2 pr-4 font-mono tabular-nums">{v.actualValue}</td>
                    <td className="py-2 pr-4 text-[#263B50]">{v.sourceMessageOrRule}</td>
                    <td className="py-2 text-right font-mono font-bold">{v.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-8 text-center text-xs text-[#263B50]">
          Process a message pack in Relief Command to preview the full operational report here.
        </div>
      )}
    </div>
  );
}
