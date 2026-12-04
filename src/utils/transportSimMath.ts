import type {
  CampAllocation,
  DayPlan,
  DayVehicleDispatch,
  OperationalPlan,
  VehicleAllocation,
} from '../types/relief';

export interface Point2D {
  x: number;
  y: number;
}

export interface CampNodeLayout {
  camp: CampAllocation;
  pos: Point2D;
  isRestricted: boolean;
  dailyFoodKg: number;
}

export interface RouteSegment {
  from: Point2D;
  cp1: Point2D;
  cp2: Point2D;
  to: Point2D;
}

export interface BuiltVehicleSim {
  id: string;
  dispatch: DayVehicleDispatch;
  allocation: VehicleAllocation | undefined;
  vehicleType: 'truck' | 'pickup' | 'cold_van' | 'boat' | 'other';
  routeSegmentsOutbound: RouteSegment[];
  routeSegmentsReturn: RouteSegment[];
  targetCamps: string[];
  /** Fractional [0..1] progress checkpoints within a single trip where each target camp is reached */
  campArrivalThresholds: Array<{ campName: string; tripIndex: number; simThreshold: number }>;
  staggerOffset: number;
}

export interface TopologyLayout {
  width: number;
  height: number;
  hubPos: Point2D;
  camps: CampNodeLayout[];
  hasClosure: boolean;
  bridgeBarrierPos: Point2D | null;
  bridgeHandoffPos: Point2D | null;
  bypassWaypoints: Point2D[];
  restrictedCampNames: string[];
  openCampNames: string[];
}

export function cubicBezierPoint(seg: RouteSegment, t: number): Point2D {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * seg.from.x + 3 * uu * t * seg.cp1.x + 3 * u * tt * seg.cp2.x + ttt * seg.to.x,
    y: uuu * seg.from.y + 3 * uu * t * seg.cp1.y + 3 * u * tt * seg.cp2.y + ttt * seg.to.y,
  };
}

export function cubicBezierTangent(seg: RouteSegment, t: number): Point2D {
  const u = 1 - t;
  const dx =
    3 * u * u * (seg.cp1.x - seg.from.x) +
    6 * u * t * (seg.cp2.x - seg.cp1.x) +
    3 * t * t * (seg.to.x - seg.cp2.x);
  const dy =
    3 * u * u * (seg.cp1.y - seg.from.y) +
    6 * u * t * (seg.cp2.y - seg.cp1.y) +
    3 * t * t * (seg.to.y - seg.cp2.y);
  return { x: dx, y: dy };
}

export function segmentToSvgPath(seg: RouteSegment): string {
  return `M ${seg.from.x.toFixed(1)} ${seg.from.y.toFixed(1)} C ${seg.cp1.x.toFixed(
    1
  )} ${seg.cp1.y.toFixed(1)}, ${seg.cp2.x.toFixed(1)} ${seg.cp2.y.toFixed(
    1
  )}, ${seg.to.x.toFixed(1)} ${seg.to.y.toFixed(1)}`;
}

export function segmentsToSvgPath(segs: RouteSegment[]): string {
  if (segs.length === 0) return '';
  return segs
    .map((s, idx) =>
      idx === 0
        ? segmentToSvgPath(s)
        : `C ${s.cp1.x.toFixed(1)} ${s.cp1.y.toFixed(1)}, ${s.cp2.x.toFixed(
            1
          )} ${s.cp2.y.toFixed(1)}, ${s.to.x.toFixed(1)} ${s.to.y.toFixed(1)}`
    )
    .join(' ');
}

function makeSmoothSegment(from: Point2D, to: Point2D, arcOffsetY = 0): RouteSegment {
  const dx = to.x - from.x;
  return {
    from,
    cp1: { x: from.x + dx * 0.38, y: from.y + arcOffsetY },
    cp2: { x: from.x + dx * 0.65, y: to.y + arcOffsetY },
    to,
  };
}

function reverseSegment(seg: RouteSegment): RouteSegment {
  return {
    from: seg.to,
    cp1: seg.cp2,
    cp2: seg.cp1,
    to: seg.from,
  };
}

export function computeTopologyLayout(
  plan: OperationalPlan,
  activeDay: DayPlan
): TopologyLayout {
  const width = 960;
  const height = 470;
  const hubPos: Point2D = { x: 132, y: 235 };

  const camps = plan.shelter.camps;
  const roadRestrictions = plan.transport.roadRestrictions;

  // Determine which camps are restricted based on roadRestrictions, camp.accessRestriction, or pickup-only assignment
  const pickupAlloc = plan.transport.vehicleAllocations.find(
    (v) => v.capabilities.includes('4x4') || /pickup/i.test(v.vehicleName)
  );
  const truckAlloc = plan.transport.vehicleAllocations.find(
    (v) =>
      /truck/i.test(v.vehicleName) &&
      !v.capabilities.includes('cold_box') &&
      !v.capabilities.includes('4x4')
  );

  const isRestrictedCamp = (camp: CampAllocation): boolean => {
    const campLower = camp.campName.toLowerCase();
    const matchesRoad = roadRestrictions.some((rr) => {
      const loc = rr.location.toLowerCase();
      return campLower.includes(loc) || loc.includes(campLower);
    });
    const hasAccessRestriction = Boolean(camp.accessRestriction);
    const assignedOnlyToPickup =
      Boolean(pickupAlloc?.assignedCamps.includes(camp.campName)) &&
      !truckAlloc?.assignedCamps.includes(camp.campName) &&
      roadRestrictions.length > 0;
    return matchesRoad || hasAccessRestriction || assignedOnlyToPickup;
  };

  // Sort layout gently so open camps stay on upper/middle corridors and restricted camps anchor near the flood/bypass lane
  const restrictedCampsRaw = camps.filter(isRestrictedCamp);
  const openCampsRaw = camps.filter((c) => !isRestrictedCamp(c));
  const orderedCamps = [...openCampsRaw, ...restrictedCampsRaw];

  const topPad = 86;
  const bottomPad = roadRestrictions.length > 0 ? 355 : 385;
  const usableHeight = Math.max(120, bottomPad - topPad);

  const campLayouts: CampNodeLayout[] = orderedCamps.map((camp, idx) => {
    const t = orderedCamps.length === 1 ? 0.5 : idx / (orderedCamps.length - 1);
    const y = topPad + t * usableHeight;
    const restricted = isRestrictedCamp(camp);
    const x = restricted ? 790 : 750;
    const share = activeDay.foodDispatch.campShares.find((s) => s.campName === camp.campName);
    return {
      camp,
      pos: { x, y },
      isRestricted: restricted,
      dailyFoodKg: share?.kg ?? 0,
    };
  });

  const hasClosure = roadRestrictions.length > 0;
  const firstRestricted = campLayouts.find((c) => c.isRestricted);
  const closureY = firstRestricted ? firstRestricted.pos.y : 350;

  const bridgeBarrierPos: Point2D | null = hasClosure
    ? { x: 515, y: closureY }
    : null;
  const bridgeHandoffPos: Point2D | null = hasClosure
    ? { x: 448, y: closureY - 26 }
    : null;

  const bypassWaypoints: Point2D[] = hasClosure
    ? [
        { x: hubPos.x + 48, y: hubPos.y + 24 },
        { x: 350, y: 418 },
        { x: 640, y: 418 },
      ]
    : [];

  return {
    width,
    height,
    hubPos,
    camps: campLayouts,
    hasClosure,
    bridgeBarrierPos,
    bridgeHandoffPos,
    bypassWaypoints,
    restrictedCampNames: restrictedCampsRaw.map((c) => c.campName),
    openCampNames: openCampsRaw.map((c) => c.campName),
  };
}

export function resolveVehicleType(
  dispatch: DayVehicleDispatch,
  alloc?: VehicleAllocation
): 'truck' | 'pickup' | 'cold_van' | 'boat' | 'other' {
  if (dispatch.vehicleType) return dispatch.vehicleType;
  const caps = alloc?.capabilities ?? dispatch.capabilities ?? [];
  if (caps.includes('cold_box') || /cold|van/i.test(dispatch.vehicleName)) return 'cold_van';
  if (caps.includes('boat') || /\b(boat|ferry|raft|watercraft)\b/i.test(dispatch.vehicleName)) {
    return 'boat';
  }
  if (caps.includes('4x4') || /pickup|4x4/i.test(dispatch.vehicleName)) return 'pickup';
  if (/truck/i.test(dispatch.vehicleName)) return 'truck';
  return 'other';
}

export function buildVehicleSimulations(
  plan: OperationalPlan,
  activeDay: DayPlan,
  layout: TopologyLayout
): BuiltVehicleSim[] {
  const dispatches = activeDay.vehicleDeliveries;
  if (dispatches.length === 0) return [];

  return dispatches.map((dispatch, idx) => {
    const alloc = plan.transport.vehicleAllocations.find(
      (a) => a.vehicleName === dispatch.vehicleName
    );
    const vehicleType = resolveVehicleType(dispatch, alloc);
    const assignedCampNames =
      dispatch.assignedCamps && dispatch.assignedCamps.length > 0
        ? dispatch.assignedCamps
        : alloc?.assignedCamps ?? [];

    const targetCampNodes = layout.camps.filter((c) =>
      assignedCampNames.includes(c.camp.campName)
    );

    const startPoint: Point2D = {
      x: layout.hubPos.x + 46,
      y:
        layout.hubPos.y +
        (vehicleType === 'truck' ? -14 : vehicleType === 'cold_van' ? 4 : 18),
    };

    const routeSegmentsOutbound: RouteSegment[] = [];
    const targetOrder: string[] = [];

    if (vehicleType === 'pickup' && layout.hasClosure && targetCampNodes.some((c) => c.isRestricted)) {
      // Follow safe Flood Bypass Route around the closed bridge
      const firstRestricted = targetCampNodes.find((c) => c.isRestricted) ?? targetCampNodes[0];
      const wp1: Point2D = { x: 325, y: 414 };
      const wp2: Point2D = { x: 635, y: 414 };
      const campEntry: Point2D = { x: firstRestricted.pos.x - 52, y: firstRestricted.pos.y + 10 };

      routeSegmentsOutbound.push({
        from: startPoint,
        cp1: { x: startPoint.x + 55, y: startPoint.y + 95 },
        cp2: { x: wp1.x - 85, y: wp1.y },
        to: wp1,
      });
      routeSegmentsOutbound.push(makeSmoothSegment(wp1, wp2, 12));
      routeSegmentsOutbound.push({
        from: wp2,
        cp1: { x: wp2.x + 65, y: wp2.y - 10 },
        cp2: { x: campEntry.x - 45, y: campEntry.y + 22 },
        to: campEntry,
      });
      targetOrder.push(firstRestricted.camp.campName);

      // Any additional camps assigned to pickup
      const remaining = targetCampNodes.filter(
        (c) => c.camp.campName !== firstRestricted.camp.campName
      );
      let prev = campEntry;
      for (const rc of remaining) {
        const nextPt: Point2D = { x: rc.pos.x - 52, y: rc.pos.y + 8 };
        routeSegmentsOutbound.push(makeSmoothSegment(prev, nextPt, 0));
        targetOrder.push(rc.camp.campName);
        prev = nextPt;
      }
    } else if (vehicleType === 'boat') {
      // Flood-water boat corridor to assigned camps
      let prev = startPoint;
      const boatTargets =
        targetCampNodes.length > 0 ? targetCampNodes : layout.camps.filter((c) => c.isRestricted);
      for (let i = 0; i < boatTargets.length; i++) {
        const cn = boatTargets[i];
        const entry: Point2D = { x: cn.pos.x - 52, y: cn.pos.y + 16 };
        routeSegmentsOutbound.push(makeSmoothSegment(prev, entry, i === 0 ? 34 : 14));
        targetOrder.push(cn.camp.campName);
        prev = entry;
      }
    } else if (vehicleType === 'cold_van') {
      // Cold-chain medical van travels to open camps, and if closure exists, visits bridge handoff checkpoint
      let prev = startPoint;
      const orderedNodes = targetCampNodes.length > 0 ? targetCampNodes : layout.camps.filter((c) => !c.isRestricted);
      for (let i = 0; i < orderedNodes.length; i++) {
        const cn = orderedNodes[i];
        const entry: Point2D = { x: cn.pos.x - 52, y: cn.pos.y + 12 };
        routeSegmentsOutbound.push(makeSmoothSegment(prev, entry, i === 0 ? -18 : 10));
        targetOrder.push(cn.camp.campName);
        prev = entry;
      }
      if (layout.hasClosure && layout.bridgeHandoffPos) {
        routeSegmentsOutbound.push(
          makeSmoothSegment(prev, layout.bridgeHandoffPos, 18)
        );
        targetOrder.push('Bridge Cold-Box Handoff');
      }
    } else {
      // Heavy truck / general vehicle -> strictly open camps, never crossing closed road
      let prev = startPoint;
      const safeNodes =
        targetCampNodes.length > 0
          ? targetCampNodes.filter((c) => !c.isRestricted)
          : layout.camps.filter((c) => !c.isRestricted);
      for (let i = 0; i < safeNodes.length; i++) {
        const cn = safeNodes[i];
        const entry: Point2D = { x: cn.pos.x - 52, y: cn.pos.y - 8 };
        routeSegmentsOutbound.push(makeSmoothSegment(prev, entry, i === 0 ? -24 : 8));
        targetOrder.push(cn.camp.campName);
        prev = entry;
      }
    }

    const routeSegmentsReturn = routeSegmentsOutbound
      .slice()
      .reverse()
      .map(reverseSegment);

    const staggerOffset = idx * 0.045;
    const tripsToday = Math.max(1, dispatch.tripsToday);
    const activeWindow = Math.max(0.2, 1 - staggerOffset);
    const perTripSpan = activeWindow / tripsToday;

    const campArrivalThresholds: Array<{
      campName: string;
      tripIndex: number;
      simThreshold: number;
    }> = [];

    for (let tIdx = 0; tIdx < tripsToday; tIdx++) {
      const tripStart = staggerOffset + tIdx * perTripSpan;
      // Outbound occupies 0..0.58 of a single trip
      const outboundSpan = perTripSpan * 0.58;
      if (targetOrder.length > 0) {
        targetOrder.forEach((cName, cIdx) => {
          const frac = (cIdx + 1) / targetOrder.length;
          campArrivalThresholds.push({
            campName: cName,
            tripIndex: tIdx + 1,
            simThreshold: Math.min(0.99, tripStart + outboundSpan * frac),
          });
        });
      }
    }

    return {
      id: dispatch.vehicleId || `VEH-${idx + 1}`,
      dispatch,
      allocation: alloc,
      vehicleType,
      routeSegmentsOutbound,
      routeSegmentsReturn,
      targetCamps: targetOrder,
      campArrivalThresholds,
      staggerOffset,
    };
  });
}

export interface VehicleFrameState {
  pos: Point2D;
  facingLeft: boolean;
  phaseLabel: string;
  currentTrip: number;
  totalTripsToday: number;
  progressPct: number;
  arrivedCampsCount: number;
}

export function evaluateVehicleAtSimTime(
  sim: BuiltVehicleSim,
  simProgress: number,
  hubPos: Point2D
): VehicleFrameState {
  const totalTripsToday = Math.max(1, sim.dispatch.tripsToday);
  const startPt: Point2D =
    sim.routeSegmentsOutbound[0]?.from ?? { x: hubPos.x + 46, y: hubPos.y };

  if (sim.routeSegmentsOutbound.length === 0) {
    return {
      pos: startPt,
      facingLeft: false,
      phaseLabel: 'Standby at Hub',
      currentTrip: 1,
      totalTripsToday,
      progressPct: 0,
      arrivedCampsCount: 0,
    };
  }

  if (simProgress <= sim.staggerOffset) {
    return {
      pos: startPt,
      facingLeft: false,
      phaseLabel: 'Loading at Staging Hub',
      currentTrip: 1,
      totalTripsToday,
      progressPct: 0,
      arrivedCampsCount: 0,
    };
  }

  const activeWindow = Math.max(0.2, 1 - sim.staggerOffset);
  const localNorm = Math.min(1, (simProgress - sim.staggerOffset) / activeWindow);

  if (localNorm >= 0.995) {
    return {
      pos: startPt,
      facingLeft: false,
      phaseLabel: `Completed ${totalTripsToday} Planned Trip${totalTripsToday > 1 ? 's' : ''}`,
      currentTrip: totalTripsToday,
      totalTripsToday,
      progressPct: 100,
      arrivedCampsCount: sim.campArrivalThresholds.length,
    };
  }

  const rawTripFloat = localNorm * totalTripsToday;
  const currentTrip = Math.min(totalTripsToday, Math.floor(rawTripFloat) + 1);
  const tripFrac = rawTripFloat - Math.floor(rawTripFloat);

  const arrivedCampsCount = sim.campArrivalThresholds.filter(
    (c) => simProgress >= c.simThreshold
  ).length;

  // 0.00 -> 0.56: Outbound; 0.56 -> 0.64: Unloading dwell; 0.64 -> 1.00: Return
  if (tripFrac < 0.56) {
    const outNorm = tripFrac / 0.56;
    const segCount = sim.routeSegmentsOutbound.length;
    const segFloat = outNorm * segCount;
    const segIdx = Math.min(segCount - 1, Math.floor(segFloat));
    const segT = Math.min(1, Math.max(0, segFloat - segIdx));
    const seg = sim.routeSegmentsOutbound[segIdx];
    const pos = cubicBezierPoint(seg, segT);
    const tangent = cubicBezierTangent(seg, segT);
    const destName = sim.targetCamps[Math.min(segIdx, sim.targetCamps.length - 1)] ?? 'Camp';
    return {
      pos,
      facingLeft: tangent.x < -1,
      phaseLabel: `En Route → ${destName}`,
      currentTrip,
      totalTripsToday,
      progressPct: Math.round(localNorm * 100),
      arrivedCampsCount,
    };
  }

  if (tripFrac < 0.64) {
    const lastSeg = sim.routeSegmentsOutbound[sim.routeSegmentsOutbound.length - 1];
    const lastDest = sim.targetCamps[sim.targetCamps.length - 1] ?? 'Destination';
    return {
      pos: lastSeg.to,
      facingLeft: false,
      phaseLabel: `Simulated Unload · ${lastDest}`,
      currentTrip,
      totalTripsToday,
      progressPct: Math.round(localNorm * 100),
      arrivedCampsCount,
    };
  }

  const retNorm = (tripFrac - 0.64) / 0.36;
  const segCount = sim.routeSegmentsReturn.length;
  const segFloat = retNorm * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(segFloat));
  const segT = Math.min(1, Math.max(0, segFloat - segIdx));
  const seg = sim.routeSegmentsReturn[segIdx];
  const pos = cubicBezierPoint(seg, segT);
  const tangent = cubicBezierTangent(seg, segT);

  return {
    pos,
    facingLeft: tangent.x < 1,
    phaseLabel: 'Returning to Staging Hub',
    currentTrip,
    totalTripsToday,
    progressPct: Math.round(localNorm * 100),
    arrivedCampsCount,
  };
}
