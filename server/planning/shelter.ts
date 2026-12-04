import type {
  CampAllocation,
  ExtractedFact,
  ShelterPlan,
  ValidationStatus,
} from '../../src/types/relief';

export function buildShelterPlan(acceptedFacts: ExtractedFact[]): ShelterPlan {
  const warnings: string[] = [];

  const familyFact = acceptedFacts.find((f) => f.factType === 'family_count');
  const householdFact = acceptedFacts.find((f) => f.factType === 'household_size');
  const womenRatioFact = acceptedFacts.find((f) => f.factType === 'women_children_ratio');
  const beddingFact = acceptedFacts.find((f) => f.factType === 'bedding_unit_cost');
  const campFacts = acceptedFacts.filter((f) => f.factType === 'camp_capacity');
  const roadFacts = acceptedFacts.filter((f) => f.factType === 'road_restriction');

  const totalFamilies = Math.max(0, Math.round(familyFact?.value ?? 0));
  const householdSize = householdFact?.value ?? 5;
  const totalDisplacedPeople = Math.round(totalFamilies * householdSize);
  const womenAndChildrenRatioPct = womenRatioFact?.value ?? 0;
  const beddingKitUnitCost = beddingFact?.value ?? 0;
  const beddingTotalCost = totalFamilies * beddingKitUnitCost;

  if (!familyFact) warnings.push('Family count not found in messages.');
  if (!householdFact) warnings.push('People per family not explicitly stated; defaulted to 5.');
  if (campFacts.length === 0) warnings.push('No open relief camps found in messages.');

  const campsRaw = campFacts.map((cf) => {
    const campName = cf.entityName || 'Unnamed Camp';
    const capacity = Math.max(0, Math.round(cf.value ?? 0));
    const restrictionFact = roadFacts.find(
      (rf) =>
        rf.entityName &&
        (campName.toLowerCase().includes(rf.entityName.toLowerCase()) ||
          rf.entityName.toLowerCase().includes(campName.toLowerCase()))
    );
    return {
      campName,
      capacity,
      sourceMessageId: cf.sourceMessageId,
      accessRestriction: restrictionFact
        ? restrictionFact.textValue || restrictionFact.restrictions.join(', ')
        : null,
    };
  });

  const totalCampCapacity = campsRaw.reduce((sum, c) => sum + c.capacity, 0);

  // Proportional allocation capped strictly at each camp's capacity
  const targetTotalToAllocate = Math.min(totalDisplacedPeople, totalCampCapacity);
  let remainingToAllocate = targetTotalToAllocate;

  const camps: CampAllocation[] = campsRaw.map((c, idx) => {
    let allocatedPeople = 0;
    if (totalCampCapacity > 0 && remainingToAllocate > 0) {
      if (idx === campsRaw.length - 1) {
        allocatedPeople = Math.min(c.capacity, remainingToAllocate);
      } else {
        const share = Math.round((c.capacity / totalCampCapacity) * targetTotalToAllocate);
        allocatedPeople = Math.min(c.capacity, share, remainingToAllocate);
      }
      remainingToAllocate -= allocatedPeople;
    }

    const allocatedFamilies =
      householdSize > 0 ? Math.round((allocatedPeople / householdSize) * 10) / 10 : 0;
    const womenAndChildrenCount = Math.round(
      allocatedPeople * (womenAndChildrenRatioPct / 100)
    );
    const generalPopulationCount = Math.max(0, allocatedPeople - womenAndChildrenCount);
    const separateSectionRequired =
      womenRatioFact?.restrictions.some((r) => /separate/i.test(r)) ||
      womenAndChildrenRatioPct > 0;

    return {
      campName: c.campName,
      capacity: c.capacity,
      allocatedPeople,
      allocatedFamilies,
      womenAndChildrenCount,
      generalPopulationCount,
      separateWomenChildrenSection: separateSectionRequired,
      utilizationPct: c.capacity > 0 ? Math.round((allocatedPeople / c.capacity) * 1000) / 10 : 0,
      accessRestriction: c.accessRestriction,
      sourceMessageId: c.sourceMessageId,
    };
  });

  // Distribute any leftover people due to rounding into camps with remaining capacity
  if (remainingToAllocate > 0) {
    for (const camp of camps) {
      if (remainingToAllocate <= 0) break;
      const room = camp.capacity - camp.allocatedPeople;
      if (room > 0) {
        const add = Math.min(room, remainingToAllocate);
        camp.allocatedPeople += add;
        camp.allocatedFamilies =
          householdSize > 0 ? Math.round((camp.allocatedPeople / householdSize) * 10) / 10 : 0;
        camp.womenAndChildrenCount = Math.round(
          camp.allocatedPeople * (womenAndChildrenRatioPct / 100)
        );
        camp.generalPopulationCount = Math.max(
          0,
          camp.allocatedPeople - camp.womenAndChildrenCount
        );
        camp.utilizationPct =
          camp.capacity > 0 ? Math.round((camp.allocatedPeople / camp.capacity) * 1000) / 10 : 0;
        remainingToAllocate -= add;
      }
    }
  }

  const totalAllocatedPeople = camps.reduce((sum, c) => sum + c.allocatedPeople, 0);
  const unhousedPeople = Math.max(0, totalDisplacedPeople - totalAllocatedPeople);

  if (unhousedPeople > 0) {
    warnings.push(
      `Camp capacity shortfall: ${unhousedPeople} displaced people exceed total camp capacity (${totalCampCapacity}).`
    );
  }

  const totalWomenAndChildren = camps.reduce((sum, c) => sum + c.womenAndChildrenCount, 0);

  let status: ValidationStatus = 'VALID';
  if (unhousedPeople > 0 || campFacts.length === 0) {
    status = 'WARNING';
  }

  return {
    totalFamilies,
    householdSize,
    totalDisplacedPeople,
    unhousedPeople,
    womenAndChildrenRatioPct,
    totalWomenAndChildren,
    totalCampCapacity,
    activeCampsCount: camps.length,
    beddingKitUnitCost,
    beddingTotalCost,
    camps,
    familyCountResolutionNote: familyFact?.resolutionNote || 'No family count extracted.',
    status,
    warnings,
  };
}
