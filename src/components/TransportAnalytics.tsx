import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
  Wallet,
} from 'lucide-react';
import type { OperationalPlan } from '../types/relief';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';

interface TransportAnalyticsProps {
  plan: OperationalPlan;
  selectedDayNum: number;
  onSelectDay: (dayNumber: number) => void;
}

export function TransportAnalytics({
  plan,
  selectedDayNum,
  onSelectDay,
}: TransportAnalyticsProps) {
  const t = plan.transport;
  const allocations = t.vehicleAllocations;

  const totalAssignedFleetUnits = allocations.reduce((s, a) => s + Math.max(1, a.fleetCount), 0);
  const totalPlannedTrips = t.totalTrips;
  const totalPlannedCargoKg = allocations.reduce((s, a) => s + a.assignedCargoKg, 0);

  const avgUtilizationPct =
    allocations.length > 0
      ? Math.round(
          (allocations.reduce((s, a) => s + a.capacityUtilizationPct, 0) / allocations.length) *
            10
        ) / 10
      : 0;

  const uniqueDestinations = Array.from(
    new Set(allocations.flatMap((a) => a.assignedCamps))
  );

  const capacityViolationsList = allocations.filter((a) => {
    const maxCap = a.assignedTrips * a.capacityKgPerTrip;
    return maxCap > 0 && a.assignedCargoKg > maxCap;
  });

  const unresolvedTransportValidations = plan.validations.filter(
    (v) => v.area === 'transport' && v.status !== 'VALID'
  );
  const unresolvedIssues = [
    ...t.warnings,
    ...unresolvedTransportValidations
      .filter((v) => !t.warnings.some((w) => w.includes(v.explanation)))
      .map((v) => v.explanation),
  ];

  // Animated counters
  const animVehicles = useAnimatedNumber(totalAssignedFleetUnits);
  const animTrips = useAnimatedNumber(totalPlannedTrips);
  const animCargo = useAnimatedNumber(totalPlannedCargoKg);
  const animUtil = useAnimatedNumber(avgUtilizationPct, 450, 1);
  const animDest = useAnimatedNumber(uniqueDestinations.length);
  const animSpend = useAnimatedNumber(t.totalTransportCost);
  const animViolations = useAnimatedNumber(capacityViolationsList.length);
  const animIssues = useAnimatedNumber(unresolvedIssues.length);

  const maxDayCargo = Math.max(
    1,
    ...plan.dailySchedule.map((d) =>
      d.vehicleDeliveries.reduce((s, vd) => s + vd.cargoKgToday, 0)
    )
  );

  return (
    <section
      className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-6"
      aria-label="Transport Operations Analytics"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#172638]/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#172638] text-[#00AFA0] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007B70]">
              Logistics Performance &amp; Compliance
            </div>
            <h3 className="text-xl font-extrabold text-[#172638]">
              Transport Analytics &amp; 5-Day Dispatch Cadence
            </h3>
            <p className="text-xs text-[#263B50] mt-0.5">
              Calculated directly from fleet allocations, carrying capacities, and five-day schedule
              data.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono font-semibold text-[#263B50] tabular-nums">
          {allocations.length} Active Fleet Type{allocations.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* 8-Tile Grounded Transport Analytics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-1">
          <div className="text-[11px] font-semibold text-[#263B50] flex items-center justify-between">
            <span>Total Assigned Vehicles</span>
            <Truck className="w-3.5 h-3.5 text-[#172638]/60" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
            {animVehicles}
          </div>
          <div className="text-[11px] text-[#263B50] tabular-nums">
            Across {allocations.length} fleet categor{allocations.length === 1 ? 'y' : 'ies'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#00AFA0]/35 space-y-1">
          <div className="text-[11px] font-semibold text-[#007B70] flex items-center justify-between">
            <span>Total Planned Trips</span>
            <Truck className="w-3.5 h-3.5 text-[#007B70]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
            {animTrips}
          </div>
          <div className="text-[11px] text-[#263B50] tabular-nums">
            {t.totalTruckTrips} heavy truck · {Math.max(0, t.totalTrips - t.totalTruckTrips)}{' '}
            pickup/van/boat
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#239B75]/35 space-y-1">
          <div className="text-[11px] font-semibold text-[#17684E] flex items-center justify-between">
            <span>Total Planned Cargo</span>
            <Package className="w-3.5 h-3.5 text-[#239B75]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#17684E]">
            {animCargo.toLocaleString()} kg
          </div>
          <div className="text-[11px] text-[#263B50] tabular-nums">
            {t.totalFoodCargoKg.toLocaleString()} kg food + medical
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/15 space-y-1">
          <div className="text-[11px] font-semibold text-[#263B50] flex items-center justify-between">
            <span>Vehicle Utilization</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#00AFA0]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
            {animUtil}%
          </div>
          <div className="text-[11px] text-[#263B50]">Mean payload fill across runs</div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-1">
          <div className="text-[11px] font-semibold text-[#263B50] flex items-center justify-between">
            <span>Delivery Destinations</span>
            <MapPin className="w-3.5 h-3.5 text-[#007B70]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
            {animDest}
          </div>
          <div className="text-[11px] text-[#263B50] truncate">
            {uniqueDestinations.join(', ') || 'None'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F3F6F9] border border-[#FF9B45]/40 space-y-1">
          <div className="text-[11px] font-semibold text-[#C86414] flex items-center justify-between">
            <span>Transport Expenditure</span>
            <Wallet className="w-3.5 h-3.5 text-[#C86414]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#172638]">
            Rs {animSpend.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#263B50]">Shelter &amp; Transport pool</div>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-1 ${
            capacityViolationsList.length > 0
              ? 'bg-[#E65353]/12 border-[#E65353]/40'
              : 'bg-[#F3F6F9] border-[#239B75]/35'
          }`}
        >
          <div className="text-[11px] font-semibold text-[#263B50] flex items-center justify-between">
            <span>Capacity Violations</span>
            {capacityViolationsList.length > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-[#E65353]" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#239B75]" />
            )}
          </div>
          <div
            className={`text-2xl font-extrabold font-mono tabular-nums ${
              capacityViolationsList.length > 0 ? 'text-[#B42828]' : 'text-[#239B75]'
            }`}
          >
            {animViolations}
          </div>
          <div className="text-[11px] text-[#263B50]">
            {capacityViolationsList.length === 0
              ? 'All trips within carrying limit'
              : 'Exceeds rated capacity'}
          </div>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-1 ${
            unresolvedIssues.length > 0
              ? 'bg-[#FF9B45]/12 border-[#FF9B45]/45'
              : 'bg-[#F3F6F9] border-[#172638]/12'
          }`}
        >
          <div className="text-[11px] font-semibold text-[#263B50] flex items-center justify-between">
            <span>Unresolved Delivery Issues</span>
            <AlertTriangle
              className={`w-3.5 h-3.5 ${
                unresolvedIssues.length > 0 ? 'text-[#C86414]' : 'text-[#239B75]'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-extrabold font-mono tabular-nums ${
              unresolvedIssues.length > 0 ? 'text-[#9A4A05]' : 'text-[#239B75]'
            }`}
          >
            {animIssues}
          </div>
          <div className="text-[11px] text-[#263B50]">
            {unresolvedIssues.length > 0
              ? 'Operational handoffs / advisories'
              : 'Zero active transport flags'}
          </div>
        </div>
      </div>

      {/* Charts Row: Vehicle Utilization Breakdown + 5-Day Dispatch Cadence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[#172638]">
                Vehicle Capacity Utilization Across Assigned Trips
              </div>
              <div className="text-[11px] text-[#263B50]">
                Planned cargo load vs total multi-trip carrying capacity
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#239B75] tabular-nums">
              100% Cap Limit
            </span>
          </div>

          <div className="space-y-3.5">
            {allocations.map((va) => {
              const totalMaxCap = va.assignedTrips * va.capacityKgPerTrip;
              const isCold =
                va.capabilities.includes('cold_box') && va.capabilities.includes('generator');
              const isBoat =
                va.capabilities.includes('boat') ||
                /\b(boat|ferry|raft|watercraft)\b/i.test(va.vehicleName);
              const isPickup = va.capabilities.includes('4x4') || /pickup/i.test(va.vehicleName);
              const barColor = isCold
                ? 'bg-[#00AFA0]'
                : isBoat
                  ? 'bg-[#239B75]'
                  : isPickup
                    ? 'bg-[#FF9B45]'
                    : 'bg-[#263B50]';

              return (
                <div key={va.vehicleName} className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#172638]">
                      {va.vehicleName} ({va.assignedTrips} trip{va.assignedTrips > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#172638] tabular-nums">
                      {va.assignedCargoKg.toLocaleString()} / {totalMaxCap.toLocaleString()} kg (
                      {va.capacityUtilizationPct}%)
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[#FFFFFF] border border-[#172638]/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.min(100, va.capacityUtilizationPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart 2: 5-Day Dispatch Cadence & Cost */}
        <div className="p-5 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[#172638]">
                5-Day Dispatch Cadence (Click a Day to Simulate)
              </div>
              <div className="text-[11px] text-[#263B50]">
                Scheduled cargo weight (kg) and daily transport cost across Day 01–05
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#007B70] tabular-nums">
              {t.totalTrips} Total Trips
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2.5 pt-2 items-end h-44">
            {plan.dailySchedule.map((day) => {
              const cargoToday = day.vehicleDeliveries.reduce((s, vd) => s + vd.cargoKgToday, 0);
              const tripsToday = day.vehicleDeliveries.reduce((s, vd) => s + vd.tripsToday, 0);
              const costToday = day.vehicleDeliveries.reduce(
                (s, vd) => s + vd.estimatedCostToday,
                0
              );
              const heightPct =
                cargoToday > 0 ? Math.max(16, Math.round((cargoToday / maxDayCargo) * 100)) : 6;
              const isSelected = day.dayNumber === selectedDayNum;

              return (
                <button
                  key={day.dayNumber}
                  type="button"
                  onClick={() => onSelectDay(day.dayNumber)}
                  className={`flex flex-col items-center justify-end h-full p-2 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#FFFFFF] border-[#00AFA0] shadow-xs'
                      : 'bg-[#FFFFFF]/70 hover:bg-[#FFFFFF] border-[#172638]/12'
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold text-[#172638] tabular-nums mb-1">
                    {cargoToday > 0 ? `${cargoToday}kg` : '0kg'}
                  </div>
                  <div className="w-full flex-1 flex items-end justify-center px-2">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        tripsToday === 0
                          ? 'bg-[#172638]/15'
                          : isSelected
                            ? 'bg-[#172638]'
                            : 'bg-[#00AFA0]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[10px] font-mono font-extrabold text-[#172638] whitespace-nowrap">
                    D{String(day.dayNumber).padStart(2, '0')}
                  </div>
                  <div className="text-[10px] text-[#263B50] font-mono tabular-nums whitespace-nowrap">
                    {tripsToday > 0 ? `${tripsToday}t · Rs ${(costToday / 1000).toFixed(0)}k` : 'Standby'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Unresolved Delivery Advisories List */}
      {unresolvedIssues.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/40 text-xs text-[#9A4A05] space-y-1.5">
          <div className="font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Transport &amp; Delivery Coordination Notices ({unresolvedIssues.length})</span>
          </div>
          {unresolvedIssues.map((msg, i) => (
            <div key={i} className="pl-6">
              · {msg}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
