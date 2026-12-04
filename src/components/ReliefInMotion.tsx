import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Snowflake,
  Truck,
  Zap,
} from 'lucide-react';
import type { DayVehicleDispatch, OperationalPlan, VehicleAllocation } from '../types/relief';
import {
  buildVehicleSimulations,
  computeTopologyLayout,
  evaluateVehicleAtSimTime,
  segmentsToSvgPath,
  type BuiltVehicleSim,
} from '../utils/transportSimMath';

interface ReliefInMotionProps {
  plan: OperationalPlan | null;
  selectedDayNum?: number;
  onSelectDay?: (dayNumber: number) => void;
}

type InspectorSelection =
  | { kind: 'vehicle'; vehicleName: string }
  | { kind: 'camp'; campName: string }
  | { kind: 'closure'; index: number }
  | { kind: 'hub' };

const BASE_CYCLE_MS = 15000;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getVehicleTypeLabel(
  type: 'truck' | 'pickup' | 'cold_van' | 'boat' | 'other'
): string {
  switch (type) {
    case 'truck':
      return 'Heavy Cargo Truck';
    case 'pickup':
      return '4×4 Flood-Bypass Pickup';
    case 'cold_van':
      return 'Cold-Chain Medical Van';
    case 'boat':
      return 'Relief Water Craft / Boat';
    default:
      return 'Relief Fleet Vehicle';
  }
}

export function ReliefInMotion({
  plan,
  selectedDayNum: controlledDayNum,
  onSelectDay,
}: ReliefInMotionProps) {
  const [internalDayNum, setInternalDayNum] = useState<number>(1);
  const activeDayNum = controlledDayNum ?? internalDayNum;

  const setSelectedDay = (dayNum: number) => {
    setInternalDayNum(dayNum);
    onSelectDay?.(dayNum);
  };

  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !reducedMotion);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [simProgress, setSimProgress] = useState<number>(() => (reducedMotion ? 0.52 : 0));
  const [selected, setSelected] = useState<InspectorSelection>({ kind: 'hub' });

  const rafRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);

  const activeDay = useMemo(() => {
    if (!plan || plan.dailySchedule.length === 0) return null;
    return (
      plan.dailySchedule.find((d) => d.dayNumber === activeDayNum) ?? plan.dailySchedule[0]
    );
  }, [plan, activeDayNum]);

  const layout = useMemo(() => {
    if (!plan || !activeDay || plan.shelter.camps.length === 0) return null;
    return computeTopologyLayout(plan, activeDay);
  }, [plan, activeDay]);

  const vehicleSims = useMemo(() => {
    if (!plan || !activeDay || !layout) return [];
    return buildVehicleSimulations(plan, activeDay, layout);
  }, [plan, activeDay, layout]);

  const hasBoatInFleet = useMemo(
    () => vehicleSims.some((v) => v.vehicleType === 'boat'),
    [vehicleSims]
  );

  // Keep inspector focused on an active vehicle when switching days if possible
  useEffect(() => {
    if (!activeDay || !plan) return;
    if (activeDay.vehicleDeliveries.length > 0) {
      setSelected((prev) => {
        if (
          prev.kind === 'vehicle' &&
          activeDay.vehicleDeliveries.some((v) => v.vehicleName === prev.vehicleName)
        ) {
          return prev;
        }
        return { kind: 'vehicle', vehicleName: activeDay.vehicleDeliveries[0].vehicleName };
      });
    } else if (plan.transport.vehicleAllocations.length > 0) {
      setSelected((prev) =>
        prev.kind === 'hub'
          ? prev
          : { kind: 'vehicle', vehicleName: plan.transport.vehicleAllocations[0].vehicleName }
      );
    } else {
      setSelected({ kind: 'hub' });
    }
  }, [activeDay?.dayNumber, plan?.generatedAt]);

  // Reset & play when changing days (respecting reduced motion)
  useEffect(() => {
    lastTimestampRef.current = null;
    if (reducedMotion) {
      setSimProgress(0.55);
      setIsPlaying(false);
    } else {
      setSimProgress(0);
      setIsPlaying(true);
    }
  }, [activeDay?.dayNumber, plan?.generatedAt, reducedMotion]);

  // Smooth requestAnimationFrame simulation loop
  useEffect(() => {
    if (!isPlaying || !activeDay || activeDay.vehicleDeliveries.length === 0) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastTimestampRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = now;
      }
      const deltaMs = Math.min(100, now - lastTimestampRef.current);
      lastTimestampRef.current = now;

      const increment = (deltaMs * speed) / BASE_CYCLE_MS;
      setSimProgress((prev) => {
        const next = prev + increment;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, speed, activeDay]);

  // Compute live arrival events & camp delivery progress at current simProgress
  const arrivalsReached = useMemo(() => {
    const events: Array<{
      id: string;
      campName: string;
      vehicleName: string;
      cargoCategory: string;
      cargoKgShare: number;
      tripIndex: number;
      simThreshold: number;
      recentlyArrived: boolean;
    }> = [];

    for (const sim of vehicleSims) {
      const uniqueTargetsCount = Math.max(1, sim.campArrivalThresholds.length);
      const shareKg = Math.round((sim.dispatch.cargoKgToday / uniqueTargetsCount) * 10) / 10;

      for (const th of sim.campArrivalThresholds) {
        if (simProgress >= th.simThreshold) {
          events.push({
            id: `${sim.id}-T${th.tripIndex}-${th.campName}`,
            campName: th.campName,
            vehicleName: sim.dispatch.vehicleName,
            cargoCategory: sim.dispatch.cargoCategory || 'Relief Supplies',
            cargoKgShare: shareKg,
            tripIndex: th.tripIndex,
            simThreshold: th.simThreshold,
            recentlyArrived: simProgress - th.simThreshold < 0.085,
          });
        }
      }
    }
    return events.sort((a, b) => b.simThreshold - a.simThreshold);
  }, [vehicleSims, simProgress]);

  const campDeliveryMap = useMemo(() => {
    const map = new Map<
      string,
      { plannedKgToday: number; simulatedDeliveredKg: number; recentlyArrived: boolean; arrivalCount: number }
    >();
    if (!layout) return map;

    for (const cn of layout.camps) {
      let plannedForCamp = 0;
      for (const sim of vehicleSims) {
        const hits = sim.campArrivalThresholds.filter((t) => t.campName === cn.camp.campName);
        if (hits.length > 0) {
          plannedForCamp +=
            (sim.dispatch.cargoKgToday * hits.length) / Math.max(1, sim.campArrivalThresholds.length);
        }
      }
      const reachedForCamp = arrivalsReached.filter((e) => e.campName === cn.camp.campName);
      const deliveredKg = reachedForCamp.reduce((s, e) => s + e.cargoKgShare, 0);
      map.set(cn.camp.campName, {
        plannedKgToday: Math.round(plannedForCamp * 10) / 10,
        simulatedDeliveredKg: Math.min(
          Math.round(plannedForCamp * 10) / 10,
          Math.round(deliveredKg * 10) / 10
        ),
        recentlyArrived: reachedForCamp.some((e) => e.recentlyArrived),
        arrivalCount: reachedForCamp.length,
      });
    }
    return map;
  }, [layout, vehicleSims, arrivalsReached]);

  // Empty state if no valid transport plan exists
  if (
    !plan ||
    !activeDay ||
    !layout ||
    plan.transport.vehicleAllocations.length === 0
  ) {
    return (
      <section className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#172638]/10 pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#007B70]">
              Planned Route Simulation
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#172638] mt-0.5">
              RELIEF IN MOTION
            </h2>
            <p className="text-xs font-medium text-[#263B50] mt-0.5">
              Every Delivery Has a Destination.
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold text-[#263B50]/75">
            Awaiting Transport Plan
          </span>
        </div>

        <div className="py-10 px-6 rounded-2xl bg-[#F3F6F9] border border-dashed border-[#172638]/20 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#172638] border border-[#00AFA0]/30 flex items-center justify-center mx-auto">
            <Truck className="w-6 h-6 text-[#00AFA0]" />
          </div>
          <h3 className="text-base font-extrabold text-[#172638]">
            No Valid Transport Plan Available to Simulate
          </h3>
          <p className="text-xs text-[#263B50] max-w-lg mx-auto leading-relaxed">
            Process a relief message pack in Relief Command to extract fleet capacities, camp
            destinations, road closures, and cold-chain rules. Relief in Motion visualizes only
            grounded allocations produced by the planning engine.
          </p>
          <div className="pt-2">
            <Link
              to="/command"
              className="inline-flex items-center px-4 py-2 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors whitespace-nowrap"
            >
              Go to Relief Command
            </Link>
          </div>
        </div>
      </section>
    );
  }

  // Handlers for simulation controls
  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (simProgress >= 0.995) {
        setSimProgress(0);
      }
      setIsPlaying(true);
    }
  };

  const handleRestart = () => {
    lastTimestampRef.current = null;
    setSimProgress(0);
    setIsPlaying(true);
  };

  const handleReset = () => {
    lastTimestampRef.current = null;
    setIsPlaying(false);
    setSimProgress(0);
  };

  const coldVanSim = vehicleSims.find((s) => s.vehicleType === 'cold_van') ?? null;
  const coldVanAlloc = plan.transport.vehicleAllocations.find(
    (v) => v.capabilities.includes('cold_box') && v.capabilities.includes('generator')
  );
  const coldVanFrame = coldVanSim
    ? evaluateVehicleAtSimTime(coldVanSim, simProgress, layout.hubPos)
    : null;

  const hasActiveDispatchesToday = vehicleSims.length > 0;
  const totalTripsToday = activeDay.vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0);
  const totalCargoToday = activeDay.vehicleDeliveries.reduce((s, v) => s + v.cargoKgToday, 0);

  // Resolve Inspector Selection
  const inspectedDispatch: DayVehicleDispatch | null =
    selected.kind === 'vehicle'
      ? activeDay.vehicleDeliveries.find((d) => d.vehicleName === selected.vehicleName) ?? null
      : null;

  const inspectedAllocation: VehicleAllocation | null =
    selected.kind === 'vehicle'
      ? plan.transport.vehicleAllocations.find((v) => v.vehicleName === selected.vehicleName) ??
        null
      : null;

  const inspectedCamp =
    selected.kind === 'camp'
      ? layout.camps.find((c) => c.camp.campName === selected.campName) ?? null
      : null;

  const inspectedClosure =
    selected.kind === 'closure'
      ? plan.transport.roadRestrictions[selected.index] ?? plan.transport.roadRestrictions[0] ?? null
      : null;

  return (
    <section
      className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-5 lg:p-6 space-y-5"
      aria-label="Relief in Motion animated transport simulation"
    >
      {/* Top Signature Header & Mode Declaration */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#172638]/12">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-[0.12em] uppercase text-[#007B70]">
            <span>PLANNED ROUTE SIMULATION</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#172638]">
              DAY {String(activeDay.dayNumber).padStart(2, '0')} ({activeDay.dateLabel})
            </span>
          </div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#172638]">
            RELIEF IN MOTION
          </h2>
          <p className="text-xs font-medium text-[#263B50]">
            &ldquo;Every Delivery Has a Destination.&rdquo; — Visualizing grounded transport
            allocations only (not live GPS tracking or confirmed field dispatch).
          </p>
        </div>

        {/* Simulation Playback Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePlayPause}
            disabled={!hasActiveDispatchesToday}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              hasActiveDispatchesToday
                ? 'bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF]'
                : 'bg-[#F3F6F9] text-[#263B50]/60 cursor-not-allowed'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 text-[#00AFA0]" />
            ) : (
              <Play className="w-3.5 h-3.5 text-[#00AFA0]" />
            )}
            <span>
              {isPlaying
                ? 'Pause'
                : simProgress >= 0.995
                  ? 'Play Again'
                  : 'Play Simulation'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            disabled={!hasActiveDispatchesToday}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3F6F9] hover:bg-[#E7EEF5] border border-[#172638]/15 text-xs font-semibold text-[#172638] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={!hasActiveDispatchesToday}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3F6F9] hover:bg-[#E7EEF5] border border-[#172638]/15 text-xs font-semibold text-[#172638] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {/* Playback Speed Selector */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F6F9] border border-[#172638]/12 shrink-0"
            role="group"
            aria-label="Playback speed"
          >
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeed(spd)}
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  speed === spd
                    ? 'bg-[#172638] text-[#00AFA0]'
                    : 'text-[#263B50] hover:text-[#172638]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive DAY 01 - DAY 05 Selector Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {plan.dailySchedule.map((day) => {
          const isDaySelected = day.dayNumber === activeDay.dayNumber;
          const dayTrips = day.vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0);
          const dayCargo = day.vehicleDeliveries.reduce((s, v) => s + v.cargoKgToday, 0);
          return (
            <button
              key={day.dayNumber}
              type="button"
              onClick={() => setSelectedDay(day.dayNumber)}
              className={`px-3.5 py-3 rounded-xl border text-left transition-colors ${
                isDaySelected
                  ? 'bg-[#172638] text-[#FFFFFF] border-[#172638]'
                  : 'bg-[#F3F6F9] hover:bg-[#E7EEF5] text-[#172638] border-[#172638]/15'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold whitespace-nowrap">
                  DAY {String(day.dayNumber).padStart(2, '0')}
                </span>
                <span
                  className={`text-[11px] font-mono font-bold tabular-nums whitespace-nowrap ${
                    isDaySelected
                      ? 'text-[#00AFA0]'
                      : dayTrips > 0
                        ? 'text-[#007B70]'
                        : 'text-[#263B50]/75'
                  }`}
                >
                  {dayTrips > 0 ? `${dayTrips} trip${dayTrips > 1 ? 's' : ''}` : 'Standby'}
                </span>
              </div>
              <div
                className={`mt-1 text-xs font-bold truncate ${
                  isDaySelected ? 'text-[#FFFFFF]' : 'text-[#172638]'
                }`}
              >
                {day.dateLabel}
              </div>
              <div
                className={`mt-0.5 text-[11px] font-mono tabular-nums truncate ${
                  isDaySelected ? 'text-[#FFFFFF]/75' : 'text-[#263B50]'
                }`}
              >
                {dayTrips > 0
                  ? `${dayCargo.toLocaleString()} kg planned`
                  : `${day.foodDispatch.dailyKg.toLocaleString()} kg camp stock`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Simulation Progress Scrubber */}
      <div className="bg-[#F3F6F9] border border-[#172638]/12 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono font-bold text-[#172638] tabular-nums whitespace-nowrap">
            {hasActiveDispatchesToday
              ? `${Math.round(simProgress * 100)}% Simulated`
              : '0 Dispatch Launches Today'}
          </span>
          <span className="text-[#263B50] truncate">
            {hasActiveDispatchesToday
              ? `${vehicleSims.length} active route${vehicleSims.length > 1 ? 's' : ''} · ${totalTripsToday} trip(s) · ${totalCargoToday.toLocaleString()} kg`
              : `Camps sustained by prior bulk stock (${activeDay.foodDispatch.dailyKg.toLocaleString()} kg ration consumption)`}
          </span>
        </div>

        {hasActiveDispatchesToday && (
          <div className="flex items-center gap-3 flex-1 min-w-[200px] max-w-md">
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(simProgress * 100)}
              onChange={(e) => {
                setIsPlaying(false);
                setSimProgress(Number(e.target.value) / 100);
              }}
              aria-label="Simulation timeline progress"
              className="w-full accent-[#00AFA0] cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Main Split Viewport: Animated 2D Logistics Map (8 cols) + Detail Panel (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Stylized Interactive Logistics Canvas */}
        <div className="xl:col-span-8 flex flex-col justify-between bg-[#F3F6F9] border border-[#172638]/12 rounded-2xl p-4 space-y-3">
          {/* Map Legend Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#263B50] font-medium px-1">
            <span className="font-semibold text-[#172638]">
              Schematic Network (No Invented GPS Coordinates)
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-2 rounded-xs bg-[#263B50] border border-[#172638]" />
                <span>Truck Corridor</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-2 rounded-xs bg-[#FF9B45] border border-[#C86414]" />
                <span>4×4 Bypass</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-2 rounded-xs bg-[#00AFA0] border border-[#007B70]" />
                <span>Cold-Chain Van</span>
              </span>
              {hasBoatInFleet && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-3 h-2 rounded-xs bg-[#239B75] border border-[#17684E]" />
                  <span>Boat Corridor</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-2 rounded-xs bg-[#E65353]/25 border border-[#E65353]" />
                <span>Closed Road</span>
              </span>
            </div>
          </div>

          {/* Interactive SVG Canvas */}
          <div className="relative rounded-xl border border-[#172638]/12 bg-[#FFFFFF] overflow-x-auto">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="w-full h-auto min-w-[680px] block select-none"
              role="img"
              aria-label={`Relief in Motion Day ${activeDay.dayNumber} planned route simulation`}
            >
              <defs>
                <pattern id="rim-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="rgba(23, 38, 56, 0.05)"
                    strokeWidth="1"
                  />
                </pattern>
                <linearGradient id="rim-water" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#00AFA0" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#263B50" stopOpacity="0.14" />
                </linearGradient>
              </defs>

              <rect width={layout.width} height={layout.height} fill="url(#rim-grid)" />

              {/* Soft Topographic Zones */}
              <ellipse cx="132" cy="235" rx="95" ry="150" fill="#172638" fillOpacity="0.04" />
              <ellipse cx="775" cy="230" rx="145" ry="190" fill="#00AFA0" fillOpacity="0.06" />

              {/* Flooded River / Canal Band when a Road Closure or Boat Exists */}
              {(layout.hasClosure || hasBoatInFleet) && (
                <g>
                  <path
                    d="M 525 18 C 500 130, 560 220, 520 330 C 495 390, 535 430, 520 462"
                    fill="none"
                    stroke="url(#rim-water)"
                    strokeWidth="44"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 525 18 C 500 130, 560 220, 520 330 C 495 390, 535 430, 520 462"
                    fill="none"
                    stroke="#007B70"
                    strokeOpacity="0.25"
                    strokeWidth="1.5"
                    strokeDasharray="8 8"
                  />
                  <text
                    x="530"
                    y="38"
                    textAnchor="middle"
                    fill="#007B70"
                    fontSize="10"
                    fontWeight="700"
                    opacity="0.8"
                  >
                    FLOODED WATERWAY
                  </text>
                </g>
              )}

              {/* Base Schematic Road Corridors */}
              {layout.camps.map((cn) => {
                if (cn.isRestricted && layout.bridgeBarrierPos) {
                  return (
                    <g key={`base-road-${cn.camp.campName}`}>
                      <path
                        d={`M ${layout.hubPos.x + 48} ${layout.hubPos.y + 12} C 290 ${
                          layout.hubPos.y + 20
                        }, 390 ${layout.bridgeBarrierPos.y}, ${layout.bridgeBarrierPos.x - 24} ${
                          layout.bridgeBarrierPos.y
                        }`}
                        fill="none"
                        stroke="#E65353"
                        strokeWidth="4"
                        strokeDasharray="8 6"
                        strokeOpacity="0.75"
                      />
                      <line
                        x1={layout.bridgeBarrierPos.x + 22}
                        y1={layout.bridgeBarrierPos.y}
                        x2={cn.pos.x - 55}
                        y2={cn.pos.y}
                        stroke="#E65353"
                        strokeWidth="3"
                        strokeDasharray="4 6"
                        strokeOpacity="0.4"
                      />
                      <path
                        d={`M ${layout.hubPos.x + 46} ${layout.hubPos.y + 24} C ${
                          layout.hubPos.x + 101
                        } ${layout.hubPos.y + 119}, 240 414, 325 414 C 440 426, 520 426, 635 414 C 700 404, ${
                          cn.pos.x - 97
                        } ${cn.pos.y + 32}, ${cn.pos.x - 52} ${cn.pos.y + 10}`}
                        fill="none"
                        stroke="#FF9B45"
                        strokeWidth="7"
                        strokeOpacity="0.25"
                        strokeLinecap="round"
                      />
                    </g>
                  );
                }

                return (
                  <path
                    key={`base-road-${cn.camp.campName}`}
                    d={`M ${layout.hubPos.x + 46} ${layout.hubPos.y - 8} C 350 ${
                      layout.hubPos.y - 24
                    }, 520 ${cn.pos.y}, ${cn.pos.x - 52} ${cn.pos.y}`}
                    fill="none"
                    stroke="#263B50"
                    strokeOpacity="0.12"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Active Planned Day Routes */}
              {vehicleSims.map((sim) => {
                const pathD = segmentsToSvgPath(sim.routeSegmentsOutbound);
                if (!pathD) return null;
                const isSelectedVeh =
                  selected.kind === 'vehicle' &&
                  selected.vehicleName === sim.dispatch.vehicleName;
                const strokeColor =
                  sim.vehicleType === 'cold_van'
                    ? '#00AFA0'
                    : sim.vehicleType === 'pickup'
                      ? '#FF9B45'
                      : sim.vehicleType === 'boat'
                        ? '#239B75'
                        : '#263B50';

                return (
                  <g key={`active-route-${sim.id}`}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSelectedVeh ? 4.5 : 3}
                      strokeOpacity={isSelectedVeh ? 0.95 : 0.7}
                      strokeDasharray={
                        sim.vehicleType === 'cold_van'
                          ? '7 5'
                          : sim.vehicleType === 'boat'
                            ? '3 5'
                            : undefined
                      }
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* Bridge Cold-Box Handoff Checkpoint */}
              {layout.hasClosure && layout.bridgeHandoffPos && coldVanAlloc && (
                <g transform={`translate(${layout.bridgeHandoffPos.x}, ${layout.bridgeHandoffPos.y})`}>
                  <rect
                    x="-54"
                    y="-16"
                    width="108"
                    height="24"
                    rx="7"
                    fill="#E6FAF8"
                    stroke="#00AFA0"
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="-1"
                    textAnchor="middle"
                    fill="#007B70"
                    fontSize="9.5"
                    fontWeight="800"
                  >
                    Cold-Box Handoff
                  </text>
                </g>
              )}

              {/* Red Road Closure Marker + Barrier Illustration */}
              {layout.hasClosure && layout.bridgeBarrierPos && plan.transport.roadRestrictions[0] && (
                <g
                  transform={`translate(${layout.bridgeBarrierPos.x}, ${layout.bridgeBarrierPos.y})`}
                  onClick={() => setSelected({ kind: 'closure', index: 0 })}
                  className="cursor-pointer"
                >
                  <rect
                    x="-26"
                    y="-14"
                    width="52"
                    height="12"
                    rx="3"
                    fill="#FFFFFF"
                    stroke="#E65353"
                    strokeWidth="2"
                  />
                  <path
                    d="M -20 -14 L -12 -2 M -6 -14 L 2 -2 M 8 -14 L 16 -2"
                    stroke="#E65353"
                    strokeWidth="4"
                  />
                  <line x1="-18" y1="-2" x2="-18" y2="10" stroke="#172638" strokeWidth="3" />
                  <line x1="18" y1="-2" x2="18" y2="10" stroke="#172638" strokeWidth="3" />

                  <rect
                    x="-76"
                    y="-40"
                    width="152"
                    height="20"
                    rx="6"
                    fill="#FDECEC"
                    stroke="#E65353"
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="-27"
                    textAnchor="middle"
                    fill="#B42828"
                    fontSize="9.5"
                    fontWeight="800"
                  >
                    ROAD CLOSED · TRUCKS BLOCKED
                  </text>
                  <text
                    x="0"
                    y="23"
                    textAnchor="middle"
                    fill="#B42828"
                    fontSize="9.5"
                    fontWeight="700"
                  >
                    {plan.transport.roadRestrictions[0].location.slice(0, 26)} (
                    {plan.transport.roadRestrictions[0].sourceMessageId})
                  </text>
                </g>
              )}

              {/* Central Relief Supply Hub */}
              <g
                transform={`translate(${layout.hubPos.x}, ${layout.hubPos.y})`}
                onClick={() => setSelected({ kind: 'hub' })}
                className="cursor-pointer"
              >
                <rect
                  x="-54"
                  y="-42"
                  width="108"
                  height="84"
                  rx="14"
                  fill="#172638"
                  stroke={selected.kind === 'hub' ? '#00AFA0' : '#263B50'}
                  strokeWidth={selected.kind === 'hub' ? '3' : '2'}
                />
                <path
                  d="M -46 -42 L 0 -58 L 46 -42 Z"
                  fill="#00AFA0"
                  stroke="#172638"
                  strokeWidth="1.5"
                />
                <rect x="-32" y="14" width="14" height="12" rx="2" fill="#FF9B45" />
                <rect x="-14" y="14" width="14" height="12" rx="2" fill="#239B75" />
                <rect x="4" y="14" width="14" height="12" rx="2" fill="#00AFA0" />
                <rect x="22" y="14" width="10" height="12" rx="2" fill="#F3F6F9" />

                <text
                  x="0"
                  y="-16"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontWeight="800"
                  letterSpacing="0.8"
                >
                  SUPPLY HUB
                </text>
                <text
                  x="0"
                  y="0"
                  textAnchor="middle"
                  fill="#00AFA0"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {plan.transport.vehicleAllocations.length} Fleet Types
                </text>
              </g>

              {/* Relief Camp Destination Nodes */}
              {layout.camps.map((cn) => {
                const deliveryState = campDeliveryMap.get(cn.camp.campName);
                const isSelectedCamp =
                  selected.kind === 'camp' && selected.campName === cn.camp.campName;
                const fillBg = cn.isRestricted ? '#FFF6EC' : '#F3FBF8';
                const accentStroke = isSelectedCamp
                  ? '#172638'
                  : cn.isRestricted
                    ? '#FF9B45'
                    : '#239B75';
                const fillProgress =
                  deliveryState && deliveryState.plannedKgToday > 0
                    ? Math.min(
                        1,
                        deliveryState.simulatedDeliveredKg / deliveryState.plannedKgToday
                      )
                    : 0;

                return (
                  <g
                    key={`camp-node-${cn.camp.campName}`}
                    transform={`translate(${cn.pos.x}, ${cn.pos.y})`}
                    onClick={() => setSelected({ kind: 'camp', campName: cn.camp.campName })}
                    className="cursor-pointer"
                  >
                    {deliveryState?.recentlyArrived && !reducedMotion && (
                      <g pointerEvents="none">
                        <rect
                          x="-66"
                          y="-42"
                          width="184"
                          height="84"
                          rx="16"
                          fill="none"
                          stroke="#00AFA0"
                          strokeWidth="2.5"
                          strokeOpacity="0.85"
                        />
                        <circle cx="-64" cy="-34" r="4" fill="#00AFA0" />
                        <circle cx="116" cy="-34" r="3.5" fill="#239B75" />
                        <circle cx="120" cy="24" r="3.5" fill="#FF9B45" />
                        <circle cx="-60" cy="28" r="3" fill="#263B50" />
                      </g>
                    )}

                    <rect
                      x="-54"
                      y="-34"
                      width="160"
                      height="68"
                      rx="12"
                      fill={fillBg}
                      stroke={accentStroke}
                      strokeWidth={isSelectedCamp ? '2.5' : '1.75'}
                    />

                    <path
                      d="M -38 4 L -26 -14 L -14 4 Z"
                      fill={cn.isRestricted ? '#FF9B45' : '#239B75'}
                      stroke={accentStroke}
                      strokeWidth="1.5"
                    />

                    <text
                      x="-6"
                      y="-13"
                      fill="#172638"
                      fontSize="11"
                      fontWeight="800"
                    >
                      {cn.camp.campName.length > 16
                        ? `${cn.camp.campName.slice(0, 15)}…`
                        : cn.camp.campName}
                    </text>

                    <text
                      x="-6"
                      y="3"
                      fill="#263B50"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {cn.camp.allocatedPeople}/{cn.camp.capacity} ppl ·{' '}
                      {cn.dailyFoodKg.toLocaleString()}kg/d
                    </text>

                    <rect
                      x="-42"
                      y="16"
                      width="136"
                      height="6"
                      rx="3"
                      fill="#172638"
                      fillOpacity="0.12"
                    />
                    <rect
                      x="-42"
                      y="16"
                      width={Math.max(0, Math.round(136 * fillProgress))}
                      height="6"
                      rx="3"
                      fill={cn.isRestricted ? '#FF9B45' : '#239B75'}
                    />
                  </g>
                );
              })}

              {/* Animated Vehicles Moving Along Planned Routes */}
              {hasActiveDispatchesToday ? (
                vehicleSims.map((sim) => {
                  const frame = evaluateVehicleAtSimTime(sim, simProgress, layout.hubPos);
                  const isSelectedVeh =
                    selected.kind === 'vehicle' &&
                    selected.vehicleName === sim.dispatch.vehicleName;
                  const coldError =
                    sim.vehicleType === 'cold_van' && !plan.transport.coldChainCompliant;

                  return (
                    <g
                      key={`veh-${sim.id}`}
                      transform={`translate(${frame.pos.x}, ${frame.pos.y})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected({ kind: 'vehicle', vehicleName: sim.dispatch.vehicleName });
                      }}
                      className="cursor-pointer"
                    >
                      {isSelectedVeh && (
                        <circle
                          cx="0"
                          cy="0"
                          r="26"
                          fill="#00AFA0"
                          fillOpacity="0.12"
                          stroke="#172638"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}

                      <g transform={frame.facingLeft ? 'scale(-1, 1)' : undefined}>
                        {sim.vehicleType === 'truck' && (
                          <g>
                            <rect
                              x="-22"
                              y="-14"
                              width="28"
                              height="18"
                              rx="3"
                              fill="#263B50"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            <path d="M 6 -10 L 18 -10 L 22 -2 L 22 4 L 6 4 Z" fill="#172638" />
                            <rect x="10" y="-7" width="7" height="5" rx="1" fill="#F3F6F9" />
                            <circle cx="-13" cy="6" r="4" fill="#172638" />
                            <circle cx="14" cy="6" r="4" fill="#172638" />
                          </g>
                        )}

                        {sim.vehicleType === 'pickup' && (
                          <g>
                            <rect
                              x="-20"
                              y="-8"
                              width="18"
                              height="11"
                              rx="2"
                              fill="#FF9B45"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            <path
                              d="M -2 -13 L 11 -13 L 19 -4 L 19 3 L -2 3 Z"
                              fill="#FFB978"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            <rect x="2" y="-10" width="8" height="5" rx="1" fill="#FFFFFF" />
                            <circle cx="-11" cy="6" r="4.5" fill="#172638" />
                            <circle cx="11" cy="6" r="4.5" fill="#172638" />
                          </g>
                        )}

                        {sim.vehicleType === 'cold_van' && (
                          <g>
                            <rect
                              x="-14"
                              y="-18"
                              width="14"
                              height="5"
                              rx="1.5"
                              fill={coldError ? '#E65353' : '#239B75'}
                              stroke="#172638"
                              strokeWidth="1.2"
                            />
                            <path
                              d="M -21 -13 L 10 -13 L 20 -4 L 20 4 L -21 4 Z"
                              fill="#00AFA0"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            <rect x="7" y="-9" width="7" height="5" rx="1" fill="#FFFFFF" />
                            <rect x="-13" y="-8" width="12" height="7" rx="1.5" fill="#FFFFFF" />
                            <line
                              x1="-7"
                              y1="-7"
                              x2="-7"
                              y2="-2"
                              stroke={coldError ? '#E65353' : '#17684E'}
                              strokeWidth="2"
                            />
                            <line
                              x1="-9.5"
                              y1="-4.5"
                              x2="-4.5"
                              y2="-4.5"
                              stroke={coldError ? '#E65353' : '#17684E'}
                              strokeWidth="2"
                            />
                            <circle cx="-12" cy="6" r="4" fill="#172638" />
                            <circle cx="12" cy="6" r="4" fill="#172638" />
                          </g>
                        )}

                        {sim.vehicleType === 'boat' && (
                          <g>
                            {/* Water wake */}
                            <path
                              d="M -24 7 Q -12 10 0 7 Q 12 10 24 7"
                              fill="none"
                              stroke="#00AFA0"
                              strokeWidth="2"
                            />
                            {/* Hull */}
                            <path
                              d="M -20 -2 L 16 -2 L 24 5 L -16 5 Z"
                              fill="#239B75"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            {/* Cabin & cargo */}
                            <rect
                              x="-10"
                              y="-10"
                              width="16"
                              height="8"
                              rx="2"
                              fill="#FFFFFF"
                              stroke="#172638"
                              strokeWidth="1.5"
                            />
                          </g>
                        )}

                        {sim.vehicleType === 'other' && (
                          <g>
                            <rect
                              x="-18"
                              y="-11"
                              width="36"
                              height="15"
                              rx="4"
                              fill="#00AFA0"
                              stroke="#172638"
                              strokeWidth="1.75"
                            />
                            <circle cx="-10" cy="6" r="4" fill="#172638" />
                            <circle cx="10" cy="6" r="4" fill="#172638" />
                          </g>
                        )}
                      </g>

                      {/* Floating Grounded Vehicle Identifier + Cargo Tag */}
                      <g transform="translate(0, -29)">
                        <rect
                          x="-56"
                          y="-14"
                          width="112"
                          height="18"
                          rx="6"
                          fill={isSelectedVeh ? '#172638' : '#FFFFFF'}
                          stroke={isSelectedVeh ? '#00AFA0' : '#172638'}
                          strokeOpacity="0.55"
                          strokeWidth="1.2"
                        />
                        <text
                          x="0"
                          y="-2"
                          textAnchor="middle"
                          fill={isSelectedVeh ? '#00AFA0' : '#172638'}
                          fontSize="9"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {sim.dispatch.vehicleName.slice(0, 10)} · {sim.dispatch.cargoKgToday}kg (T
                          {frame.currentTrip}/{frame.totalTripsToday})
                        </text>
                      </g>
                    </g>
                  );
                })
              ) : (
                <g transform={`translate(${layout.hubPos.x}, ${layout.hubPos.y + 78})`}>
                  <rect
                    x="-74"
                    y="-18"
                    width="148"
                    height="36"
                    rx="10"
                    fill="#F3F6F9"
                    stroke="#172638"
                    strokeOpacity="0.25"
                  />
                  <text
                    x="0"
                    y="-3"
                    textAnchor="middle"
                    fill="#172638"
                    fontSize="9.5"
                    fontWeight="800"
                  >
                    Fleet on Hub Standby
                  </text>
                  <text
                    x="0"
                    y="10"
                    textAnchor="middle"
                    fill="#263B50"
                    fontSize="9"
                    fontWeight="600"
                  >
                    Sustained by prior delivery
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Cold-Chain Visual Indicator + Simulated Arrival Feed */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                plan.transport.coldChainCompliant
                  ? 'bg-[#FFFFFF] border-[#00AFA0]/40'
                  : 'bg-[#E65353]/10 border-[#E65353]/35'
              }`}
            >
              <div className="space-y-1">
                <div
                  className={`font-bold flex items-center gap-1.5 ${
                    plan.transport.coldChainCompliant ? 'text-[#007B70]' : 'text-[#B42828]'
                  }`}
                >
                  <Snowflake
                    className={`w-4 h-4 ${
                      isPlaying && coldVanSim && !reducedMotion ? 'animate-spin' : ''
                    }`}
                    style={
                      isPlaying && coldVanSim && !reducedMotion
                        ? { animationDuration: '6s' }
                        : undefined
                    }
                  />
                  <span>
                    Medical Cold-Chain:{' '}
                    {plan.transport.coldChainCompliant
                      ? 'Powered Cold Box + Generator Validated'
                      : 'Warning — Non-Compliant Fleet'}
                  </span>
                </div>
                <p className="text-[11px] text-[#263B50] leading-relaxed">
                  {plan.transport.coldChainCompliant
                    ? `${coldVanAlloc?.vehicleName || 'Cold-chain van'} carries vaccines & insulin (${plan.medical.medicinePacksRequired} packs). No synthetic temperature telemetry claimed.`
                    : plan.transport.coldChainNote}
                </p>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-[11px] font-bold text-[#172638]">
                  {coldVanFrame
                    ? `${coldVanFrame.progressPct}% Route`
                    : plan.transport.coldChainCompliant
                      ? 'Day 01 Run'
                      : 'Blocked'}
                </div>
                <div className="inline-flex items-center gap-1 text-[10px] text-[#239B75] mt-0.5">
                  <Zap className="w-3 h-3" />
                  <span>{plan.transport.coldChainCompliant ? 'Gen Active' : 'No Gen'}</span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#172638]">
                  Simulated Delivery Arrivals (Plan Preview)
                </span>
                <span className="font-mono text-[11px] text-[#263B50] tabular-nums">
                  {arrivalsReached.length} event{arrivalsReached.length === 1 ? '' : 's'}
                </span>
              </div>
              {arrivalsReached.length === 0 ? (
                <div className="text-[11px] text-[#263B50]">
                  {hasActiveDispatchesToday
                    ? 'Vehicles are en route in simulation — arrivals appear as each planned stop is reached.'
                    : 'No simulated arrivals on this standby day (existing camp rations sustain distribution).'}
                </div>
              ) : (
                <div className="space-y-1 max-h-16 overflow-y-auto pr-1">
                  {arrivalsReached.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-[#17684E] font-semibold truncate">
                        Simulated Arrival: {ev.campName} ({ev.cargoCategory})
                      </span>
                      <span className="font-mono font-bold text-[#172638] tabular-nums shrink-0">
                        ~{ev.cargoKgShare} kg
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Clickable Day Fleet Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-[#263B50] mr-1">
              Click vehicle to inspect:
            </span>
            {(hasActiveDispatchesToday
              ? activeDay.vehicleDeliveries.map((vd) => ({
                  name: vd.vehicleName,
                  label: `${vd.vehicleName} (${vd.tripsToday}× · ${vd.cargoKgToday} kg)`,
                  active: true,
                }))
              : plan.transport.vehicleAllocations.map((va) => ({
                  name: va.vehicleName,
                  label: `${va.vehicleName} (Standby)`,
                  active: false,
                }))
            ).map((item) => {
              const isSel =
                selected.kind === 'vehicle' && selected.vehicleName === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSelected({ kind: 'vehicle', vehicleName: item.name })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                    isSel
                      ? 'bg-[#172638] text-[#00AFA0] border-[#172638]'
                      : 'bg-[#FFFFFF] hover:bg-[#E7EEF5] text-[#172638] border-[#172638]/15'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Vehicle Detail Panel / Node Inspector (4 cols) */}
        <aside className="xl:col-span-4 bg-[#F3F6F9] border border-[#172638]/12 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          {selected.kind === 'vehicle' && (inspectedDispatch || inspectedAllocation) ? (
            <VehicleDetailPanel
              dispatch={inspectedDispatch}
              allocation={inspectedAllocation}
              dayNumber={activeDay.dayNumber}
              dateLabel={activeDay.dateLabel}
              simProgress={simProgress}
              coldChainCompliant={plan.transport.coldChainCompliant}
              roadRestrictions={plan.transport.roadRestrictions}
              sim={
                vehicleSims.find((s) => s.dispatch.vehicleName === selected.vehicleName) ?? null
              }
              hubPos={layout.hubPos}
            />
          ) : selected.kind === 'camp' && inspectedCamp ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#172638]/10">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#239B75]">
                    Destination Camp
                  </div>
                  <h3 className="text-base font-extrabold text-[#172638] mt-0.5">
                    {inspectedCamp.camp.campName}
                  </h3>
                </div>
                <MapPin className="w-5 h-5 text-[#239B75] shrink-0" />
              </div>

              <div className="space-y-2 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Occupancy</span>
                  <span className="font-bold">
                    {inspectedCamp.camp.allocatedPeople} / {inspectedCamp.camp.capacity} (
                    {inspectedCamp.camp.utilizationPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Daily Ration Target</span>
                  <span className="font-bold text-[#239B75]">
                    {inspectedCamp.dailyFoodKg.toLocaleString()} kg/day
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Simulated Delivered Today</span>
                  <span className="font-bold text-[#007B70]">
                    {(
                      campDeliveryMap.get(inspectedCamp.camp.campName)?.simulatedDeliveredKg ?? 0
                    ).toLocaleString()}{' '}
                    /{' '}
                    {(
                      campDeliveryMap.get(inspectedCamp.camp.campName)?.plannedKgToday ?? 0
                    ).toLocaleString()}{' '}
                    kg
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Source Message</span>
                  <span>{inspectedCamp.camp.sourceMessageId}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 text-[#263B50]">
                <span className="font-bold text-[#172638]">Route Access: </span>
                {inspectedCamp.isRestricted
                  ? inspectedCamp.camp.accessRestriction ||
                    'Restricted corridor — served via 4×4 flood bypass'
                  : 'Accessible to heavy trucks and cold-chain vans'}
              </div>
            </div>
          ) : selected.kind === 'closure' && inspectedClosure ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E65353]/25">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#B42828]">
                    Road Closure Restriction
                  </div>
                  <h3 className="text-base font-extrabold text-[#B42828] mt-0.5">
                    {inspectedClosure.location}
                  </h3>
                </div>
                <AlertOctagon className="w-5 h-5 text-[#E65353] shrink-0" />
              </div>

              <p className="text-[#172638] leading-relaxed">{inspectedClosure.restriction}</p>

              <div className="p-3 rounded-xl bg-[#E65353]/10 border border-[#E65353]/30 text-[#B42828] space-y-1">
                <div className="font-bold">Mandatory Route Rule</div>
                <div>
                  Heavy trucks must stop before the closed corridor ({inspectedClosure.sourceMessageId}).
                  Only planned 4×4 bypass vehicles serve restricted camp(s).
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#172638]/10">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
                    Staging Dispatch Hub
                  </div>
                  <h3 className="text-base font-extrabold text-[#172638] mt-0.5">
                    Central Relief Staging Depot
                  </h3>
                </div>
                <Truck className="w-5 h-5 text-[#007B70] shrink-0" />
              </div>
              <p className="text-[#263B50] leading-relaxed">
                Click any animated vehicle on the canvas or in the fleet bar below the map to inspect
                its calculated load, capacity utilization, trip schedule, and special handling rules.
              </p>
              <div className="space-y-2">
                {plan.transport.vehicleAllocations.map((va) => (
                  <button
                    key={va.vehicleName}
                    type="button"
                    onClick={() =>
                      setSelected({ kind: 'vehicle', vehicleName: va.vehicleName })
                    }
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/12 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="font-bold text-[#172638]">{va.vehicleName}</span>
                    <span className="font-mono font-bold text-[#007B70] tabular-nums">
                      {va.assignedTrips} trips · {va.assignedCargoKg.toLocaleString()} kg
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#172638]/10 text-[11px] text-[#263B50] flex items-start gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#C86414] shrink-0 mt-0.5" />
            <span>
              All metrics come from the deterministic planning engine. Schematic map does not
              fabricate GPS coordinates or live telemetry.
            </span>
          </div>
        </aside>
      </div>
    </section>
  );
}

/* ============================================================================
 * Dedicated Vehicle Detail Panel Component
 * ============================================================================ */
function VehicleDetailPanel({
  dispatch,
  allocation,
  dayNumber,
  dateLabel,
  simProgress,
  coldChainCompliant,
  roadRestrictions,
  sim,
  hubPos,
}: {
  dispatch: DayVehicleDispatch | null;
  allocation: VehicleAllocation | null;
  dayNumber: number;
  dateLabel: string;
  simProgress: number;
  coldChainCompliant: boolean;
  roadRestrictions: OperationalPlan['transport']['roadRestrictions'];
  sim: BuiltVehicleSim | null;
  hubPos: { x: number; y: number };
}) {
  const vehicleName = dispatch?.vehicleName ?? allocation?.vehicleName ?? 'Vehicle';
  const isCold =
    dispatch?.coldChainRequired ??
    Boolean(
      allocation?.capabilities.includes('cold_box') &&
        allocation?.capabilities.includes('generator')
    );
  const isBoat =
    allocation?.capabilities.includes('boat') ||
    /\b(boat|ferry|raft|watercraft)\b/i.test(vehicleName);
  const vType =
    sim?.vehicleType ??
    (isCold
      ? 'cold_van'
      : isBoat
        ? 'boat'
        : /pickup|4x4/i.test(vehicleName)
          ? 'pickup'
          : 'truck');

  const frame = sim ? evaluateVehicleAtSimTime(sim, simProgress, hubPos) : null;
  const capacityPerTrip = dispatch?.capacityKgPerTrip ?? allocation?.capacityKgPerTrip ?? 0;
  const cargoWeight = dispatch ? dispatch.cargoKgToday : allocation?.assignedCargoKg ?? 0;
  const tripsForDisplay = dispatch ? dispatch.tripsToday : allocation?.assignedTrips ?? 0;
  const maxAllowed = Math.max(0, tripsForDisplay * capacityPerTrip);
  const utilPct =
    dispatch?.capacityUtilizationTodayPct ??
    (maxAllowed > 0 ? Math.round((cargoWeight / maxAllowed) * 1000) / 10 : 0);
  const overCapacity = maxAllowed > 0 && cargoWeight > maxAllowed;

  const destinations =
    dispatch?.assignedCamps && dispatch.assignedCamps.length > 0
      ? dispatch.assignedCamps
      : allocation?.assignedCamps ?? [];

  const handlingList = dispatch?.specialHandling ?? [];
  const restrictionsList =
    dispatch?.roadRestrictionsApplied ??
    roadRestrictions.map((r) => `${r.location}: ${r.restriction} (${r.sourceMessageId})`);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#172638]/10">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
            {getVehicleTypeLabel(vType)}
          </div>
          <h3 className="text-lg font-extrabold text-[#172638] mt-0.5 flex items-center gap-2">
            <span>{vehicleName}</span>
            {dispatch?.vehicleId && (
              <span className="font-mono text-[11px] font-semibold text-[#263B50]">
                · {dispatch.vehicleId}
              </span>
            )}
          </h3>
          <div className="text-[11px] text-[#263B50] mt-0.5">
            {frame
              ? frame.phaseLabel
              : `On standby for Day ${String(dayNumber).padStart(2, '0')} (${dateLabel})`}
          </div>
        </div>
        {isCold ? (
          <Snowflake className="w-5 h-5 text-[#00AFA0] shrink-0" />
        ) : (
          <Truck className="w-5 h-5 text-[#172638] shrink-0" />
        )}
      </div>

      {/* Capacity Utilization Bar */}
      <div className="p-3 rounded-xl bg-[#FFFFFF] border border-[#172638]/12 space-y-1.5">
        <div className="flex items-center justify-between font-mono tabular-nums">
          <span className="font-sans font-semibold text-[#263B50]">Capacity Utilization</span>
          <span
            className={`font-extrabold ${
              overCapacity ? 'text-[#B42828]' : 'text-[#239B75]'
            }`}
          >
            {utilPct}% {overCapacity ? '(OVER CAPACITY)' : '(Compliant)'}
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[#F3F6F9] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              overCapacity ? 'bg-[#E65353]' : utilPct > 90 ? 'bg-[#FF9B45]' : 'bg-[#239B75]'
            }`}
            style={{ width: `${Math.min(100, utilPct)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] font-mono text-[#263B50] tabular-nums">
          <span>
            {dispatch ? 'Today Load' : '5-Day Load'}: {cargoWeight.toLocaleString()} kg
          </span>
          <span>Max Cap: {capacityPerTrip.toLocaleString()} kg/trip</span>
        </div>
      </div>

      {/* Exact Calculated Vehicle Metrics */}
      <div className="space-y-2 font-mono tabular-nums">
        <div className="flex justify-between gap-3">
          <span className="font-sans text-[#263B50]">Cargo</span>
          <span className="font-sans font-bold text-right text-[#172638]">
            {dispatch?.cargoCategory || allocation?.cargoDescription || 'Relief Cargo'}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="font-sans text-[#263B50]">Assigned Destinations</span>
          <span className="font-sans font-bold text-right text-[#172638]">
            {destinations.length > 0 ? destinations.join(', ') : 'None'}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="font-sans text-[#263B50]">Assigned Trips</span>
          <span className="font-bold text-[#172638]">
            {dispatch
              ? `${dispatch.tripsToday} today (${dispatch.tripRangeLabel || `${allocation?.assignedTrips} total`})`
              : `0 today (${allocation?.assignedTrips ?? 0} total 5-day)`}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="font-sans text-[#263B50]">5-Day Total Cargo</span>
          <span className="font-bold">
            {(allocation?.assignedCargoKg ?? cargoWeight).toLocaleString()} kg (
            {allocation?.capacityUtilizationPct ?? utilPct}%)
          </span>
        </div>
      </div>

      {/* Cold-Chain Requirement Block */}
      {isCold && (
        <div
          className={`p-3 rounded-xl border space-y-1 ${
            coldChainCompliant
              ? 'bg-[#00AFA0]/10 border-[#00AFA0]/35 text-[#007B70]'
              : 'bg-[#E65353]/12 border-[#E65353]/35 text-[#B42828]'
          }`}
        >
          <div className="font-bold flex items-center gap-1.5">
            {coldChainCompliant ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>Cold-Chain Requirement</span>
          </div>
          <div className="text-[11px] leading-relaxed">
            {coldChainCompliant
              ? 'Powered cold box + onboard generator active for vaccines & insulin throughout entire run.'
              : 'Cold-chain requirement failed validation — missing generator or powered cold box.'}
          </div>
        </div>
      )}

      {/* Road Restrictions & Special Handling */}
      {restrictionsList.length > 0 && (
        <div className="p-3 rounded-xl bg-[#FF9B45]/12 border border-[#FF9B45]/35 space-y-1">
          <div className="font-bold text-[#9A4A05]">Road Restrictions</div>
          {restrictionsList.map((r, idx) => (
            <div key={idx} className="text-[11px] text-[#9A4A05]">
              · {r}
            </div>
          ))}
        </div>
      )}

      {handlingList.length > 0 && (
        <div className="space-y-1">
          <div className="font-bold text-[#172638]">Special Handling Requirements</div>
          {handlingList.map((h, idx) => (
            <div key={idx} className="text-[11px] text-[#263B50]">
              · {h}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
