import type {
  ExtractedFact,
  FoodDailyDispatch,
  FoodPlan,
  ValidationStatus,
} from '../../src/types/relief';
import { buildOperationDateLabels, parseDayNumberFromString } from './dateUtils';

export function buildFoodPlan(
  acceptedFacts: ExtractedFact[],
  families: number,
  operationDays: number,
  operationWindow = `${operationDays}-day operation`
): FoodPlan {
  const warnings: string[] = [];

  const rationFact = acceptedFacts.find((f) => f.factType === 'ration_per_family_per_day');
  const priceFact = acceptedFacts.find((f) => f.factType === 'ration_price_per_kg');
  const deliveryFeeFact = acceptedFacts.find((f) => f.factType === 'food_delivery_fee');
  const foodPoolFact = acceptedFacts.find(
    (f) => f.factType === 'budget_pool' && (f.entityName ?? '').toLowerCase().includes('food')
  );
  const trancheFacts = acceptedFacts.filter(
    (f) => f.factType === 'budget_tranche' && (f.entityName ?? '').toLowerCase().includes('food')
  );

  const rationKgPerFamilyPerDay = rationFact?.value ?? 0;
  const rationPricePerKg = priceFact?.value ?? 0;
  const deliveryFree =
    priceFact?.restrictions.some((r) => /delivery_free|free/i.test(r)) ||
    /delivery free|free delivery/i.test(priceFact?.textValue ?? '');
  const deliveryFee = deliveryFree ? 0 : (deliveryFeeFact?.value ?? 0);

  if (!rationFact) warnings.push('Daily family ration (kg) was not found in messages.');
  if (!priceFact) warnings.push('Ration supplier price per kg was not found in messages.');

  const dailyFoodKg = Math.round(families * rationKgPerFamilyPerDay * 100) / 100;
  const totalFoodKg = Math.round(dailyFoodKg * operationDays * 100) / 100;
  const totalFoodCost = Math.round(totalFoodKg * rationPricePerKg + deliveryFee);

  const foodBudgetPool = foodPoolFact?.value ?? 0;
  const remainingFoodBudget = foodBudgetPool - totalFoodCost;

  const tranches = trancheFacts.map((tf) => ({
    amount: tf.value ?? 0,
    releaseDate: tf.textValue || 'Unspecified date',
    sourceMessageId: tf.sourceMessageId,
  }));

  const dateLabels = buildOperationDateLabels(operationWindow, operationDays);
  const dailyFoodSchedule: FoodDailyDispatch[] = [];
  let cumulativeKg = 0;
  let cumulativeCost = 0;

  for (let i = 0; i < operationDays; i++) {
    const dayNumber = i + 1;
    const dateLabel = dateLabels[i] || `Day ${String(dayNumber).padStart(2, '0')}`;
    const dayOfMonth = parseDayNumberFromString(dateLabel);
    const dailyCost =
      Math.round(dailyFoodKg * rationPricePerKg) + (i === 0 ? Math.round(deliveryFee) : 0);
    cumulativeKg = Math.round((cumulativeKg + dailyFoodKg) * 100) / 100;
    cumulativeCost += dailyCost;

    let trancheReleasedSoFar: number | null = null;
    if (tranches.length > 0) {
      let sumReleased = 0;
      for (const tr of tranches) {
        const trDay = parseDayNumberFromString(tr.releaseDate);
        if (trDay === null || dayOfMonth === null) {
          if (i === 0 || tranches.indexOf(tr) === 0) sumReleased += tr.amount;
        } else if (trDay <= dayOfMonth) {
          sumReleased += tr.amount;
        }
      }
      trancheReleasedSoFar = sumReleased;
    } else if (foodBudgetPool > 0) {
      trancheReleasedSoFar = foodBudgetPool;
    }

    const cashflowNote =
      trancheReleasedSoFar !== null
        ? cumulativeCost <= trancheReleasedSoFar
          ? `Covered by released funds (Rs ${trancheReleasedSoFar.toLocaleString()} available)`
          : `Requires tranche release (+Rs ${(cumulativeCost - trancheReleasedSoFar).toLocaleString()})`
        : 'Food pool not specified';

    dailyFoodSchedule.push({
      dayNumber,
      dateLabel,
      dailyKg: dailyFoodKg,
      cumulativeKg,
      dailyCost,
      cumulativeCost,
      trancheReleasedSoFar,
      cashflowNote,
    });
  }

  let trancheStatusNote = 'No staged tranche schedule specified.';
  if (tranches.length > 0) {
    const firstTranche = tranches[0].amount;
    if (totalFoodCost <= firstTranche) {
      trancheStatusNote = `Full ${operationDays}-day food cost (Rs ${totalFoodCost.toLocaleString()}) is covered immediately by initial release (Rs ${firstTranche.toLocaleString()} on ${tranches[0].releaseDate}).`;
    } else if (totalFoodCost <= foodBudgetPool) {
      const daysCoveredByInitial =
        dailyFoodKg * rationPricePerKg > 0
          ? Math.floor(firstTranche / (dailyFoodKg * rationPricePerKg))
          : 0;
      trancheStatusNote = `Staged purchasing required: initial tranche (Rs ${firstTranche.toLocaleString()} on ${tranches[0].releaseDate}) covers ${daysCoveredByInitial} days; remaining cost settled upon subsequent tranche release.`;
      if (daysCoveredByInitial < operationDays - 1) {
        warnings.push(
          `Cashflow timing notice: initial food tranche covers ${daysCoveredByInitial} of ${operationDays} days before next release.`
        );
      }
    } else {
      trancheStatusNote = `Food cost (Rs ${totalFoodCost.toLocaleString()}) exceeds total food-only pool (Rs ${foodBudgetPool.toLocaleString()}).`;
    }
  }

  let status: ValidationStatus = 'VALID';
  if (foodBudgetPool > 0 && remainingFoodBudget < 0) {
    status = 'REJECTED';
    warnings.push(
      `Food budget deficit: planned spend Rs ${totalFoodCost.toLocaleString()} exceeds food-only pool Rs ${foodBudgetPool.toLocaleString()} by Rs ${Math.abs(
        remainingFoodBudget
      ).toLocaleString()}.`
    );
  } else if (warnings.length > 0) {
    status = 'WARNING';
  }

  return {
    families,
    rationKgPerFamilyPerDay,
    operationDays,
    dailyFoodKg,
    totalFoodKg,
    rationPricePerKg,
    deliveryFee,
    deliveryFree,
    totalFoodCost,
    foodBudgetPool,
    remainingFoodBudget,
    tranches,
    dailyFoodSchedule,
    trancheStatusNote,
    priceSourceMessageId: priceFact?.sourceMessageId || 'N/A',
    status,
    warnings,
  };
}
