import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  HeartPulse,
  Home,
  Truck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { SystemState } from '../types/relief';
import { StatusIndicator } from './StatusIndicator';

interface FiveDayPlanViewProps {
  state: SystemState;
}

export function FiveDayPlanView({ state }: FiveDayPlanViewProps) {
  const plan = state.plan;
  const [selectedDayNum, setSelectedDayNum] = useState<number>(1);

  if (!plan || plan.dailySchedule.length === 0) {
    return (
      <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-3">
        <Calendar className="w-8 h-8 text-[#172638]/40 mx-auto" />
        <div className="text-base font-bold text-[#172638]">
          Five-Day Relief Plan Not Generated Yet
        </div>
        <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">
          Process a message pack in Relief Command to compute the interactive Day 01 through Day 05
          operational schedule.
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

  const activeDay =
    plan.dailySchedule.find((d) => d.dayNumber === selectedDayNum) ?? plan.dailySchedule[0];

  const totalTripsToday = activeDay.vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0);

  return (
    <div className="space-y-6">
      {/* Header & Interactive DAY 01 - DAY 05 Tabs */}
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007B70]">
              Master Operational Schedule · {plan.operationWindow}
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#172638] mt-0.5">
              FIVE-DAY RELIEF PLAN
            </h2>
            <p className="text-xs text-[#263B50] mt-1">
              Select any operational day to inspect daily ration dispatches, camp operations, vehicle
              deliveries, medical coverage windows, volunteer shifts, and tranche cashflow.
            </p>
          </div>
          <StatusIndicator
            status={plan.overallStatus}
            labelOverride={`OVERALL: ${plan.overallStatus}`}
          />
        </div>

        {/* DAY 01 .. DAY 05 Selector Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {plan.dailySchedule.map((day) => {
            const isSelected = day.dayNumber === activeDay.dayNumber;
            const trips = day.vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0);
            return (
              <button
                key={day.dayNumber}
                onClick={() => setSelectedDayNum(day.dayNumber)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  isSelected
                    ? 'bg-[#172638] text-[#FFFFFF] border-[#172638]'
                    : 'bg-[#F3F6F9] hover:bg-[#E7EEF5] text-[#172638] border-[#172638]/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold">
                    DAY {String(day.dayNumber).padStart(2, '0')}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-[#00AFA0]/20 text-[#00AFA0]'
                        : day.readinessStatus === 'READY'
                          ? 'bg-[#239B75]/15 text-[#17684E]'
                          : day.readinessStatus === 'WARNING'
                            ? 'bg-[#FF9B45]/20 text-[#9A4A05]'
                            : 'bg-[#E65353]/15 text-[#B42828]'
                    }`}
                  >
                    {day.readinessStatus}
                  </span>
                </div>
                <div
                  className={`mt-1 text-sm font-bold ${
                    isSelected ? 'text-[#FFFFFF]' : 'text-[#172638]'
                  }`}
                >
                  {day.dateLabel}
                </div>
                <div
                  className={`mt-1 text-[11px] font-mono tabular-nums ${
                    isSelected ? 'text-[#FFFFFF]/75' : 'text-[#263B50]'
                  }`}
                >
                  {day.foodDispatch.dailyKg} kg · {trips} trip(s)
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Day Operations Detail */}
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div>
            <div className="text-xs font-mono font-bold text-[#007B70]">
              DAY {String(activeDay.dayNumber).padStart(2, '0')} · {activeDay.dateLabel}
            </div>
            <h3 className="text-lg font-extrabold text-[#172638]">
              Daily Operations &amp; Dispatch Brief
            </h3>
          </div>
          <StatusIndicator status={activeDay.readinessStatus} />
        </div>

        {/* Day Warnings / Restrictions */}
        {activeDay.warnings.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/40 text-xs text-[#9A4A05] space-y-1.5">
            <div className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Active Restrictions &amp; Operational Notices for {activeDay.dateLabel}</span>
            </div>
            {activeDay.warnings.map((w, idx) => (
              <div key={idx} className="pl-6">
                · {w}
              </div>
            ))}
          </div>
        )}

        {/* Daily KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#239B75]/30 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#17684E]">
              <Utensils className="w-3.5 h-3.5" />
              <span>Food Dispatch</span>
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
              {activeDay.foodDispatch.dailyKg.toLocaleString()} kg
            </div>
            <div className="text-[11px] text-[#263B50] tabular-nums">
              Cumulative: {activeDay.foodDispatch.cumulativeKg.toLocaleString()} kg · Rs{' '}
              {activeDay.foodDispatch.dailyCost.toLocaleString()}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#FF9B45]/35 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#C86414]">
              <Home className="w-3.5 h-3.5" />
              <span>Camp Operations</span>
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
              {activeDay.shelterOperations.housedPeople.toLocaleString()} housed
            </div>
            <div className="text-[11px] text-[#263B50] tabular-nums">
              {activeDay.shelterOperations.womenAndChildrenCount} women &amp; children separate
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#00AFA0]/35 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#007B70]">
              <Truck className="w-3.5 h-3.5" />
              <span>Vehicle Deliveries</span>
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
              {totalTripsToday} trip(s)
            </div>
            <div className="text-[11px] text-[#263B50]">
              {activeDay.vehicleDeliveries.length > 0
                ? activeDay.vehicleDeliveries.map((v) => v.vehicleName).join(', ')
                : 'No new dispatch launches today'}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/20 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#172638]">
              <Wallet className="w-3.5 h-3.5 text-[#C86414]" />
              <span>Daily Expense &amp; Cashflow</span>
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#172638]">
              Rs {activeDay.dailyExpenseRs.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#263B50] tabular-nums">
              Cum: Rs {activeDay.cumulativeExpenseRs.toLocaleString()} / Released: Rs{' '}
              {activeDay.releasedFundsAvailableRs.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Two-Column Breakdown: Food & Shelter + Medical & Budget */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Daily Food Distribution per Camp */}
          <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-[#172638] flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[#239B75]" />
                <span>Daily Ration Split by Camp</span>
              </div>
              <span className="font-mono text-xs font-semibold text-[#17684E] tabular-nums">
                {activeDay.foodDispatch.dailyKg} kg total
              </span>
            </div>
            <p className="text-xs text-[#263B50]">{activeDay.foodDispatch.note}</p>
            <div className="space-y-2">
              {activeDay.foodDispatch.campShares.map((cs) => (
                <div
                  key={cs.campName}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#172638]/10 text-xs"
                >
                  <span className="font-semibold text-[#172638]">{cs.campName}</span>
                  <span className="font-mono tabular-nums font-bold text-[#17684E]">
                    {cs.kg} kg/day
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Medical & Budget Cashflow */}
          <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#172638] flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-[#007B70]" />
                <span>Medical &amp; Cold-Chain Coverage</span>
              </div>
              <div className="text-xs text-[#172638]">{activeDay.medicalCoverage.note}</div>
              <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[#263B50]">
                <span>Covered: {activeDay.medicalCoverage.coveredWindow}</span>
                {activeDay.medicalCoverage.uncoveredWindow && (
                  <span className="text-[#C86414] font-bold">
                    Uncovered: {activeDay.medicalCoverage.uncoveredWindow}
                  </span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-[#172638]/10 space-y-1.5">
              <div className="text-xs font-bold text-[#172638] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#C86414]" />
                <span>Cashflow &amp; Shelter Setup Status</span>
              </div>
              <p className="text-xs text-[#263B50]">{activeDay.cashflowNote}</p>
              <p className="text-xs text-[#172638]">{activeDay.shelterOperations.note}</p>
            </div>
          </div>
        </div>

        {/* Scheduled Vehicle Deliveries for Selected Day */}
        <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-3">
          <div className="text-xs font-bold text-[#172638] flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#007B70]" />
            <span>Scheduled Vehicle Deliveries ({activeDay.dateLabel})</span>
          </div>
          {activeDay.vehicleDeliveries.length === 0 ? (
            <div className="text-xs text-[#263B50]">
              Ration stocks delivered on earlier bulk trips sustain today&apos;s camp distribution; no
              additional fleet launches scheduled today.
            </div>
          ) : (
            <div className="overflow-x-auto bg-[#FFFFFF] rounded-lg border border-[#172638]/10">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#172638]/12 text-[#263B50] bg-[#F3F6F9]">
                    <th className="py-2.5 px-3">Vehicle</th>
                    <th className="py-2.5 px-3 text-right">Trips</th>
                    <th className="py-2.5 px-3 text-right">Cargo Today</th>
                    <th className="py-2.5 px-3">Cargo &amp; Route Assignment</th>
                    <th className="py-2.5 px-3 text-right">Est. Trip Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#172638]/8">
                  {activeDay.vehicleDeliveries.map((vd, i) => (
                    <tr key={i}>
                      <td className="py-2.5 px-3 font-bold text-[#172638]">{vd.vehicleName}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {vd.tripsToday}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                        {vd.cargoKgToday.toLocaleString()} kg
                      </td>
                      <td className="py-2.5 px-3 text-[#263B50]">
                        <div className="font-medium text-[#172638]">{vd.cargoSummary}</div>
                        <div>{vd.routeNote}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#007B70]">
                        Rs {vd.estimatedCostToday.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Volunteer Shifts for Selected Day */}
        <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#172638] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#263B50]" />
              <span>Camp Shift Schedule ({activeDay.dateLabel})</span>
            </div>
            <div className="text-xs font-mono text-[#263B50] tabular-nums">
              {activeDay.volunteerShifts.morningShiftSummary} ·{' '}
              {activeDay.volunteerShifts.eveningShiftSummary}
            </div>
          </div>

          <div className="overflow-x-auto bg-[#FFFFFF] rounded-lg border border-[#172638]/10">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#172638]/12 text-[#263B50] bg-[#F3F6F9]">
                  <th className="py-2.5 px-3">Shift</th>
                  <th className="py-2.5 px-3">Window</th>
                  <th className="py-2.5 px-3">Camp</th>
                  <th className="py-2.5 px-3 text-right">Assigned / Required</th>
                  <th className="py-2.5 px-3">Medical Presence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172638]/8">
                {activeDay.volunteerShifts.entries.map((entry, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-semibold text-[#172638]">{entry.shiftName}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{entry.timeWindow}</td>
                    <td className="py-2.5 px-3 font-medium">{entry.campName}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                        entry.assignedVolunteers < entry.requiredVolunteers
                          ? 'text-[#C86414]'
                          : 'text-[#239B75]'
                      }`}
                    >
                      {entry.assignedVolunteers} / {entry.requiredVolunteers}
                    </td>
                    <td className="py-2.5 px-3 text-[#263B50]">
                      <div>{entry.doctorPresentWindow}</div>
                      {entry.doctorCoverageGapNote && (
                        <div className="text-[#C86414] font-medium">
                          {entry.doctorCoverageGapNote}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Daily Coordinator Tasks */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-[#172638]">
            Actionable Checklist for Day {String(activeDay.dayNumber).padStart(2, '0')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeDay.tasks.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#172638]">{t.action}</div>
                  <div className="text-[11px] text-[#263B50]">{t.detail}</div>
                </div>
                <StatusIndicator status={t.status} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
