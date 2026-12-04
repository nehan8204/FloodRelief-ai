import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  HeartPulse,
  Home,
  Snowflake,
  Truck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { SystemState } from '../types/relief';
import { ReliefInMotion } from './ReliefInMotion';
import { StatusIndicator } from './StatusIndicator';
import { TransportAnalytics } from './TransportAnalytics';

interface ModulePageProps {
  state: SystemState;
}

function EmptyModuleState({ title, description }: { title: string; description: string }) {
  return (
    <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-3">
      <div className="text-base font-bold text-[#172638]">{title}</div>
      <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">{description}</p>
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

function KpiTile({
  label,
  value,
  sub,
  bgClass = 'bg-[#F3F6F9]',
  borderClass = 'border-[#172638]/12',
  valueClass = 'text-[#172638]',
}: {
  label: string;
  value: string;
  sub?: string;
  bgClass?: string;
  borderClass?: string;
  valueClass?: string;
}) {
  return (
    <div className={`${bgClass} border ${borderClass} rounded-xl p-4`}>
      <div className="text-[11px] font-semibold text-[#263B50]">{label}</div>
      <div className={`mt-1 text-xl font-extrabold font-mono tabular-nums ${valueClass}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] text-[#263B50]/85 tabular-nums">{sub}</div>}
    </div>
  );
}

/* ============================================================================
 * 1. SHELTER OPERATIONS
 * ============================================================================ */
export function ShelterModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  if (!plan) {
    return (
      <EmptyModuleState
        title="Shelter Operations Awaiting Data"
        description="Process a message pack in Relief Command to calculate camp capacities, occupancy, women-and-children sections, and bedding costs."
      />
    );
  }

  const s = plan.shelter;
  const totalAllocated = s.camps.reduce((sum, c) => sum + c.allocatedPeople, 0);
  const remainingCapacity = Math.max(0, s.totalCampCapacity - totalAllocated);

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF9B45]/15 border border-[#FF9B45]/35 flex items-center justify-center shrink-0">
              <Home className="w-5 h-5 text-[#C86414]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C86414]">
                Module 01 · Shelter Operations
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                Camp Allocations &amp; Vulnerable Sections
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">{s.familyCountResolutionNote}</p>
            </div>
          </div>
          <StatusIndicator status={s.status} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiTile
            label="Total Camp Capacity"
            value={s.totalCampCapacity.toLocaleString()}
            sub={`${s.activeCampsCount} active camps`}
            borderClass="border-[#FF9B45]/40"
            valueClass="text-[#C86414]"
          />
          <KpiTile
            label="Current Occupancy"
            value={totalAllocated.toLocaleString()}
            sub={`${s.totalFamilies} families (${s.householdSize}/family)`}
          />
          <KpiTile
            label="Remaining Capacity"
            value={remainingCapacity.toLocaleString()}
            sub={
              s.unhousedPeople > 0 ? `${s.unhousedPeople} unhoused shortfall` : 'Buffer available'
            }
            valueClass={s.unhousedPeople > 0 ? 'text-[#B42828]' : 'text-[#239B75]'}
          />
          <KpiTile
            label="Women & Children"
            value={s.totalWomenAndChildren.toLocaleString()}
            sub={`${s.womenAndChildrenRatioPct}% separate zones`}
            valueClass="text-[#239B75]"
          />
          <KpiTile
            label="Total Bedding Costs"
            value={`Rs ${s.beddingTotalCost.toLocaleString()}`}
            sub={`Rs ${s.beddingKitUnitCost.toLocaleString()} / family`}
          />
        </div>

        {s.warnings.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/40 text-xs text-[#9A4A05] space-y-1">
            {s.warnings.map((w, i) => (
              <div key={i} className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 overflow-x-auto">
          <div className="text-xs font-bold text-[#172638] mb-3">
            Camp-Wise Allocation &amp; Separate Section Breakdown
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#172638]/15 text-[#263B50]">
                <th className="py-2 pr-4">Camp Name</th>
                <th className="py-2 pr-4 text-right">Capacity</th>
                <th className="py-2 pr-4 text-right">Occupancy</th>
                <th className="py-2 pr-4 text-right">Remaining</th>
                <th className="py-2 pr-4 text-right">Utilization</th>
                <th className="py-2 pr-4 text-right">Women &amp; Children</th>
                <th className="py-2 pr-4 text-right">General</th>
                <th className="py-2">Access &amp; Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172638]/8">
              {s.camps.map((c) => {
                const rem = Math.max(0, c.capacity - c.allocatedPeople);
                return (
                  <tr key={c.campName}>
                    <td className="py-2.5 pr-4 font-bold text-[#172638]">{c.campName}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{c.capacity}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold">
                      {c.allocatedPeople}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#239B75] font-semibold">
                      {rem}
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <div className="w-16 h-2 bg-[#F3F6F9] rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              c.utilizationPct > 95 ? 'bg-[#FF9B45]' : 'bg-[#00AFA0]'
                            }`}
                            style={{ width: `${Math.min(100, c.utilizationPct)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums w-11 text-right">
                          {c.utilizationPct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-[#239B75]">
                      {c.womenAndChildrenCount} (Separate)
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {c.generalPopulationCount}
                    </td>
                    <td className="py-2.5 text-[#263B50]">
                      {c.accessRestriction || 'All vehicles'} · {c.sourceMessageId}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 2. FOOD DISTRIBUTION
 * ============================================================================ */
export function FoodModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  if (!plan) {
    return (
      <EmptyModuleState
        title="Food Distribution Awaiting Data"
        description="Process a message pack in Relief Command to compute 5-day ration quantities, daily dispatch schedule, supplier pricing history, and food-only pool balances."
      />
    );
  }

  const f = plan.food;
  const priceHistory = state.originalFacts.filter(
    (fact) => fact.factType === 'ration_price_per_kg'
  );

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#239B75]/15 border border-[#239B75]/35 flex items-center justify-center shrink-0">
              <Utensils className="w-5 h-5 text-[#239B75]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#17684E]">
                Module 02 · Food Distribution
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                5-Day Ration Schedule &amp; Supplier Pricing
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">
                Active supplier rate from {f.priceSourceMessageId} ·{' '}
                {f.deliveryFree
                  ? 'Free supplier delivery'
                  : `Delivery Rs ${f.deliveryFee.toLocaleString()}`}
              </p>
            </div>
          </div>
          <StatusIndicator status={f.status} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <KpiTile label="Total Families" value={f.families.toLocaleString()} />
          <KpiTile
            label="Daily Ration"
            value={`${f.dailyFoodKg.toLocaleString()} kg`}
            sub={`${f.rationKgPerFamilyPerDay} kg / family / day`}
            borderClass="border-[#239B75]/35"
            valueClass="text-[#17684E]"
          />
          <KpiTile
            label="5-Day Food Quantity"
            value={`${f.totalFoodKg.toLocaleString()} kg`}
            sub={`${f.operationDays} operational days`}
          />
          <KpiTile
            label="Latest Supplier Price"
            value={`Rs ${f.rationPricePerKg.toLocaleString()}/kg`}
            sub={`Source: ${f.priceSourceMessageId}`}
          />
          <KpiTile
            label="Food Expenditure"
            value={`Rs ${f.totalFoodCost.toLocaleString()}`}
            sub="Food-only pool"
            valueClass={f.remainingFoodBudget < 0 ? 'text-[#B42828]' : 'text-[#172638]'}
          />
          <KpiTile
            label="Remaining Food Pool"
            value={`Rs ${f.remainingFoodBudget.toLocaleString()}`}
            sub={`of Rs ${f.foodBudgetPool.toLocaleString()} total`}
            valueClass={f.remainingFoodBudget < 0 ? 'text-[#B42828]' : 'text-[#239B75]'}
          />
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-2 text-xs">
          <div className="font-bold text-[#17684E]">Donor Release Tranche Schedule</div>
          <p className="text-[#172638]">{f.trancheStatusNote}</p>
          {f.tranches.length > 0 && (
            <div className="flex flex-wrap gap-4 pt-1 font-mono tabular-nums text-[#172638]">
              {f.tranches.map((t, i) => (
                <span key={i}>
                  Tranche {i + 1}: Rs {t.amount.toLocaleString()} ({t.releaseDate} ·{' '}
                  {t.sourceMessageId})
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 overflow-x-auto">
          <div className="text-xs font-bold text-[#172638] mb-3">
            Day-by-Day Food Distribution &amp; Tranche Cashflow Schedule
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#172638]/15 text-[#263B50]">
                <th className="py-2 pr-4">Day</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4 text-right">Daily Ration</th>
                <th className="py-2 pr-4 text-right">Cumulative</th>
                <th className="py-2 pr-4 text-right">Daily Cost</th>
                <th className="py-2 pr-4 text-right">Cum. Cost</th>
                <th className="py-2">Cashflow Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172638]/8">
              {f.dailyFoodSchedule.map((row) => (
                <tr key={row.dayNumber}>
                  <td className="py-2.5 pr-4 font-mono font-bold text-[#172638]">
                    Day {String(row.dayNumber).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold">{row.dateLabel}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {row.dailyKg.toLocaleString()} kg
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {row.cumulativeKg.toLocaleString()} kg
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    Rs {row.dailyCost.toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold">
                    Rs {row.cumulativeCost.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-[#263B50]">{row.cashflowNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 overflow-x-auto">
          <div className="text-xs font-bold text-[#172638] mb-3">
            Supplier Price History &amp; Conflict Resolution
          </div>
          {priceHistory.length === 0 ? (
            <div className="text-xs text-[#263B50]">No supplier price facts extracted.</div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#172638]/15 text-[#263B50]">
                  <th className="py-2 pr-4">Message ID</th>
                  <th className="py-2 pr-4">Sender</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4 text-right">Quoted Price</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Resolution Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172638]/8">
                {priceHistory.map((pf) => (
                  <tr key={pf.id}>
                    <td className="py-2.5 pr-4 font-mono font-semibold">{pf.sourceMessageId}</td>
                    <td className="py-2.5 pr-4">{pf.sender}</td>
                    <td className="py-2.5 pr-4">{pf.messageDate}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold">
                      Rs {pf.value?.toLocaleString() ?? '—'}/kg
                    </td>
                    <td className="py-2.5 pr-4 font-mono uppercase text-[11px] font-bold">
                      <span
                        className={
                          pf.status === 'accepted'
                            ? 'text-[#239B75]'
                            : pf.status === 'superseded'
                              ? 'text-[#263B50]'
                              : 'text-[#B42828]'
                        }
                      >
                        {pf.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-[#263B50]">{pf.resolutionNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 3. TRANSPORT COMMAND
 * ============================================================================ */
export function TransportModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  const [simDayNum, setSimDayNum] = useState<number>(1);

  if (!plan) {
    return (
      <div className="space-y-6">
        <ReliefInMotion plan={null} />
        <EmptyModuleState
          title="Transport Command Awaiting Data"
          description="Process a message pack in Relief Command to generate fleet trip allocations, weight checks, road closure routing, and cold-chain dispatches."
        />
      </div>
    );
  }

  const t = plan.transport;

  return (
    <div className="space-y-6">
      <ReliefInMotion
        plan={plan}
        selectedDayNum={simDayNum}
        onSelectDay={setSimDayNum}
      />

      <TransportAnalytics
        plan={plan}
        selectedDayNum={simDayNum}
        onSelectDay={(d) => {
          setSimDayNum(d);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00AFA0]/15 border border-[#00AFA0]/35 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-[#007B70]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                Module 03 · Transport Command Ledger
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                Fleet Capacities, Road Closures &amp; Cold-Chain Dispatch
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">{t.coldChainNote}</p>
            </div>
          </div>
          <StatusIndicator status={t.status} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiTile
            label="Total Ration Cargo"
            value={`${t.totalFoodCargoKg.toLocaleString()} kg`}
            sub="Plus medical cold-chain packs"
            borderClass="border-[#00AFA0]/35"
            valueClass="text-[#007B70]"
          />
          <KpiTile
            label="Planned Vehicle Trips"
            value={`${t.totalTrips} trips`}
            sub={`${t.totalTruckTrips} heavy truck trip(s)`}
          />
          <KpiTile
            label="Total Transport Cost"
            value={`Rs ${t.totalTransportCost.toLocaleString()}`}
            sub="Shelter & Transport pool"
          />
          <div className="bg-[#F3F6F9] border border-[#172638]/12 rounded-xl p-4">
            <div className="text-[11px] font-semibold text-[#263B50]">Cold-Chain Transport</div>
            <div className="mt-1.5">
              <StatusIndicator status={t.coldChainCompliant ? 'VALID' : 'REJECTED'} />
            </div>
            <div className="mt-1.5 text-[11px] text-[#263B50] flex items-center gap-1">
              <Snowflake className="w-3 h-3 text-[#00AFA0]" />
              <span>Generator + powered cold box</span>
            </div>
          </div>
        </div>

        {t.roadRestrictions.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/40 text-xs text-[#9A4A05] space-y-1">
            <div className="font-bold">Active Road Closures &amp; Route Restrictions</div>
            {t.roadRestrictions.map((rr, idx) => (
              <div key={idx}>
                · {rr.location}: {rr.restriction} (Source: {rr.sourceMessageId})
              </div>
            ))}
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 overflow-x-auto">
          <div className="text-xs font-bold text-[#172638] mb-3">
            Fleet Capacities, Trip Allocations &amp; Utilization
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#172638]/15 text-[#263B50]">
                <th className="py-2 pr-4">Vehicle Type</th>
                <th className="py-2 pr-4 text-right">Trips</th>
                <th className="py-2 pr-4 text-right">Assigned Cargo</th>
                <th className="py-2 pr-4 text-right">Capacity / Trip</th>
                <th className="py-2 pr-4 text-right">Utilization</th>
                <th className="py-2 pr-4">Cargo &amp; Destinations</th>
                <th className="py-2 text-right">Total Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172638]/8">
              {t.vehicleAllocations.map((v, i) => (
                <tr key={i}>
                  <td className="py-2.5 pr-4 font-bold text-[#172638]">{v.vehicleName}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {v.assignedTrips}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">
                    {v.assignedCargoKg.toLocaleString()} kg
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {v.capacityKgPerTrip.toLocaleString()} kg
                  </td>
                  <td className="py-2.5 pr-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <div className="w-16 h-2 bg-[#F3F6F9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AFA0]"
                          style={{ width: `${Math.min(100, v.capacityUtilizationPct)}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums w-11 text-right">
                        {v.capacityUtilizationPct}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-[#263B50]">
                    <div className="font-medium text-[#172638]">{v.assignedCamps.join(', ')}</div>
                    <div className="text-[11px]">{v.cargoDescription}</div>
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-bold text-[#007B70]">
                    Rs {v.totalCost.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 4. MEDICAL OPERATIONS
 * ============================================================================ */
export function MedicalModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  if (!plan) {
    return (
      <EmptyModuleState
        title="Medical Operations Awaiting Data"
        description="Process a message pack in Relief Command to view medicine pack quantities, medical-only fund status, doctor availability gaps, and cold-chain compliance."
      />
    );
  }

  const m = plan.medical;

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#172638] text-[#00AFA0] flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                Module 04 · Medical Operations
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                Medicine Packs, Cold-Chain &amp; Doctor Coverage
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">{m.coldChainRequirement}</p>
            </div>
          </div>
          <StatusIndicator status={m.status} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiTile
            label="Medicine Packs Required"
            value={m.medicinePacksRequired.toLocaleString()}
            sub={`@ Rs ${m.medicineUnitCost.toLocaleString()} / pack`}
            borderClass="border-[#00AFA0]/35"
            valueClass="text-[#007B70]"
          />
          <KpiTile
            label="Total Medical Expenditure"
            value={`Rs ${m.totalMedicalCost.toLocaleString()}`}
            sub="Restricted medical fund"
          />
          <KpiTile
            label="Remaining Medical Fund"
            value={`Rs ${m.remainingMedicalBudget.toLocaleString()}`}
            sub={`of Rs ${m.medicalBudgetPool.toLocaleString()}`}
            valueClass={m.remainingMedicalBudget < 0 ? 'text-[#B42828]' : 'text-[#239B75]'}
          />
          <KpiTile
            label="Doctor Schedule"
            value={m.doctorName || 'Camp Doctor'}
            sub={
              m.uncoveredOperatingHours
                ? `${m.doctorAvailabilityWindow} · Gap ${m.uncoveredOperatingHours}`
                : m.doctorAvailabilityWindow
            }
            valueClass={m.uncoveredOperatingHours ? 'text-[#C86414]' : 'text-[#239B75]'}
          />
        </div>

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#172638]">
              Daily Clinical Coverage Schedule vs Camp Operating Window (
              {plan.shifts.campOperatingWindow})
            </div>
            {m.uncoveredOperatingHours && (
              <span className="text-xs font-bold text-[#C86414]">
                Uncovered Window: {m.uncoveredOperatingHours}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {m.coverageSchedule.map((slot, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                  slot.status === 'COVERED'
                    ? 'bg-[#239B75]/10 border-[#239B75]/35'
                    : slot.status === 'UNCOVERED'
                      ? 'bg-[#FF9B45]/12 border-[#FF9B45]/45'
                      : 'bg-[#F3F6F9] border-[#172638]/12'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#172638]">{slot.windowLabel}</span>
                  <StatusIndicator
                    status={
                      slot.status === 'COVERED'
                        ? 'Ready'
                        : slot.status === 'UNCOVERED'
                          ? 'Warning'
                          : 'Pending'
                    }
                    labelOverride={slot.status}
                  />
                </div>
                <div className="font-bold text-[#172638]">{slot.assignedLead}</div>
                <p className="text-[#263B50] leading-relaxed">{slot.note}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-1.5 text-xs">
          <div className="font-bold text-[#007B70] flex items-center gap-2">
            <Snowflake className="w-4 h-4" />
            <span>Vaccine &amp; Insulin Cold-Chain Status</span>
          </div>
          <p className="text-[#172638] leading-relaxed">
            {m.coldChainVehicleAssigned
              ? `Assigned to ${m.coldChainVehicleAssigned} equipped with onboard generator and continuous powered cold box.`
              : 'No compliant cold-chain vehicle assigned.'}
          </p>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 5. BUDGET CONTROL
 * ============================================================================ */
export function BudgetModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  if (!plan) {
    return (
      <EmptyModuleState
        title="Budget Control Awaiting Data"
        description="Process a message pack in Relief Command to inspect isolated donor pools, planned expenditure, utilization bars, and restriction checks."
      />
    );
  }

  const b = plan.budget;

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF9B45]/15 border border-[#FF9B45]/35 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-[#C86414]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C86414]">
                Module 05 · Budget Control
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                Isolated Donor Pools &amp; Expense Ledger
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">
                Cross-pool fund transfers:{' '}
                <span className="font-bold text-[#172638]">
                  {b.crossPoolTransfersAllowed ? 'Permitted' : 'Strictly Prohibited'}
                </span>
              </p>
            </div>
          </div>
          <StatusIndicator status={b.status} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <KpiTile
            label="Total Available Funds"
            value={`Rs ${b.totalAvailableFunds.toLocaleString()}`}
            sub={`${b.pools.length} restricted pools`}
            borderClass="border-[#FF9B45]/35"
            valueClass="text-[#C86414]"
          />
          <KpiTile
            label="Total Planned Expenditure"
            value={`Rs ${b.totalPlannedExpenditure.toLocaleString()}`}
            sub="Sum of isolated pool spends"
          />
          <KpiTile
            label="Total Remaining Balance"
            value={`Rs ${b.totalRemainingBalance.toLocaleString()}`}
            valueClass={b.totalRemainingBalance < 0 ? 'text-[#B42828]' : 'text-[#239B75]'}
          />
        </div>

        {b.warnings.length > 0 && (
          <div className="p-4 rounded-xl bg-[#E65353]/12 border border-[#E65353]/35 text-xs text-[#B42828] space-y-1">
            {b.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}

        <div className="space-y-4">
          {b.pools.map((pool) => (
            <div
              key={pool.poolKey}
              className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#172638]">{pool.poolLabel}</div>
                  <div className="text-xs text-[#263B50] mt-0.5">
                    Restriction:{' '}
                    <span className="font-mono font-semibold text-[#172638]">
                      {pool.restrictionLabel}
                    </span>{' '}
                    · Source: {pool.sourceMessageIds.join(', ')}
                  </div>
                </div>
                <StatusIndicator status={pool.status} />
              </div>

              <div className="w-full h-3 bg-[#FFFFFF] border border-[#172638]/10 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    pool.remainingBalance < 0
                      ? 'bg-[#E65353]'
                      : pool.utilizationPct > 85
                        ? 'bg-[#FF9B45]'
                        : 'bg-[#239B75]'
                  }`}
                  style={{ width: `${Math.min(100, pool.utilizationPct)}%` }}
                />
              </div>

              <div className="flex flex-wrap justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="text-[#263B50]">
                  Available: Rs {pool.allocatedLimit.toLocaleString()}
                </span>
                <span className="text-[#172638] font-semibold">
                  Planned: Rs {pool.plannedExpenditure.toLocaleString()} ({pool.utilizationPct}%)
                </span>
                <span
                  className={
                    pool.remainingBalance < 0
                      ? 'text-[#B42828] font-bold'
                      : 'text-[#239B75] font-bold'
                  }
                >
                  Remaining: Rs {pool.remainingBalance.toLocaleString()}
                </span>
              </div>

              <div className="pt-2 border-t border-[#172638]/10 space-y-1 text-xs">
                {pool.lineItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[#263B50]">
                    <span>{item.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#172638]">
                      Rs {item.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 6. VOLUNTEER SHIFTS
 * ============================================================================ */
export function VolunteersModuleView({ state }: ModulePageProps) {
  const plan = state.plan;
  const [selectedRosterDay, setSelectedRosterDay] = useState<number>(1);

  if (!plan) {
    return (
      <EmptyModuleState
        title="Volunteer Shifts Awaiting Data"
        description="Process a message pack in Relief Command to generate the 5-day Morning/Evening camp shift roster, working-hour checks, and doctor coverage alignment."
      />
    );
  }

  const sh = plan.shifts;
  const activeRoster =
    sh.fiveDayRoster.find((r) => r.dayNumber === selectedRosterDay) ??
    sh.fiveDayRoster[0] ?? {
      dayNumber: 1,
      dateLabel: 'Day 01',
      entries: sh.dailySchedule,
    };

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#263B50]/12 border border-[#263B50]/25 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-[#172638]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                Module 06 · Volunteer Shifts
              </div>
              <h2 className="text-xl font-extrabold text-[#172638]">
                5-Day Morning &amp; Evening Camp Shift Roster
              </h2>
              <p className="text-xs text-[#263B50] mt-0.5">{sh.doctorCoverageSummary}</p>
            </div>
          </div>
          <StatusIndicator status={sh.status} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiTile
            label="Confirmed Volunteers"
            value={String(sh.totalVolunteersAvailable)}
            sub={`Max ${sh.maxHoursPerVolunteerPerDay}h / volunteer / day`}
            borderClass="border-[#263B50]/25"
            valueClass="text-[#172638]"
          />
          <KpiTile
            label="Shift Cadence"
            value={`${sh.shiftsPerDay} × ${sh.shiftDurationHours}h`}
            sub={sh.campOperatingWindow}
          />
          <KpiTile
            label="Daily Shift Slots"
            value={`${sh.availableVolunteerShiftsPerDay} / ${sh.requiredVolunteerShiftsPerDay}`}
            sub={`${sh.minVolunteersPerCampPerShift} min / camp / shift`}
          />
          <KpiTile
            label="Staffing Balance"
            value={
              sh.staffingSurplusOrDeficit >= 0
                ? `+${sh.staffingSurplusOrDeficit}`
                : String(sh.staffingSurplusOrDeficit)
            }
            sub={
              sh.staffingSurplusOrDeficit < 0
                ? 'Understaffed (shortfall flagged)'
                : `5-day total: ${sh.fiveDayTotalVolunteerShifts} shifts`
            }
            valueClass={sh.staffingSurplusOrDeficit < 0 ? 'text-[#C86414]' : 'text-[#239B75]'}
          />
        </div>

        {sh.warnings.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/40 text-xs text-[#9A4A05] space-y-1">
            {sh.warnings.map((w, i) => (
              <div key={i}>· {w}</div>
            ))}
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-xl p-4 space-y-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-[#172638]">
              5-Day Camp Shift Schedule ({activeRoster.dateLabel})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sh.fiveDayRoster.map((r) => (
                <button
                  key={r.dayNumber}
                  onClick={() => setSelectedRosterDay(r.dayNumber)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors ${
                    r.dayNumber === activeRoster.dayNumber
                      ? 'bg-[#172638] text-[#00AFA0]'
                      : 'bg-[#F3F6F9] text-[#263B50] hover:text-[#172638] border border-[#172638]/12'
                  }`}
                >
                  Day {String(r.dayNumber).padStart(2, '0')} · {r.dateLabel}
                </button>
              ))}
            </div>
          </div>

          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#172638]/15 text-[#263B50]">
                <th className="py-2 pr-4">Shift</th>
                <th className="py-2 pr-4">Time Window</th>
                <th className="py-2 pr-4">Camp</th>
                <th className="py-2 pr-4 text-right">Assigned / Required</th>
                <th className="py-2 pr-4">Doctor Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172638]/8">
              {activeRoster.entries.map((row, i) => (
                <tr key={i}>
                  <td className="py-2.5 pr-4 font-bold text-[#172638]">{row.shiftName}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums">
                    {row.timeWindow} ({row.durationHours}h)
                  </td>
                  <td className="py-2.5 pr-4 font-medium">{row.campName}</td>
                  <td
                    className={`py-2.5 pr-4 text-right font-mono tabular-nums font-bold ${
                      row.assignedVolunteers < row.requiredVolunteers
                        ? 'text-[#C86414]'
                        : 'text-[#239B75]'
                    }`}
                  >
                    {row.assignedVolunteers} / {row.requiredVolunteers}
                  </td>
                  <td className="py-2.5 pr-4 text-[#263B50]">
                    <div>{row.doctorPresentWindow}</div>
                    {row.doctorCoverageGapNote && (
                      <div className="text-[#C86414] font-medium mt-0.5">
                        {row.doctorCoverageGapNote}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
