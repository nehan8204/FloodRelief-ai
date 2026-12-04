import type {
  BudgetPlan,
  CustomConstraintItem,
  ExtractedFact,
  FoodPlan,
  MedicalPlan,
  ShelterPlan,
  ShiftsPlan,
  TransportPlan,
  ValidationCheck,
  ValidationStatus,
} from '../../src/types/relief';

export function validateOperationalPlan(
  acceptedFacts: ExtractedFact[],
  shelter: ShelterPlan,
  food: FoodPlan,
  transport: TransportPlan,
  medical: MedicalPlan,
  budget: BudgetPlan,
  shifts: ShiftsPlan,
  customConstraints: CustomConstraintItem[]
): {
  validations: ValidationCheck[];
  overallStatus: ValidationStatus;
} {
  const checks: ValidationCheck[] = [];

  const findFactSource = (factType: string, fallback = 'Operational Input'): string => {
    const f = acceptedFacts.find((x) => x.factType === factType);
    return f ? `${f.sourceMessageId} (${f.sender})` : fallback;
  };

  // 1. SHELTER CHECKS
  checks.push({
    id: 'VAL-SHL-01',
    area: 'shelter',
    rule: 'Total camp allocations must never exceed individual or aggregate camp capacity',
    actualValue: `${shelter.camps.reduce((s, c) => s + c.allocatedPeople, 0)} allocated (${shelter.unhousedPeople} unhoused) / ${shelter.totalCampCapacity} max`,
    permittedValue: `<= ${shelter.totalCampCapacity} people`,
    status:
      shelter.camps.some((c) => c.allocatedPeople > c.capacity)
        ? 'REJECTED'
        : shelter.unhousedPeople > 0
          ? 'WARNING'
          : 'VALID',
    sourceMessageOrRule: findFactSource('camp_capacity'),
    explanation:
      shelter.unhousedPeople > 0
        ? `Total displaced (${shelter.totalDisplacedPeople}) exceeds camp capacity (${shelter.totalCampCapacity}); ${shelter.unhousedPeople} people require overflow shelter.`
        : `All ${shelter.totalDisplacedPeople} displaced people fit safely inside ${shelter.activeCampsCount} active camps.`,
  });

  const womenSectionOk = shelter.camps.every(
    (c) => c.separateWomenChildrenSection && c.womenAndChildrenCount >= 0
  );
  checks.push({
    id: 'VAL-SHL-02',
    area: 'shelter',
    rule: 'Every camp must maintain a separate women and children section',
    actualValue: `${shelter.totalWomenAndChildren} women & children (${shelter.womenAndChildrenRatioPct}%) across ${shelter.activeCampsCount} camps`,
    permittedValue: 'Separate women & children section in all camps',
    status: womenSectionOk && shelter.activeCampsCount > 0 ? 'VALID' : 'WARNING',
    sourceMessageOrRule: findFactSource('women_children_ratio'),
    explanation: womenSectionOk
      ? 'Dedicated women-and-children zone reserved inside every active camp.'
      : 'Women-and-children section rule missing or unallocated.',
  });

  // 2. FOOD CHECKS
  checks.push({
    id: 'VAL-FOOD-01',
    area: 'food',
    rule: '5-day food ration expenditure must stay within food-only donor pool',
    actualValue: `Rs ${food.totalFoodCost.toLocaleString()} (${food.totalFoodKg.toLocaleString()} kg @ Rs ${food.rationPricePerKg}/kg)`,
    permittedValue: `<= Rs ${food.foodBudgetPool.toLocaleString()} (food only)`,
    status:
      food.foodBudgetPool > 0 && food.totalFoodCost > food.foodBudgetPool
        ? 'REJECTED'
        : food.rationPricePerKg <= 0
          ? 'NEEDS REVIEW'
          : 'VALID',
    sourceMessageOrRule: `${food.priceSourceMessageId} & ${findFactSource('budget_pool')}`,
    explanation:
      food.totalFoodCost <= food.foodBudgetPool
        ? `Food cost is within restricted food pool; Rs ${food.remainingFoodBudget.toLocaleString()} remaining.`
        : `Food cost exceeds restricted food pool by Rs ${Math.abs(food.remainingFoodBudget).toLocaleString()}.`,
  });

  // 3. TRANSPORT CHECKS
  const overweightVehicle = transport.vehicleAllocations.find((v) => {
    const maxAllowed = v.assignedTrips * v.capacityKgPerTrip;
    return v.assignedCargoKg > maxAllowed;
  });
  checks.push({
    id: 'VAL-TRN-01',
    area: 'transport',
    rule: 'Every vehicle dispatch must stay within per-trip carrying capacity',
    actualValue: overweightVehicle
      ? `${overweightVehicle.vehicleName}: ${overweightVehicle.assignedCargoKg} kg`
      : `${transport.totalFoodCargoKg.toLocaleString()} kg food + medical across ${transport.totalTrips} trips`,
    permittedValue: 'Cargo per trip <= vehicle capacity',
    status: overweightVehicle ? 'REJECTED' : transport.vehicleAllocations.length === 0 ? 'WARNING' : 'VALID',
    sourceMessageOrRule: findFactSource('vehicle_spec'),
    explanation: overweightVehicle
      ? `${overweightVehicle.vehicleName} exceeds carrying capacity.`
      : 'All planned vehicle runs stay strictly within rated carrying capacity.',
  });

  const restrictedRoadViolated = transport.roadRestrictions.some((rr) => {
    const loc = rr.location.toLowerCase();
    return transport.vehicleAllocations.some(
      (va) =>
        /truck/i.test(va.vehicleName) &&
        va.assignedCamps.some((c) => c.toLowerCase().includes(loc) || loc.includes(c.toLowerCase()))
    );
  });
  checks.push({
    id: 'VAL-TRN-02',
    area: 'transport',
    rule: 'Closed roads avoided; restricted camps served only by authorized vehicles',
    actualValue:
      transport.roadRestrictions.length > 0
        ? transport.roadRestrictions.map((r) => `${r.location}: ${r.restriction}`).join('; ')
        : 'No road closures reported',
    permittedValue: 'Zero heavy trucks on closed/pickup-only routes',
    status: restrictedRoadViolated ? 'REJECTED' : 'VALID',
    sourceMessageOrRule: findFactSource('road_restriction'),
    explanation: restrictedRoadViolated
      ? 'A heavy truck was routed onto a pickup-only/closed road.'
      : 'Pickup-only flood bypass respected; trucks terminate before closed bridge/road.',
  });

  // 4. MEDICAL CHECKS
  checks.push({
    id: 'VAL-MED-01',
    area: 'medical',
    rule: 'Vaccines and insulin must travel in a vehicle with generator and powered cold box',
    actualValue: medical.coldChainVehicleAssigned || 'None assigned',
    permittedValue: 'Vehicle equipped with generator + cold_box',
    status: transport.coldChainCompliant ? 'VALID' : 'REJECTED',
    sourceMessageOrRule: findFactSource('cold_chain_requirement'),
    explanation: transport.coldChainNote,
  });

  checks.push({
    id: 'VAL-MED-02',
    area: 'medical',
    rule: 'Medical expenditure must stay within medical-only donor pool',
    actualValue: `Rs ${medical.totalMedicalCost.toLocaleString()} (${medical.medicinePacksRequired} packs)`,
    permittedValue: `<= Rs ${medical.medicalBudgetPool.toLocaleString()} (medical only)`,
    status:
      medical.medicalBudgetPool > 0 && medical.totalMedicalCost > medical.medicalBudgetPool
        ? 'REJECTED'
        : 'VALID',
    sourceMessageOrRule: findFactSource('medicine_unit_cost'),
    explanation:
      medical.remainingMedicalBudget >= 0
        ? `Medical pool covers all required packs with Rs ${medical.remainingMedicalBudget.toLocaleString()} remaining.`
        : `Medical pool short by Rs ${Math.abs(medical.remainingMedicalBudget).toLocaleString()}.`,
  });

  // 5. BUDGET CHECKS
  const overBudgetPool = budget.pools.find((p) => p.remainingBalance < 0);
  checks.push({
    id: 'VAL-BUD-01',
    area: 'budget',
    rule: 'Restricted donor pools must remain isolated and solvent (no cross-pool transfers)',
    actualValue: `${budget.pools.length} isolated pools · Total spend Rs ${budget.totalPlannedExpenditure.toLocaleString()}`,
    permittedValue: `<= Rs ${budget.totalAvailableFunds.toLocaleString()} with zero cross-pool transfers`,
    status: overBudgetPool ? 'REJECTED' : budget.pools.length === 0 ? 'WARNING' : 'VALID',
    sourceMessageOrRule: findFactSource('fund_isolation_rule', 'Donor Restrictions'),
    explanation: overBudgetPool
      ? `Pool "${overBudgetPool.poolLabel}" exceeds its restricted allocation.`
      : 'Every restricted donor pool remains strictly isolated and solvent.',
  });

  // 6. SHIFTS CHECKS
  const hoursExceeded = shifts.hoursPerAssignedVolunteer > shifts.maxHoursPerVolunteerPerDay;
  checks.push({
    id: 'VAL-SHF-01',
    area: 'shifts',
    rule: 'Volunteer shifts must respect max daily working hours and minimum camp staffing',
    actualValue: `${shifts.availableVolunteerShiftsPerDay} shift-slots available (${shifts.hoursPerAssignedVolunteer}h/person) vs ${shifts.requiredVolunteerShiftsPerDay} required`,
    permittedValue: `<= ${shifts.maxHoursPerVolunteerPerDay}h/volunteer/day & >= ${shifts.minVolunteersPerCampPerShift}/camp/shift`,
    status: hoursExceeded
      ? 'REJECTED'
      : shifts.staffingSurplusOrDeficit < 0
        ? 'WARNING'
        : 'VALID',
    sourceMessageOrRule: findFactSource('volunteer_count'),
    explanation: hoursExceeded
      ? `Assigned shift duration (${shifts.hoursPerAssignedVolunteer}h) exceeds daily max (${shifts.maxHoursPerVolunteerPerDay}h).`
      : shifts.staffingSurplusOrDeficit < 0
        ? `Understaffing of ${Math.abs(shifts.staffingSurplusOrDeficit)} volunteer-shifts/day flagged explicitly.`
        : `Exact coverage achieved (${shifts.availableVolunteerShiftsPerDay} shifts/day) within ${shifts.maxHoursPerVolunteerPerDay}h limit; ${shifts.doctorCoverageSummary}`,
  });

  // Include any custom constraints in validation ledger
  for (const cc of customConstraints) {
    checks.push({
      id: `VAL-CUS-${cc.id}`,
      area: cc.area,
      rule: cc.description,
      actualValue: cc.note,
      permittedValue: 'Enforced per message rule',
      status: cc.status,
      sourceMessageOrRule: cc.sourceMessageId,
      explanation: cc.note,
    });
  }

  let overallStatus: ValidationStatus = 'VALID';
  if (checks.some((c) => c.status === 'REJECTED')) {
    overallStatus = 'REJECTED';
  } else if (checks.some((c) => c.status === 'NEEDS REVIEW')) {
    overallStatus = 'NEEDS REVIEW';
  } else if (checks.some((c) => c.status === 'WARNING')) {
    overallStatus = 'WARNING';
  }

  return { validations: checks, overallStatus };
}
