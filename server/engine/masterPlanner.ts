import type {
  BudgetPlan,
  CoordinatorAction,
  CoordinatorActionStatus,
  DayPlan,
  DayVehicleDispatch,
  DecisionExplanation,
  ExtractedFact,
  FoodPlan,
  MedicalPlan,
  RawMessage,
  RejectedProposal,
  ShelterPlan,
  ShiftsPlan,
  TransportPlan,
  ValidationCheck,
} from '../../src/types/relief';
import { buildOperationDateLabels, parseDayNumberFromString } from '../planning/dateUtils';

export interface MasterPlannerContext {
  operationDays: number;
  operationWindow: string;
  shelter: ShelterPlan;
  food: FoodPlan;
  transport: TransportPlan;
  medical: MedicalPlan;
  budget: BudgetPlan;
  shifts: ShiftsPlan;
  validations: ValidationCheck[];
  acceptedFacts: ExtractedFact[];
  originalFacts?: ExtractedFact[];
  rawMessages?: RawMessage[];
  rejectedProposals?: RejectedProposal[];
}

function getMessageExcerpt(
  rawMessages: RawMessage[] | undefined,
  messageId: string,
  fallbackText: string
): string {
  const raw = rawMessages?.find((m) => m.id === messageId);
  if (!raw) return fallbackText;
  return raw.rawText.length > 260 ? `${raw.rawText.slice(0, 257)}...` : raw.rawText;
}

/**
 * Deterministically builds the Day 01..N master relief schedule from the 6 calculated modules.
 */
export function buildFiveDayMasterSchedule(ctx: MasterPlannerContext): DayPlan[] {
  const {
    operationDays,
    operationWindow,
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
  } = ctx;

  const dateLabels = buildOperationDateLabels(operationWindow, operationDays);
  const days: DayPlan[] = [];

  // Compute camp-level daily food share proportional to allocated people
  const totalAllocatedPeople = shelter.camps.reduce((s, c) => s + c.allocatedPeople, 0);
  const campDailyShares = shelter.camps.map((c, idx) => {
    if (idx === shelter.camps.length - 1) {
      const prevSum = shelter.camps
        .slice(0, -1)
        .reduce(
          (acc, prevC) =>
            acc +
            (totalAllocatedPeople > 0
              ? Math.round((food.dailyFoodKg * (prevC.allocatedPeople / totalAllocatedPeople)) * 10) / 10
              : 0),
          0
        );
      return {
        campName: c.campName,
        kg: Math.max(0, Math.round((food.dailyFoodKg - prevSum) * 10) / 10),
      };
    }
    return {
      campName: c.campName,
      kg:
        totalAllocatedPeople > 0
          ? Math.round((food.dailyFoodKg * (c.allocatedPeople / totalAllocatedPeople)) * 10) / 10
          : 0,
    };
  });

  // Pre-schedule trips across Day 01..N so total trips & cargo sum accurately
  const vehicleDayMap = new Map<number, DayVehicleDispatch[]>();
  for (let d = 1; d <= operationDays; d++) {
    vehicleDayMap.set(d, []);
  }

  for (let vaIdx = 0; vaIdx < transport.vehicleAllocations.length; vaIdx++) {
    const va = transport.vehicleAllocations[vaIdx];
    if (va.assignedTrips <= 0) continue;

    // Distribute trips evenly across operational days (heavy Day 1 start, spaced restock)
    const tripDayIndices: number[] = [];
    if (va.assignedTrips === 1) {
      tripDayIndices.push(1);
    } else if (va.assignedTrips <= operationDays) {
      const step = operationDays / va.assignedTrips;
      for (let t = 0; t < va.assignedTrips; t++) {
        const dayNum = Math.min(operationDays, Math.max(1, Math.floor(t * step) + 1));
        tripDayIndices.push(dayNum);
      }
    } else {
      for (let t = 0; t < va.assignedTrips; t++) {
        const dayNum = (t % operationDays) + 1;
        tripDayIndices.push(dayNum);
      }
    }

    const tripsPerDayCount = new Map<number, number>();
    for (const dNum of tripDayIndices) {
      tripsPerDayCount.set(dNum, (tripsPerDayCount.get(dNum) ?? 0) + 1);
    }

    let remainingCargo = va.assignedCargoKg;
    let tripCursor = 1;
    const activeDayNums = Array.from(tripsPerDayCount.keys()).sort((a, b) => a - b);

    const isColdVan =
      va.capabilities.includes('cold_box') && va.capabilities.includes('generator');
    const isBoat =
      !isColdVan &&
      (va.capabilities.includes('boat') ||
        /\b(boat|ferry|raft|watercraft)\b/i.test(va.vehicleName));
    const isPickup =
      !isBoat && (va.capabilities.includes('4x4') || /pickup/i.test(va.vehicleName));
    const isTruck = !isColdVan && !isBoat && !isPickup && /truck/i.test(va.vehicleName);
    const vehicleType: DayVehicleDispatch['vehicleType'] = isColdVan
      ? 'cold_van'
      : isBoat
        ? 'boat'
        : isPickup
          ? 'pickup'
          : isTruck
            ? 'truck'
            : 'other';
    const vehicleId = `VEH-${String(vaIdx + 1).padStart(2, '0')}-${
      isColdVan ? 'COLD' : isBoat ? 'BOAT' : isPickup ? '4X4' : isTruck ? 'TRK' : 'FLT'
    }`;

    activeDayNums.forEach((dNum, idx) => {
      const tripsToday = tripsPerDayCount.get(dNum) ?? 0;
      const isLastActiveDay = idx === activeDayNums.length - 1;
      const proportionalCargo = Math.round(
        (va.assignedCargoKg * (tripsToday / va.assignedTrips)) * 10
      ) / 10;
      const cargoKgToday = isLastActiveDay
        ? Math.max(0, Math.round(remainingCargo * 10) / 10)
        : Math.min(remainingCargo, proportionalCargo);
      remainingCargo = Math.max(0, remainingCargo - cargoKgToday);

      const tripStart = tripCursor;
      const tripEnd = tripCursor + tripsToday - 1;
      tripCursor += tripsToday;
      const tripRangeLabel =
        tripStart === tripEnd
          ? `Trip ${tripStart} of ${va.assignedTrips}`
          : `Trips ${tripStart}–${tripEnd} of ${va.assignedTrips}`;

      const maxTodayCapacity = tripsToday * va.capacityKgPerTrip;
      const capacityUtilizationTodayPct =
        maxTodayCapacity > 0
          ? Math.round((cargoKgToday / maxTodayCapacity) * 1000) / 10
          : 0;

      const hasRestrictions = transport.roadRestrictions.length > 0;
      const requiresBridgeHandoff = Boolean(isColdVan && hasRestrictions);

      const roadRestrictionsApplied = transport.roadRestrictions.map(
        (rr) => `${rr.location}: ${rr.restriction} (${rr.sourceMessageId})`
      );

      const specialHandling: string[] = [];
      if (isColdVan) {
        specialHandling.push('Continuous onboard generator + powered cold box required');
        if (hasRestrictions) {
          specialHandling.push('Bridge checkpoint handoff to 4x4 pickup for restricted camp(s)');
        }
      } else if (isPickup && hasRestrictions) {
        specialHandling.push('Authorized 4x4 flood-bypass vehicle for truck-restricted corridor');
      } else if (hasRestrictions) {
        specialHandling.push('Must halt before closed bridge/corridor; restricted to open camps');
      }
      specialHandling.push(`Max rated payload: ${va.capacityKgPerTrip.toLocaleString()} kg per trip`);

      const routeNote = isColdVan
        ? `Powered cold-box run to ${va.assignedCamps.join(', ')}${
            hasRestrictions
              ? ' (+ bridge checkpoint transfer to 4x4 pickup)'
              : ''
          }`
        : isPickup && hasRestrictions
          ? `Flood bypass route to ${va.assignedCamps.join(', ')} (pickup-only access)`
          : `Standard corridor to ${va.assignedCamps.join(', ')}`;

      const list = vehicleDayMap.get(dNum) || [];
      list.push({
        vehicleId,
        vehicleName: va.vehicleName,
        vehicleType,
        tripsToday,
        totalAllocatedTrips: va.assignedTrips,
        tripRangeLabel,
        cargoKgToday,
        capacityKgPerTrip: va.capacityKgPerTrip,
        capacityUtilizationTodayPct,
        assignedCamps: va.assignedCamps,
        capabilities: va.capabilities,
        cargoCategory: isColdVan
          ? 'Cold-Chain Medical'
          : isPickup && hasRestrictions
            ? 'Bypass Food Rations'
            : 'Bulk Food Rations',
        cargoSummary: isColdVan
          ? `Cold-chain vaccines, insulin & ${medical.medicinePacksRequired} med packs (${cargoKgToday} kg)`
          : `${cargoKgToday.toLocaleString()} kg food rations`,
        routeNote,
        estimatedCostToday: tripsToday * va.costPerTrip,
        coldChainRequired: isColdVan,
        coldChainCompliant: isColdVan ? transport.coldChainCompliant : undefined,
        requiresBridgeHandoff,
        roadRestrictionsApplied,
        specialHandling,
      });
      vehicleDayMap.set(dNum, list);
    });
  }

  let cumulativeFoodKg = 0;
  let cumulativeExpenseRs = 0;

  const nonFoodPoolFunds = budget.pools
    .filter((p) => p.poolKey !== 'food')
    .reduce((s, p) => s + p.allocatedLimit, 0);

  for (let i = 0; i < operationDays; i++) {
    const dayNumber = i + 1;
    const dateLabel = dateLabels[i] || `Day ${String(dayNumber).padStart(2, '0')}`;
    const dayOfMonth = parseDayNumberFromString(dateLabel);
    const dailyFoodEntry = food.dailyFoodSchedule[i];
    const dailyFoodKg = dailyFoodEntry ? dailyFoodEntry.dailyKg : food.dailyFoodKg;
    cumulativeFoodKg = Math.round((cumulativeFoodKg + dailyFoodKg) * 100) / 100;

    const foodCostToday = dailyFoodEntry
      ? dailyFoodEntry.dailyCost
      : Math.round(dailyFoodKg * food.rationPricePerKg);
    const vehicleDeliveries = vehicleDayMap.get(dayNumber) || [];
    const transportCostToday = vehicleDeliveries.reduce(
      (s, v) => s + v.estimatedCostToday,
      0
    );
    const beddingCostToday = dayNumber === 1 ? shelter.beddingTotalCost : 0;
    const medicalCostToday = dayNumber === 1 ? medical.totalMedicalCost : 0;

    const dailyExpenseRs =
      foodCostToday + transportCostToday + beddingCostToday + medicalCostToday;
    cumulativeExpenseRs += dailyExpenseRs;

    // Released food tranche funds available by this day + non-food pools
    let releasedFoodFunds = food.foodBudgetPool;
    if (food.tranches.length > 0) {
      let sumReleased = 0;
      for (const tr of food.tranches) {
        const trDay = parseDayNumberFromString(tr.releaseDate);
        if (trDay === null || dayOfMonth === null) {
          if (dayNumber === 1 || food.tranches.indexOf(tr) === 0) sumReleased += tr.amount;
        } else if (trDay <= dayOfMonth) {
          sumReleased += tr.amount;
        }
      }
      releasedFoodFunds = sumReleased;
    }
    const releasedFundsAvailableRs = releasedFoodFunds + nonFoodPoolFunds;

    const cumulativeFoodCost = dailyFoodEntry
      ? dailyFoodEntry.cumulativeCost
      : Math.round(cumulativeFoodKg * food.rationPricePerKg);

    const cashflowNote =
      food.foodBudgetPool > 0 && food.totalFoodCost > food.foodBudgetPool
        ? `Food pool deficit: cumulative cost exceeds total Rs ${food.foodBudgetPool.toLocaleString()} limit.`
        : food.tranches.length > 0
          ? cumulativeFoodCost <= releasedFoodFunds
            ? `Food cashflow solvent: Rs ${cumulativeFoodCost.toLocaleString()} cumulative spend <= Rs ${releasedFoodFunds.toLocaleString()} released by ${dateLabel}.`
            : `Pending next donor tranche: cumulative food spend Rs ${cumulativeFoodCost.toLocaleString()} vs Rs ${releasedFoodFunds.toLocaleString()} released so far.`
          : `Within total available pools (Rs ${budget.totalAvailableFunds.toLocaleString()}).`;

    const dayShiftEntries =
      shifts.fiveDayRoster[i]?.entries ?? shifts.dailySchedule;
    const morningEntries = dayShiftEntries.filter((e) =>
      /shift 1|morning/i.test(e.shiftName)
    );
    const eveningEntries = dayShiftEntries.filter((e) =>
      /shift 2|evening/i.test(e.shiftName)
    );

    const morningAssigned = morningEntries.reduce((s, e) => s + e.assignedVolunteers, 0);
    const morningReq = morningEntries.reduce((s, e) => s + e.requiredVolunteers, 0);
    const eveningAssigned = eveningEntries.reduce((s, e) => s + e.assignedVolunteers, 0);
    const eveningReq = eveningEntries.reduce((s, e) => s + e.requiredVolunteers, 0);

    const morningWindow = morningEntries[0]?.timeWindow || 'Morning Shift';
    const eveningWindow = eveningEntries[0]?.timeWindow || 'Evening Shift';

    const dayWarnings: string[] = [];
    if (shelter.unhousedPeople > 0) {
      dayWarnings.push(
        `Overflow shelter needed: ${shelter.unhousedPeople} people exceed camp capacity (${shelter.totalCampCapacity}).`
      );
    }
    if (medical.uncoveredOperatingHours) {
      dayWarnings.push(
        `Doctor gap (${medical.uncoveredOperatingHours}): ${
          medical.doctorName || 'Doctor'
        } leaves early; activate emergency referral standby.`
      );
    }
    if (shifts.staffingSurplusOrDeficit < 0) {
      dayWarnings.push(
        `Volunteer staffing shortfall: ${Math.abs(
          shifts.staffingSurplusOrDeficit
        )} shift-slot(s)/day short.`
      );
    }
    if (!transport.coldChainCompliant) {
      dayWarnings.push('Cold-chain requirement blocked: no compliant generator + cold-box vehicle.');
    }
    if (food.tranches.length > 0 && cumulativeFoodCost > releasedFoodFunds) {
      dayWarnings.push(
        `Food cashflow timing: cumulative food cost (Rs ${cumulativeFoodCost.toLocaleString()}) awaits upcoming donor tranche.`
      );
    }

    const dailyTasks: DayPlan['tasks'] = [
      {
        id: `D${dayNumber}-TASK-FOOD`,
        area: 'food',
        action: `Distribute ${dailyFoodKg.toLocaleString()} kg daily rations`,
        detail: `${food.families} families × ${food.rationKgPerFamilyPerDay} kg/day across ${shelter.activeCampsCount} camps`,
        status: food.status === 'REJECTED' ? 'Blocked' : 'Ready',
      },
      {
        id: `D${dayNumber}-TASK-SHELTER`,
        area: 'shelter',
        action:
          dayNumber === 1
            ? `Deploy ${shelter.totalFamilies} bedding kits & separate women/children zones`
            : `Maintain camp occupancy (${totalAllocatedPeople}/${shelter.totalCampCapacity}) & women/children sections`,
        detail: `${shelter.totalWomenAndChildren} women & children (${shelter.womenAndChildrenRatioPct}%) in dedicated sections`,
        status: shelter.unhousedPeople > 0 ? 'Warning' : 'Ready',
      },
      {
        id: `D${dayNumber}-TASK-MED`,
        area: 'medical',
        action:
          dayNumber === 1
            ? `Deliver ${medical.medicinePacksRequired} medicine packs & cold-chain vaccines`
            : `Run daily clinic (${medical.doctorAvailabilityWindow}) & cold-chain storage`,
        detail: medical.uncoveredOperatingHours
          ? `Covered until ${medical.doctorAvailabilityWindow}; standby referral for ${medical.uncoveredOperatingHours}`
          : medical.coldChainRequirement,
        status:
          medical.status === 'REJECTED'
            ? 'Blocked'
            : medical.uncoveredOperatingHours
              ? 'Warning'
              : 'Ready',
      },
      {
        id: `D${dayNumber}-TASK-SHIFT`,
        area: 'shifts',
        action: `Staff ${shifts.shiftsPerDay} camp shifts (${morningAssigned + eveningAssigned}/${morningReq + eveningReq} slots)`,
        detail: `Max ${shifts.maxHoursPerVolunteerPerDay}h/volunteer/day · ${shifts.campOperatingWindow}`,
        status: shifts.staffingSurplusOrDeficit < 0 ? 'Warning' : 'Ready',
      },
    ];

    if (vehicleDeliveries.length > 0) {
      dailyTasks.push({
        id: `D${dayNumber}-TASK-TRN`,
        area: 'transport',
        action: `Execute ${vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0)} scheduled dispatch trip(s)`,
        detail: vehicleDeliveries
          .map((v) => `${v.vehicleName} (${v.tripsToday}× · ${v.cargoKgToday} kg)`)
          .join('; '),
        status: transport.status === 'REJECTED' ? 'Blocked' : 'Ready',
      });
    }

    const hasBlocked =
      food.status === 'REJECTED' ||
      medical.status === 'REJECTED' ||
      transport.status === 'REJECTED' ||
      budget.status === 'REJECTED';

    const readinessStatus: DayPlan['readinessStatus'] = hasBlocked
      ? 'BLOCKED'
      : dayWarnings.length > 0
        ? 'WARNING'
        : 'READY';

    days.push({
      dayNumber,
      dateLabel,
      readinessStatus,
      foodDispatch: {
        dailyKg: dailyFoodKg,
        cumulativeKg: cumulativeFoodKg,
        dailyCost: foodCostToday,
        campShares: campDailyShares,
        note:
          dayNumber === 1
            ? `Initial ${operationDays}-day procurement cycle starts at Rs ${food.rationPricePerKg}/kg (${food.deliveryFree ? 'free delivery' : `Rs ${food.deliveryFee} delivery`}).`
            : `Sustainment ration cycle (${cumulativeFoodKg.toLocaleString()} of ${food.totalFoodKg.toLocaleString()} kg cumulative).`,
      },
      shelterOperations: {
        activeCamps: shelter.activeCampsCount,
        housedPeople: totalAllocatedPeople,
        unhousedPeople: shelter.unhousedPeople,
        womenAndChildrenCount: shelter.totalWomenAndChildren,
        beddingSetupToday: dayNumber === 1,
        note:
          dayNumber === 1
            ? `Issue ${shelter.totalFamilies} bedding kits (Rs ${shelter.beddingTotalCost.toLocaleString()}) and enforce separate women/children sections.`
            : `Verify camp roll-call (${totalAllocatedPeople} housed) and women/children section security.`,
      },
      vehicleDeliveries,
      medicalCoverage: {
        coveredWindow:
          medical.coverageSchedule.find((s) => s.status === 'COVERED')?.windowLabel ||
          medical.doctorAvailabilityWindow,
        uncoveredWindow: medical.uncoveredOperatingHours,
        coldChainActive: transport.coldChainCompliant,
        packsDistributedToday:
          dayNumber === 1 ? medical.medicinePacksRequired : 0,
        note: medical.uncoveredOperatingHours
          ? `${medical.doctorName || 'Doctor'} on-site ${medical.doctorAvailabilityWindow}; escalate cases during ${medical.uncoveredOperatingHours}.`
          : `Clinic covered (${medical.doctorAvailabilityWindow}); cold-chain maintained.`,
      },
      volunteerShifts: {
        morningShiftSummary: `${morningWindow}: ${morningAssigned}/${morningReq} volunteers`,
        eveningShiftSummary: `${eveningWindow}: ${eveningAssigned}/${eveningReq} volunteers`,
        assignedPerDay: morningAssigned + eveningAssigned,
        requiredPerDay: morningReq + eveningReq,
        deficit: Math.max(0, morningReq + eveningReq - (morningAssigned + eveningAssigned)),
        entries: dayShiftEntries,
      },
      dailyExpenseRs,
      cumulativeExpenseRs,
      releasedFundsAvailableRs,
      cashflowNote,
      tasks: dailyTasks,
      warnings: dayWarnings,
    });
  }

  return days;
}

/**
 * Generates actionable coordinator tasks grounded in extracted facts and constraints.
 * Never marks unexecuted plan actions as completed.
 */
export function buildCoordinatorActions(ctx: MasterPlannerContext): CoordinatorAction[] {
  const {
    operationDays,
    operationWindow,
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
    acceptedFacts,
    rejectedProposals,
  } = ctx;

  const actions: CoordinatorAction[] = [];

  const findSource = (factType: string, fallback = 'Messages'): string =>
    acceptedFacts.find((f) => f.factType === factType)?.sourceMessageId || fallback;

  // 1. Shelter setup & bedding
  const totalAllocated = shelter.camps.reduce((s, c) => s + c.allocatedPeople, 0);
  actions.push({
    id: 'ACT-SHL-CAMPS',
    area: 'shelter',
    task: 'Assign families to camps with separate women & children sections',
    quantity: `${totalAllocated} people (${shelter.totalFamilies} families · ${shelter.totalWomenAndChildren} women & children)`,
    destination: shelter.camps.map((c) => `${c.campName} (${c.allocatedPeople}/${c.capacity})`).join(', ') || 'No camps active',
    deadline: `Day 01 (${operationWindow})`,
    restriction: `Max capacity ${shelter.totalCampCapacity}; mandatory separate women/children section (${shelter.womenAndChildrenRatioPct}%)`,
    status: shelter.unhousedPeople > 0 || shelter.camps.length === 0 ? 'Warning' : 'Ready',
    sourceMessageId: findSource('camp_capacity'),
    rationale: shelter.familyCountResolutionNote,
  });

  if (shelter.beddingKitUnitCost > 0) {
    const shPool = budget.pools.find((p) => p.poolKey.includes('shelter'));
    actions.push({
      id: 'ACT-SHL-BEDDING',
      area: 'shelter',
      task: 'Procure & distribute family bedding kits',
      quantity: `${shelter.totalFamilies} kits (Rs ${shelter.beddingTotalCost.toLocaleString()})`,
      destination: 'All active relief camps',
      deadline: 'Day 01 setup',
      restriction: shPool
        ? `Must stay inside ${shPool.poolLabel} (${shPool.restrictionLabel})`
        : 'Isolated shelter funding required',
      status: shPool && shPool.remainingBalance < 0 ? 'Blocked' : 'Pending',
      sourceMessageId: findSource('bedding_unit_cost'),
      rationale: `${shelter.totalFamilies} families × Rs ${shelter.beddingKitUnitCost.toLocaleString()} per kit.`,
    });
  }

  // 2. Food procurement & tranche staging
  actions.push({
    id: 'ACT-FOOD-RATION',
    area: 'food',
    task: 'Order & dispatch 5-day family food rations at latest supplier rate',
    quantity: `${food.totalFoodKg.toLocaleString()} kg total (${food.dailyFoodKg.toLocaleString()} kg/day · Rs ${food.totalFoodCost.toLocaleString()})`,
    destination: shelter.camps.map((c) => c.campName).join(', ') || 'Camps',
    deadline: `Daily across ${operationDays} days`,
    restriction: `Food-only pool limit Rs ${food.foodBudgetPool.toLocaleString()} · Rate Rs ${food.rationPricePerKg}/kg (${food.deliveryFree ? 'free delivery' : `Rs ${food.deliveryFee} delivery`})`,
    status:
      food.status === 'REJECTED'
        ? 'Blocked'
        : food.tranches.length > 1 && food.totalFoodCost > (food.tranches[0]?.amount ?? 0)
          ? 'Warning'
          : 'Ready',
    sourceMessageId: food.priceSourceMessageId,
    rationale: food.trancheStatusNote,
  });

  // 3. Transport dispatches per vehicle
  for (const va of transport.vehicleAllocations) {
    const isCold = va.capabilities.includes('cold_box') && va.capabilities.includes('generator');
    const isRestrictedBypass =
      transport.roadRestrictions.length > 0 &&
      (va.capabilities.includes('4x4') || /pickup/i.test(va.vehicleName));
    const restrictionNote = isCold
      ? 'Continuous generator + powered cold box required for entire trip'
      : isRestrictedBypass
        ? transport.roadRestrictions.map((r) => `${r.location}: ${r.restriction}`).join('; ')
        : transport.roadRestrictions.length > 0
          ? 'Stop before closed bridge/road; never enter pickup-only zones'
          : `Max ${va.capacityKgPerTrip.toLocaleString()} kg per trip`;

    actions.push({
      id: `ACT-TRN-${va.vehicleName.replace(/[^a-z0-9]+/gi, '').toUpperCase()}`,
      area: 'transport',
      task: isCold
        ? `Dispatch ${va.vehicleName} for cold-chain vaccines & insulin`
        : isRestrictedBypass
          ? `Dispatch ${va.vehicleName} via flood bypass route`
          : `Dispatch ${va.vehicleName} for bulk ration delivery`,
      quantity: `${va.assignedTrips} trip(s) · ${va.assignedCargoKg.toLocaleString()} kg (Rs ${va.totalCost.toLocaleString()})`,
      destination: va.assignedCamps.join(', '),
      deadline: isCold ? 'Day 01 priority launch' : 'Scheduled across operation window',
      restriction: restrictionNote,
      status: transport.status === 'REJECTED' ? 'Blocked' : 'Pending',
      sourceMessageId: va.sourceMessageId,
      rationale: va.cargoDescription,
    });
  }

  // 4. Medical procurement & evening gap protocol
  actions.push({
    id: 'ACT-MED-PACKS',
    area: 'medical',
    task: 'Procure medicine packs & enforce powered cold-chain protocol',
    quantity: `${medical.medicinePacksRequired.toLocaleString()} packs (Rs ${medical.totalMedicalCost.toLocaleString()})`,
    destination: 'All relief camp clinics',
    deadline: 'Day 01 medical dispatch',
    restriction: `Medical-only pool (Rs ${medical.medicalBudgetPool.toLocaleString()}); powered cold box + generator required`,
    status: medical.status === 'REJECTED' ? 'Blocked' : 'Ready',
    sourceMessageId: findSource('medicine_unit_cost'),
    rationale: medical.coldChainVehicleAssigned
      ? `Cold-chain assigned to ${medical.coldChainVehicleAssigned}.`
      : 'No compliant cold-chain vehicle assigned.',
  });

  if (medical.uncoveredOperatingHours) {
    actions.push({
      id: 'ACT-MED-GAP',
      area: 'medical',
      task: 'Arrange evening medical standby / hospital referral protocol',
      quantity: `${medical.uncoveredOperatingHours} uncovered daily window`,
      destination: 'All camps (Evening Shift)',
      deadline: 'Before 18:00 daily',
      restriction: `${medical.doctorName || 'Doctor'} leaves before camp closing (${shifts.campOperatingWindow})`,
      status: 'Warning',
      sourceMessageId: findSource('doctor_availability'),
      rationale: `Active physician coverage ends prior to camp closing time; volunteers require an escalation protocol.`,
    });
  }

  // 5. Volunteer shifts
  actions.push({
    id: 'ACT-SHF-ROSTER',
    area: 'shifts',
    task: `Deploy ${shifts.shiftsPerDay}-shift volunteer camp roster`,
    quantity: `${shifts.availableVolunteerShiftsPerDay} available vs ${shifts.requiredVolunteerShiftsPerDay} required slots/day`,
    destination: `${shelter.activeCampsCount} camps (${shifts.campOperatingWindow})`,
    deadline: 'Daily shift handover',
    restriction: `Max ${shifts.maxHoursPerVolunteerPerDay}h/volunteer/day · Min ${shifts.minVolunteersPerCampPerShift}/camp/shift`,
    status: shifts.staffingSurplusOrDeficit < 0 ? 'Warning' : 'Ready',
    sourceMessageId: findSource('volunteer_count'),
    rationale:
      shifts.staffingSurplusOrDeficit < 0
        ? `${Math.abs(shifts.staffingSurplusOrDeficit)} volunteer-shifts/day short; recruit extra volunteers or adjust shift coverage.`
        : `Exact coverage achieved within ${shifts.maxHoursPerVolunteerPerDay}h daily cap.`,
  });

  // 6. Budget isolation & tranche checks
  const overBudgetPool = budget.pools.find((p) => p.remainingBalance < 0);
  actions.push({
    id: 'ACT-BUD-AUDIT',
    area: 'budget',
    task: 'Enforce strict donor fund isolation across all expense pools',
    quantity: `Rs ${budget.totalPlannedExpenditure.toLocaleString()} planned / Rs ${budget.totalAvailableFunds.toLocaleString()} available`,
    destination: `${budget.pools.length} isolated donor pools`,
    deadline: 'Pre-disbursement verification',
    restriction: budget.crossPoolTransfersAllowed
      ? 'Standard pool accounting'
      : 'Zero cross-pool transfers permitted',
    status: overBudgetPool ? 'Blocked' : 'Ready',
    sourceMessageId: findSource('fund_isolation_rule', 'Donor Pools'),
    rationale: overBudgetPool
      ? `${overBudgetPool.poolLabel} is short by Rs ${Math.abs(overBudgetPool.remainingBalance).toLocaleString()}.`
      : 'All restricted pools remain solvent with zero cross-pool transfers.',
  });

  // 7. Flag any rejected incoming proposals for coordinator awareness
  if (rejectedProposals && rejectedProposals.length > 0) {
    for (const rej of rejectedProposals) {
      actions.push({
        id: `ACT-REJ-${rej.messageId}`,
        area: 'transport',
        task: `Blocked unsafe/invalid proposal from ${rej.sender}`,
        quantity: rej.actualValue,
        destination: 'Rejected before plan mutation',
        deadline: 'Immediate hold',
        restriction: rej.violatedRule,
        status: 'Blocked',
        sourceMessageId: rej.messageId,
        rationale: `${rej.rejectionReason} Previous valid plan preserved.`,
      });
    }
  }

  return actions;
}

/**
 * Generates 7-part deterministic decision explanations ("Why Did the AI Decide This?")
 * strictly grounded in extracted messages, conflicts, rules, and exact calculations.
 */
export function buildDecisionExplanations(
  ctx: MasterPlannerContext
): DecisionExplanation[] {
  const {
    operationDays,
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
    acceptedFacts,
    originalFacts = acceptedFacts,
    rawMessages,
    rejectedProposals = [],
  } = ctx;

  const explanations: DecisionExplanation[] = [];

  // 1. Displaced Family Count & Population
  const acceptedFamily = acceptedFacts.find((f) => f.factType === 'family_count');
  const competingFamilies = originalFacts.filter(
    (f) => f.factType === 'family_count' && f.id !== acceptedFamily?.id
  );
  const conflictRuleFact = acceptedFacts.find((f) => f.factType === 'conflict_rule');

  if (acceptedFamily) {
    explanations.push({
      id: 'DEC-FAMILY-COUNT',
      area: 'shelter',
      title: `Displaced Count Set to ${shelter.totalFamilies} Families (${shelter.totalDisplacedPeople} People)`,
      status: shelter.unhousedPeople > 0 ? 'warning' : 'accepted',
      sourceMessage: {
        messageId: acceptedFamily.sourceMessageId,
        sender: acceptedFamily.sender,
        date: acceptedFamily.messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          acceptedFamily.sourceMessageId,
          `${acceptedFamily.sender}: ${acceptedFamily.value} families`
        ),
      },
      extractedFact: `family_count = ${shelter.totalFamilies} families × ${shelter.householdSize} people/family`,
      conflict:
        competingFamilies.length > 0
          ? `Competed against ${competingFamilies
              .map((cf) => `${cf.sourceMessageId} (${cf.sender}: ${cf.value} families)`)
              .join(', ')}.`
          : null,
      rule: conflictRuleFact
        ? `Explicit governance rule (${conflictRuleFact.sourceMessageId}, ${conflictRuleFact.sender}): plan on the higher family count when counts disagree.`
        : 'Latest authoritative count adopted.',
      calculation: `${shelter.totalFamilies} families × ${shelter.householdSize} people/family = ${shelter.totalDisplacedPeople} displaced people (${shelter.womenAndChildrenRatioPct}% = ${shelter.totalWomenAndChildren} women & children).`,
      finalDecision: `Plan all shelter, food, bedding, and medical quantities for ${shelter.totalFamilies} families (${shelter.totalDisplacedPeople} people).`,
      affectedOperations: ['Shelter', 'Food', 'Transport', 'Medical', 'Budget'],
    });
  }

  // 2. Camp Capacity & Separate Women/Children Sections
  const campFacts = acceptedFacts.filter((f) => f.factType === 'camp_capacity');
  if (campFacts.length > 0) {
    explanations.push({
      id: 'DEC-CAMP-ALLOC',
      area: 'shelter',
      title: `Proportional Shelter Allocation Across ${shelter.activeCampsCount} Active Camps`,
      status: shelter.unhousedPeople > 0 ? 'warning' : 'accepted',
      sourceMessage: {
        messageId: campFacts[0].sourceMessageId,
        sender: campFacts[0].sender,
        date: campFacts[0].messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          campFacts[0].sourceMessageId,
          campFacts.map((c) => `${c.entityName}: ${c.value}`).join(', ')
        ),
      },
      extractedFact: shelter.camps
        .map((c) => `${c.campName} max ${c.capacity}`)
        .join(' · '),
      conflict:
        shelter.unhousedPeople > 0
          ? `Demand (${shelter.totalDisplacedPeople} people) exceeds aggregate camp capacity (${shelter.totalCampCapacity}).`
          : null,
      rule: `Never exceed individual camp capacity; preserve ${shelter.womenAndChildrenRatioPct}% separate women-and-children section in every camp.`,
      calculation: shelter.camps
        .map(
          (c) =>
            `${c.campName}: ${c.allocatedPeople}/${c.capacity} (${c.utilizationPct}% cap; ${c.womenAndChildrenCount} women & children separate)`
        )
        .join(' | '),
      finalDecision:
        shelter.unhousedPeople > 0
          ? `Housed ${shelter.totalCampCapacity} people at max capacity; flagged ${shelter.unhousedPeople} unhoused people for emergency overflow.`
          : `Housed all ${shelter.totalDisplacedPeople} people within capacity with ${
              shelter.totalCampCapacity - shelter.totalDisplacedPeople
            } buffer spaces remaining.`,
      affectedOperations: ['Shelter', 'Transport', 'Volunteers'],
    });
  }

  // 3. Ration Price Resolution & 5-Day Food Calculation
  const acceptedPrice = acceptedFacts.find((f) => f.factType === 'ration_price_per_kg');
  const competingPrices = originalFacts.filter(
    (f) => f.factType === 'ration_price_per_kg' && f.id !== acceptedPrice?.id
  );

  if (acceptedPrice) {
    explanations.push({
      id: 'DEC-FOOD-RATE',
      area: 'food',
      title: `Food Ration Rate Locked at Rs ${food.rationPricePerKg}/kg (${food.totalFoodKg.toLocaleString()} kg Total)`,
      status: food.status === 'REJECTED' ? 'rejected' : 'accepted',
      sourceMessage: {
        messageId: acceptedPrice.sourceMessageId,
        sender: acceptedPrice.sender,
        date: acceptedPrice.messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          acceptedPrice.sourceMessageId,
          `Rate Rs ${food.rationPricePerKg}/kg`
        ),
      },
      extractedFact: `ration_price_per_kg = Rs ${food.rationPricePerKg}/kg (${food.deliveryFree ? 'free delivery' : `delivery Rs ${food.deliveryFee}`})`,
      conflict:
        competingPrices.length > 0
          ? `Superseded older/earlier quote(s): ${competingPrices
              .map((p) => `${p.sourceMessageId} (${p.messageDate}: Rs ${p.value}/kg)`)
              .join(', ')}.`
          : null,
      rule: acceptedPrice.replacesEarlierFact
        ? `Chronological & explicit replacement rule ("old rate ended"): newest supplier quote overrides earlier pricing.`
        : `Latest chronological supplier rate governs ${operationDays}-day procurement.`,
      calculation: `${food.families} families × ${food.rationKgPerFamilyPerDay} kg/day × ${operationDays} days = ${food.totalFoodKg.toLocaleString()} kg × Rs ${food.rationPricePerKg}/kg + Rs ${food.deliveryFee} delivery = Rs ${food.totalFoodCost.toLocaleString()}.`,
      finalDecision: `Allocate Rs ${food.totalFoodCost.toLocaleString()} from the food-only pool (Rs ${food.foodBudgetPool.toLocaleString()}), leaving Rs ${food.remainingFoodBudget.toLocaleString()}. ${food.trancheStatusNote}`,
      affectedOperations: ['Food', 'Budget', 'Five-Day Schedule'],
    });
  }

  // 4. Transport Routing, Road Closures & Cold-Chain Assignment
  const roadFact = acceptedFacts.find((f) => f.factType === 'road_restriction');
  const vehicleFact = acceptedFacts.find((f) => f.factType === 'vehicle_spec');
  if (vehicleFact || roadFact) {
    const primarySource = roadFact || vehicleFact!;
    explanations.push({
      id: 'DEC-TRANSPORT-ROUTING',
      area: 'transport',
      title: `Fleet Dispatch (${transport.totalTrips} Trips) Respecting Road Closures & Carrying Limits`,
      status: transport.status === 'REJECTED' ? 'rejected' : 'accepted',
      sourceMessage: {
        messageId: primarySource.sourceMessageId,
        sender: primarySource.sender,
        date: primarySource.messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          primarySource.sourceMessageId,
          primarySource.textValue || 'Fleet & road constraints'
        ),
      },
      extractedFact:
        transport.roadRestrictions.length > 0
          ? transport.roadRestrictions.map((r) => `${r.location}: ${r.restriction}`).join('; ')
          : 'Fleet capacities & capabilities applied',
      conflict: null,
      rule: 'Heavy trucks cannot pass closed/pickup-only routes; cargo per trip must never exceed rated vehicle capacity; vaccines/insulin require generator + powered cold box.',
      calculation: transport.vehicleAllocations
        .map(
          (v) =>
            `${v.vehicleName}: ${v.assignedCargoKg} kg / ${v.capacityKgPerTrip} kg cap = ${v.assignedTrips} trip(s) × Rs ${v.costPerTrip.toLocaleString()} = Rs ${v.totalCost.toLocaleString()}`
        )
        .join(' | '),
      finalDecision: `Total transport spend Rs ${transport.totalTransportCost.toLocaleString()} across ${transport.totalTrips} trips. ${transport.coldChainNote}`,
      affectedOperations: ['Transport', 'Medical', 'Budget'],
    });
  }

  // 5. Medical Cold-Chain & Doctor Schedule Gap
  const doctorFact = acceptedFacts.find((f) => f.factType === 'doctor_availability');
  const medFact = acceptedFacts.find((f) => f.factType === 'medicine_unit_cost');
  if (doctorFact || medFact) {
    const src = doctorFact || medFact!;
    explanations.push({
      id: 'DEC-MEDICAL-COVERAGE',
      area: 'medical',
      title: `Medical Coverage & Cold-Chain Plan (${medical.medicinePacksRequired} Packs)`,
      status:
        medical.status === 'REJECTED'
          ? 'rejected'
          : medical.uncoveredOperatingHours
            ? 'warning'
            : 'accepted',
      sourceMessage: {
        messageId: src.sourceMessageId,
        sender: src.sender,
        date: src.messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          src.sourceMessageId,
          medical.doctorAvailabilityWindow
        ),
      },
      extractedFact: `${medical.doctorName || 'Doctor'} (${medical.doctorAvailabilityWindow}) · Medicine Rs ${medical.medicineUnitCost}/pack · ${medical.coldChainRequirement}`,
      conflict: medical.uncoveredOperatingHours
        ? `Doctor departs before camp closing (${shifts.campOperatingWindow}), leaving ${medical.uncoveredOperatingHours} uncovered daily.`
        : null,
      rule: 'Medical purchases restricted to medical-only pool; cold-chain vaccines/insulin require powered cold box + generator; operating-hour gaps must be flagged explicitly.',
      calculation: `${medical.medicinePacksRequired} packs × Rs ${medical.medicineUnitCost} = Rs ${medical.totalMedicalCost.toLocaleString()} (Medical pool: Rs ${medical.medicalBudgetPool.toLocaleString()}, remaining: Rs ${medical.remainingMedicalBudget.toLocaleString()}).`,
      finalDecision: medical.uncoveredOperatingHours
        ? `Schedule ${medical.doctorName || 'Doctor'} during ${medical.doctorAvailabilityWindow}, assign ${medical.coldChainVehicleAssigned || 'cold-chain van'}, and flag ${medical.uncoveredOperatingHours} for emergency referral standby.`
        : `Assign ${medical.coldChainVehicleAssigned || 'cold-chain van'} and cover clinic operations within budget.`,
      affectedOperations: ['Medical', 'Transport', 'Volunteers', 'Budget'],
    });
  }

  // 6. Budget Pool Isolation
  const isoFact = acceptedFacts.find((f) => f.factType === 'fund_isolation_rule');
  if (budget.pools.length > 0) {
    const poolSrcId = isoFact?.sourceMessageId || budget.pools[0].sourceMessageIds[0] || 'MSG';
    const poolSender = isoFact?.sender || 'Donor / Finance';
    const poolDate = isoFact?.messageDate || '';
    explanations.push({
      id: 'DEC-BUDGET-ISOLATION',
      area: 'budget',
      title: `Strict Isolation of ${budget.pools.length} Donor Pools (Rs ${budget.totalPlannedExpenditure.toLocaleString()} Planned)`,
      status: budget.status === 'REJECTED' ? 'rejected' : 'accepted',
      sourceMessage: {
        messageId: poolSrcId,
        sender: poolSender,
        date: poolDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          poolSrcId,
          budget.pools.map((p) => `${p.poolLabel}: Rs ${p.allocatedLimit.toLocaleString()}`).join('; ')
        ),
      },
      extractedFact: budget.pools
        .map((p) => `${p.poolLabel} [${p.restrictionLabel}]: Rs ${p.allocatedLimit.toLocaleString()}`)
        .join(' · '),
      conflict: null,
      rule: budget.crossPoolTransfersAllowed
        ? 'Pool allocations verified against category expenses.'
        : 'No cross-pool transfers allowed: Food, Medical, and Shelter/Transport funds remain strictly ring-fenced.',
      calculation: budget.pools
        .map(
          (p) =>
            `${p.poolLabel}: Rs ${p.allocatedLimit.toLocaleString()} − Rs ${p.plannedExpenditure.toLocaleString()} = Rs ${p.remainingBalance.toLocaleString()}`
        )
        .join(' | '),
      finalDecision:
        budget.status === 'REJECTED'
          ? 'One or more isolated pools are over-budget; coordinator must arrange supplementary restricted funding.'
          : `All ${budget.pools.length} isolated pools remain solvent with Rs ${budget.totalRemainingBalance.toLocaleString()} combined unspent balance.`,
      affectedOperations: ['Budget', 'Food', 'Shelter', 'Transport', 'Medical'],
    });
  }

  // 7. Volunteer Shifts & 8-Hour Cap
  const volFact = acceptedFacts.find((f) => f.factType === 'volunteer_count');
  if (volFact) {
    explanations.push({
      id: 'DEC-VOLUNTEER-SHIFTS',
      area: 'shifts',
      title: `Volunteer Shift Allocation (${shifts.availableVolunteerShiftsPerDay}/${shifts.requiredVolunteerShiftsPerDay} Daily Slots)`,
      status: shifts.staffingSurplusOrDeficit < 0 ? 'warning' : 'accepted',
      sourceMessage: {
        messageId: volFact.sourceMessageId,
        sender: volFact.sender,
        date: volFact.messageDate,
        excerpt: getMessageExcerpt(
          rawMessages,
          volFact.sourceMessageId,
          `${shifts.totalVolunteersAvailable} volunteers, max ${shifts.maxHoursPerVolunteerPerDay}h/day`
        ),
      },
      extractedFact: `${shifts.totalVolunteersAvailable} volunteers · Max ${shifts.maxHoursPerVolunteerPerDay}h/day · ${shifts.shiftsPerDay} × ${shifts.shiftDurationHours}h shifts · Min ${shifts.minVolunteersPerCampPerShift}/camp/shift`,
      conflict:
        shifts.staffingSurplusOrDeficit < 0
          ? `Available volunteer shift capacity (${shifts.availableVolunteerShiftsPerDay}/day) cannot meet camp minimum (${shifts.requiredVolunteerShiftsPerDay}/day) without violating ${shifts.maxHoursPerVolunteerPerDay}h cap.`
          : null,
      rule: `No volunteer may exceed ${shifts.maxHoursPerVolunteerPerDay} hours/day (max ${Math.floor(
        shifts.maxHoursPerVolunteerPerDay / Math.max(1, shifts.shiftDurationHours)
      )} shift(s)/day of ${shifts.shiftDurationHours}h).`,
      calculation: `Required: ${shelter.activeCampsCount} camps × ${shifts.shiftsPerDay} shifts × ${shifts.minVolunteersPerCampPerShift} = ${shifts.requiredVolunteerShiftsPerDay} slots/day. Available: ${shifts.totalVolunteersAvailable} volunteers × ${Math.floor(
        shifts.maxHoursPerVolunteerPerDay / Math.max(1, shifts.shiftDurationHours)
      )} shift/day = ${shifts.availableVolunteerShiftsPerDay} slots/day (balance: ${shifts.staffingSurplusOrDeficit}).`,
      finalDecision:
        shifts.staffingSurplusOrDeficit < 0
          ? `Assign all ${shifts.availableVolunteerShiftsPerDay} compliant slots without exceeding ${shifts.maxHoursPerVolunteerPerDay}h/day and report deficit of ${Math.abs(
              shifts.staffingSurplusOrDeficit
            )} shift-slots/day.`
          : `Assign exact ${shifts.minVolunteersPerCampPerShift} volunteers per camp per shift across ${operationDays} days (${shifts.fiveDayTotalVolunteerShifts} total shifts).`,
      affectedOperations: ['Volunteers', 'Shelter', 'Medical'],
    });
  }

  // 8. Rejected Proposals (Live Updates or Initial Pack Violations)
  for (const rej of rejectedProposals) {
    explanations.push({
      id: `DEC-REJECTED-${rej.messageId}`,
      area: 'transport',
      title: `Rejected Proposal from ${rej.sender} (${rej.messageId})`,
      status: 'rejected',
      sourceMessage: {
        messageId: rej.messageId,
        sender: rej.sender,
        date: rej.messageDate,
        excerpt: rej.rawText,
      },
      extractedFact: rej.actualValue,
      conflict: `Violates ${rej.violatedRule} (Permitted: ${rej.permittedValue}).`,
      rule: `${rej.violatedRule} (Source: ${rej.sourceRuleReference})`,
      calculation: `Proposed ${rej.actualValue} vs Permitted ${rej.permittedValue}.`,
      finalDecision: `${rej.rejectionReason} Existing validated operational plan strictly preserved.`,
      affectedOperations: ['Transport', 'Validation Guard'],
    });
  }

  return explanations;
}
