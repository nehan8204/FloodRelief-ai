import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  HeartPulse,
  Home,
  Layers,
  Truck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { SystemState } from '../types/relief';
import { ReliefMap } from './ReliefMap';
import { StatusIndicator } from './StatusIndicator';

interface ResourceOverviewViewProps {
  state: SystemState;
}

function ResourceMeter({
  title,
  icon: Icon,
  tintBg,
  tintInk,
  barColor,
  primaryMetric,
  secondaryMetric,
  pct,
  alertText,
  statusLabel,
}: {
  title: string;
  icon: typeof Home;
  tintBg: string;
  tintInk: string;
  barColor: string;
  primaryMetric: string;
  secondaryMetric: string;
  pct: number;
  alertText?: string | null;
  statusLabel: 'VALID' | 'WARNING' | 'REJECTED' | 'NEEDS REVIEW';
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tintBg}`}>
            <Icon className={`w-4 h-4 ${tintInk}`} />
          </div>
          <div>
            <div className="text-xs font-bold text-[#172638]">{title}</div>
            <div className="text-[11px] text-[#263B50]">{secondaryMetric}</div>
          </div>
        </div>
        <StatusIndicator status={statusLabel} />
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="text-lg font-extrabold font-mono tabular-nums text-[#172638]">
          {primaryMetric}
        </span>
        <span className="text-xs font-mono font-bold tabular-nums text-[#263B50]">
          {Math.round(pct)}%
        </span>
      </div>

      <div className="w-full h-2.5 bg-[#F3F6F9] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>

      {alertText && (
        <div className="p-2.5 rounded-lg bg-[#FF9B45]/12 border border-[#FF9B45]/35 text-[11px] font-medium text-[#9A4A05] flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{alertText}</span>
        </div>
      )}
    </div>
  );
}

export function ResourceOverviewView({ state }: ResourceOverviewViewProps) {
  const plan = state.plan;

  if (!plan) {
    return (
      <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-10 text-center space-y-3">
        <Layers className="w-8 h-8 text-[#172638]/40 mx-auto" />
        <div className="text-base font-bold text-[#172638]">
          Smart Resource Overview Standby
        </div>
        <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">
          Process a message pack to view capacity gauges and shortage alerts across People, Food,
          Medicine, Camps, Vehicles, Volunteers, and Donor Funds.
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

  const totalAllocatedPeople = plan.shelter.camps.reduce((s, c) => s + c.allocatedPeople, 0);
  const shelterPct =
    plan.shelter.totalCampCapacity > 0
      ? (totalAllocatedPeople / plan.shelter.totalCampCapacity) * 100
      : 0;
  const foodBudgetPct =
    plan.food.foodBudgetPool > 0
      ? (plan.food.totalFoodCost / plan.food.foodBudgetPool) * 100
      : 0;
  const medBudgetPct =
    plan.medical.medicalBudgetPool > 0
      ? (plan.medical.totalMedicalCost / plan.medical.medicalBudgetPool) * 100
      : 0;
  const volPct =
    plan.shifts.requiredVolunteerShiftsPerDay > 0
      ? (plan.shifts.availableVolunteerShiftsPerDay / plan.shifts.requiredVolunteerShiftsPerDay) * 100
      : 0;
  const totalBudgetPct =
    plan.budget.totalAvailableFunds > 0
      ? (plan.budget.totalPlannedExpenditure / plan.budget.totalAvailableFunds) * 100
      : 0;

  const avgVehicleUtil =
    plan.transport.vehicleAllocations.length > 0
      ? plan.transport.vehicleAllocations.reduce((s, v) => s + v.capacityUtilizationPct, 0) /
        plan.transport.vehicleAllocations.length
      : 0;

  return (
    <div className="space-y-6">
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007B70]">
          Capacity &amp; Shortage Intelligence
        </div>
        <h2 className="font-display text-2xl font-extrabold text-[#172638]">
          Smart Resource Overview
        </h2>
        <p className="text-xs text-[#263B50]">
          Real-time utilization and shortage tracking across all seven operational resource
          dimensions, computed strictly from extracted facts.
        </p>
      </section>

      {/* 7 Resource Meters */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <ResourceMeter
          title="People & Shelter Capacity"
          icon={Home}
          tintBg="bg-[#FF9B45]/15"
          tintInk="text-[#C86414]"
          barColor={plan.shelter.unhousedPeople > 0 ? 'bg-[#E65353]' : 'bg-[#FF9B45]'}
          primaryMetric={`${totalAllocatedPeople} / ${plan.shelter.totalCampCapacity} ppl`}
          secondaryMetric={`${plan.shelter.totalFamilies} families · ${plan.shelter.totalWomenAndChildren} women & children`}
          pct={shelterPct}
          statusLabel={plan.shelter.status}
          alertText={
            plan.shelter.unhousedPeople > 0
              ? `${plan.shelter.unhousedPeople} displaced people require overflow shelter beyond camp capacity.`
              : null
          }
        />

        <ResourceMeter
          title="Food Rations & Food Pool"
          icon={Utensils}
          tintBg="bg-[#239B75]/15"
          tintInk="text-[#17684E]"
          barColor={plan.food.remainingFoodBudget < 0 ? 'bg-[#E65353]' : 'bg-[#239B75]'}
          primaryMetric={`${plan.food.totalFoodKg.toLocaleString()} kg · Rs ${plan.food.totalFoodCost.toLocaleString()}`}
          secondaryMetric={`Pool: Rs ${plan.food.foodBudgetPool.toLocaleString()} (${plan.food.dailyFoodKg} kg/day)`}
          pct={foodBudgetPct}
          statusLabel={plan.food.status}
          alertText={plan.food.warnings[0] ?? null}
        />

        <ResourceMeter
          title="Medicine & Cold-Chain"
          icon={HeartPulse}
          tintBg="bg-[#00AFA0]/15"
          tintInk="text-[#007B70]"
          barColor={plan.medical.remainingMedicalBudget < 0 ? 'bg-[#E65353]' : 'bg-[#00AFA0]'}
          primaryMetric={`${plan.medical.medicinePacksRequired.toLocaleString()} packs · Rs ${plan.medical.totalMedicalCost.toLocaleString()}`}
          secondaryMetric={`Pool: Rs ${plan.medical.medicalBudgetPool.toLocaleString()} · ${plan.medical.doctorAvailabilityWindow}`}
          pct={medBudgetPct}
          statusLabel={plan.medical.status}
          alertText={plan.medical.warnings[0] ?? null}
        />

        <ResourceMeter
          title="Camps & Dedicated Sections"
          icon={Layers}
          tintBg="bg-[#172638]/10"
          tintInk="text-[#172638]"
          barColor="bg-[#172638]"
          primaryMetric={`${plan.shelter.activeCampsCount} active camps`}
          secondaryMetric={`100% separate women & children zones (${plan.shelter.womenAndChildrenRatioPct}%)`}
          pct={plan.shelter.activeCampsCount > 0 ? 100 : 0}
          statusLabel={plan.shelter.status}
          alertText={
            plan.shelter.camps.some((c) => c.accessRestriction)
              ? `Restricted camp access: ${plan.shelter.camps
                  .filter((c) => c.accessRestriction)
                  .map((c) => c.campName)
                  .join(', ')}`
              : null
          }
        />

        <ResourceMeter
          title="Vehicles & Fleet Utilization"
          icon={Truck}
          tintBg="bg-[#00AFA0]/15"
          tintInk="text-[#007B70]"
          barColor={!plan.transport.coldChainCompliant ? 'bg-[#E65353]' : 'bg-[#00AFA0]'}
          primaryMetric={`${plan.transport.totalTrips} trips · Rs ${plan.transport.totalTransportCost.toLocaleString()}`}
          secondaryMetric={`${plan.transport.vehicleAllocations.length} vehicle classes · Avg load ${Math.round(avgVehicleUtil)}%`}
          pct={avgVehicleUtil}
          statusLabel={plan.transport.status}
          alertText={plan.transport.warnings[0] ?? null}
        />

        <ResourceMeter
          title="Volunteers & Daily Shifts"
          icon={Users}
          tintBg="bg-[#263B50]/12"
          tintInk="text-[#263B50]"
          barColor={plan.shifts.staffingSurplusOrDeficit < 0 ? 'bg-[#FF9B45]' : 'bg-[#239B75]'}
          primaryMetric={`${plan.shifts.availableVolunteerShiftsPerDay} / ${plan.shifts.requiredVolunteerShiftsPerDay} slots/day`}
          secondaryMetric={`${plan.shifts.totalVolunteersAvailable} volunteers · Max ${plan.shifts.maxHoursPerVolunteerPerDay}h/day`}
          pct={volPct}
          statusLabel={plan.shifts.status}
          alertText={
            plan.shifts.staffingSurplusOrDeficit < 0
              ? `Shortfall of ${Math.abs(
                  plan.shifts.staffingSurplusOrDeficit
                )} shift-slots/day without breaking ${plan.shifts.maxHoursPerVolunteerPerDay}h cap.`
              : null
          }
        />
      </div>

      {/* Total Funds Summary Bar */}
      <ResourceMeter
        title="Total Isolated Donor Funds"
        icon={Wallet}
        tintBg="bg-[#FF9B45]/15"
        tintInk="text-[#C86414]"
        barColor={plan.budget.totalRemainingBalance < 0 ? 'bg-[#E65353]' : 'bg-[#239B75]'}
        primaryMetric={`Rs ${plan.budget.totalPlannedExpenditure.toLocaleString()} spent / Rs ${plan.budget.totalAvailableFunds.toLocaleString()} available`}
        secondaryMetric={`Remaining across ${plan.budget.pools.length} isolated pools: Rs ${plan.budget.totalRemainingBalance.toLocaleString()} · Cross-pool transfers ${
          plan.budget.crossPoolTransfersAllowed ? 'allowed' : 'prohibited'
        }`}
        pct={totalBudgetPct}
        statusLabel={plan.budget.status}
        alertText={plan.budget.warnings[0] ?? null}
      />

      {/* Grounded Sector Topology Map */}
      <ReliefMap plan={plan} />
    </div>
  );
}
