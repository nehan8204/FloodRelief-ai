import type {
  BudgetPlan,
  BudgetPoolStatus,
  ExtractedFact,
  FoodPlan,
  MedicalPlan,
  ShelterPlan,
  TransportPlan,
  ValidationStatus,
} from '../../src/types/relief';

export function buildBudgetPlan(
  acceptedFacts: ExtractedFact[],
  shelter: ShelterPlan,
  food: FoodPlan,
  transport: TransportPlan,
  medical: MedicalPlan
): BudgetPlan {
  const warnings: string[] = [];

  const poolFacts = acceptedFacts.filter((f) => f.factType === 'budget_pool');
  const isolationFact = acceptedFacts.find(
    (f) =>
      f.factType === 'fund_isolation_rule' ||
      f.restrictions.some((r) => /no_cross_pool/i.test(r))
  );
  const crossPoolTransfersAllowed = !isolationFact;

  const findPool = (pattern: RegExp): ExtractedFact | undefined =>
    poolFacts.find((p) => pattern.test((p.entityName ?? '').toLowerCase()));

  const foodPool = findPool(/food/);
  const medPool = findPool(/medical|med/);
  const shelterTransportPool = findPool(/shelter.*transport|transport.*shelter|shelter_and_transport/);
  const separateShelterPool = !shelterTransportPool ? findPool(/shelter/) : undefined;
  const separateTransportPool = !shelterTransportPool ? findPool(/transport/) : undefined;

  const pools: BudgetPoolStatus[] = [];

  if (foodPool) {
    const limit = foodPool.value ?? 0;
    const spend = food.totalFoodCost;
    const rem = limit - spend;
    pools.push({
      poolKey: 'food',
      poolLabel: 'Food Relief Pool',
      restrictionLabel: foodPool.restrictions.join(', ') || 'food_only',
      allocatedLimit: limit,
      plannedExpenditure: spend,
      remainingBalance: rem,
      utilizationPct: limit > 0 ? Math.round((spend / limit) * 1000) / 10 : 0,
      status: rem < 0 ? 'REJECTED' : 'VALID',
      lineItems: [
        {
          label: `Food rations (${food.totalFoodKg.toLocaleString()} kg @ Rs ${food.rationPricePerKg}/kg)`,
          amount: food.totalFoodCost,
          area: 'food',
        },
      ],
      sourceMessageIds: [foodPool.sourceMessageId],
    });
  }

  if (medPool) {
    const limit = medPool.value ?? 0;
    const spend = medical.totalMedicalCost;
    const rem = limit - spend;
    pools.push({
      poolKey: 'medical',
      poolLabel: 'Medical Relief Pool',
      restrictionLabel: medPool.restrictions.join(', ') || 'medical_only',
      allocatedLimit: limit,
      plannedExpenditure: spend,
      remainingBalance: rem,
      utilizationPct: limit > 0 ? Math.round((spend / limit) * 1000) / 10 : 0,
      status: rem < 0 ? 'REJECTED' : 'VALID',
      lineItems: [
        {
          label: `Medicine packs (${medical.medicinePacksRequired.toLocaleString()} @ Rs ${medical.medicineUnitCost})`,
          amount: medical.totalMedicalCost,
          area: 'medical',
        },
      ],
      sourceMessageIds: [medPool.sourceMessageId],
    });
  }

  if (shelterTransportPool) {
    const limit = shelterTransportPool.value ?? 0;
    const spend = shelter.beddingTotalCost + transport.totalTransportCost;
    const rem = limit - spend;
    pools.push({
      poolKey: 'shelter_and_transport',
      poolLabel: 'Shelter & Transport Pool',
      restrictionLabel:
        shelterTransportPool.restrictions.join(', ') || 'shelter_and_transport_only',
      allocatedLimit: limit,
      plannedExpenditure: spend,
      remainingBalance: rem,
      utilizationPct: limit > 0 ? Math.round((spend / limit) * 1000) / 10 : 0,
      status: rem < 0 ? 'REJECTED' : 'VALID',
      lineItems: [
        {
          label: `Bedding kits (${shelter.totalFamilies} families @ Rs ${shelter.beddingKitUnitCost.toLocaleString()})`,
          amount: shelter.beddingTotalCost,
          area: 'shelter',
        },
        {
          label: `Fleet dispatch (${transport.totalTrips} trips across ${transport.vehicleAllocations.length} vehicle types)`,
          amount: transport.totalTransportCost,
          area: 'transport',
        },
      ],
      sourceMessageIds: [shelterTransportPool.sourceMessageId],
    });
  } else {
    if (separateShelterPool) {
      const limit = separateShelterPool.value ?? 0;
      const spend = shelter.beddingTotalCost;
      const rem = limit - spend;
      pools.push({
        poolKey: 'shelter',
        poolLabel: 'Shelter Pool',
        restrictionLabel: separateShelterPool.restrictions.join(', ') || 'shelter_only',
        allocatedLimit: limit,
        plannedExpenditure: spend,
        remainingBalance: rem,
        utilizationPct: limit > 0 ? Math.round((spend / limit) * 1000) / 10 : 0,
        status: rem < 0 ? 'REJECTED' : 'VALID',
        lineItems: [
          {
            label: `Bedding kits (${shelter.totalFamilies} families)`,
            amount: shelter.beddingTotalCost,
            area: 'shelter',
          },
        ],
        sourceMessageIds: [separateShelterPool.sourceMessageId],
      });
    }
    if (separateTransportPool) {
      const limit = separateTransportPool.value ?? 0;
      const spend = transport.totalTransportCost;
      const rem = limit - spend;
      pools.push({
        poolKey: 'transport',
        poolLabel: 'Transport Pool',
        restrictionLabel: separateTransportPool.restrictions.join(', ') || 'transport_only',
        allocatedLimit: limit,
        plannedExpenditure: spend,
        remainingBalance: rem,
        utilizationPct: limit > 0 ? Math.round((spend / limit) * 1000) / 10 : 0,
        status: rem < 0 ? 'REJECTED' : 'VALID',
        lineItems: [
          {
            label: `Fleet dispatch (${transport.totalTrips} trips)`,
            amount: transport.totalTransportCost,
            area: 'transport',
          },
        ],
        sourceMessageIds: [separateTransportPool.sourceMessageId],
      });
    }
  }

  for (const pool of pools) {
    if (pool.remainingBalance < 0) {
      warnings.push(
        `Pool "${pool.poolLabel}" is over-budget by Rs ${Math.abs(
          pool.remainingBalance
        ).toLocaleString()} (cross-pool transfers prohibited).`
      );
    }
  }

  const totalAvailableFunds = pools.reduce((s, p) => s + p.allocatedLimit, 0);
  const totalPlannedExpenditure = pools.reduce((s, p) => s + p.plannedExpenditure, 0);
  const totalRemainingBalance = totalAvailableFunds - totalPlannedExpenditure;

  let status: ValidationStatus = 'VALID';
  if (pools.some((p) => p.status === 'REJECTED')) {
    status = 'REJECTED';
  } else if (warnings.length > 0 || pools.length === 0) {
    status = 'WARNING';
  }

  return {
    totalAvailableFunds,
    totalPlannedExpenditure,
    totalRemainingBalance,
    crossPoolTransfersAllowed,
    pools,
    status,
    warnings,
  };
}
