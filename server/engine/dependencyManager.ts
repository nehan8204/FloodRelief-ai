import type { ExtractedFact, PlanningArea } from '../../src/types/relief';

const ALL_AREAS: PlanningArea[] = [
  'shelter',
  'food',
  'transport',
  'medical',
  'budget',
  'shifts',
];

const FACT_TYPE_DEPENDENCIES: Record<string, PlanningArea[]> = {
  // Governance
  operation_duration: ['food', 'shelter', 'transport', 'medical', 'budget', 'shifts'],
  conflict_rule: ['shelter', 'food', 'transport', 'medical', 'budget', 'shifts'],
  fund_isolation_rule: ['budget', 'food', 'medical', 'shelter', 'transport'],
  shortfall_priority_rule: ['shelter', 'food', 'transport', 'medical', 'budget', 'shifts'],

  // Shelter & Population
  family_count: ['shelter', 'food', 'medical', 'transport', 'budget', 'shifts'],
  household_size: ['shelter', 'medical', 'transport', 'budget'],
  women_children_ratio: ['shelter'],
  camp_capacity: ['shelter', 'transport', 'shifts'],
  bedding_unit_cost: ['shelter', 'budget'],

  // Food
  ration_per_family_per_day: ['food', 'transport', 'budget'],
  ration_price_per_kg: ['food', 'budget'],
  food_delivery_fee: ['food', 'budget'],

  // Transport
  vehicle_spec: ['transport', 'budget', 'medical'],
  road_restriction: ['transport', 'shelter', 'medical'],
  proposed_transport_action: ['transport'],

  // Medical
  medicine_unit_cost: ['medical', 'budget'],
  doctor_availability: ['medical', 'shifts'],
  cold_chain_requirement: ['medical', 'transport'],

  // Budget
  budget_pool: ['budget', 'food', 'medical', 'shelter', 'transport'],
  budget_tranche: ['budget', 'food'],
  proposed_budget_transfer: ['budget'],

  // Shifts
  volunteer_count: ['shifts'],
  max_hours_per_volunteer: ['shifts'],
  camp_operating_hours: ['shifts', 'medical'],
  min_volunteers_per_camp_per_shift: ['shifts'],
};

/**
 * Computes all planning modules affected by a set of newly extracted facts
 * using both the canonical dependency graph and explicit AI-detected areas.
 */
export function resolveAffectedAreas(
  facts: ExtractedFact[],
  aiDetectedAreas: PlanningArea[] = []
): PlanningArea[] {
  const affected = new Set<PlanningArea>(aiDetectedAreas);

  for (const fact of facts) {
    if (fact.area !== 'governance' && ALL_AREAS.includes(fact.area as PlanningArea)) {
      affected.add(fact.area as PlanningArea);
    }

    const mapped = FACT_TYPE_DEPENDENCIES[fact.factType];
    if (mapped) {
      for (const area of mapped) {
        affected.add(area);
      }
    }

    // Custom constraints may mention cross-cutting concepts
    if (fact.factType === 'custom_constraint') {
      const desc = `${fact.entityName ?? ''} ${fact.textValue ?? ''}`.toLowerCase();
      if (/family|families|camp|bedding|shelter|tent|women|children/.test(desc)) {
        affected.add('shelter');
      }
      if (/food|ration|kg|meal|wheat|flour|rice/.test(desc)) {
        affected.add('food');
        affected.add('transport');
        affected.add('budget');
      }
      if (/truck|pickup|van|vehicle|road|bridge|fuel|trip|route|cargo/.test(desc)) {
        affected.add('transport');
        affected.add('budget');
      }
      if (/medic|doctor|clinic|vaccine|insulin|cold|health/.test(desc)) {
        affected.add('medical');
      }
      if (/rs|budget|fund|cost|price|rupee|donor|pool|money/.test(desc)) {
        affected.add('budget');
      }
      if (/volunteer|shift|hour|staff|roster|duty/.test(desc)) {
        affected.add('shifts');
      }
    }
  }

  return ALL_AREAS.filter((area) => affected.has(area));
}
