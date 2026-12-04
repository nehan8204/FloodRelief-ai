import { Type, type Schema } from '@google/genai';
import type {
  CustomConstraintItem,
  ExtractedFact,
  OperationalPlan,
  PlanningArea,
  RawMessage,
  RejectedProposal,
} from '../../src/types/relief';
import type { TrackedModelClient } from '../ai/modelClient';
import { buildBudgetPlan } from '../planning/budget';
import { buildFoodPlan } from '../planning/food';
import { buildMedicalPlan } from '../planning/medical';
import { buildShelterPlan } from '../planning/shelter';
import { buildShiftsPlan } from '../planning/shifts';
import { buildTransportPlan } from '../planning/transport';
import {
  buildCoordinatorActions,
  buildDecisionExplanations,
  buildFiveDayMasterSchedule,
} from './masterPlanner';
import { validateOperationalPlan } from './validator';

interface CompiledConstraintAdjustment {
  constraintId: string;
  enforced: boolean;
  extraCostRs: number;
  extraFoodKgPerFamilyPerDay: number;
  maxTripsPerVehicleOverride: number | null;
  status: 'VALID' | 'WARNING' | 'REJECTED';
  note: string;
}

const CONSTRAINT_COMPILER_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      constraintId: { type: Type.STRING },
      enforced: { type: Type.BOOLEAN },
      extraCostRs: { type: Type.NUMBER },
      extraFoodKgPerFamilyPerDay: { type: Type.NUMBER },
      maxTripsPerVehicleOverride: { type: Type.NUMBER, nullable: true },
      status: { type: Type.STRING },
      note: { type: Type.STRING },
    },
    required: ['constraintId', 'enforced', 'extraCostRs', 'extraFoodKgPerFamilyPerDay', 'status', 'note'],
  },
};

/**
 * Compiles any novel unseen qualitative rules ("custom_constraint") via targeted area-tagged AI calls
 * ONLY when custom constraints exist in that area, then executes deterministic planning and validation.
 */
export async function buildCompleteOperationalPlan(
  acceptedFacts: ExtractedFact[],
  options?: {
    client?: TrackedModelClient;
    phase?: 'initial_run' | 'live_update';
    updateIndex?: number | null;
    maxRemainingModelCalls?: number;
    rawMessages?: RawMessage[];
    originalFacts?: ExtractedFact[];
    rejectedProposals?: RejectedProposal[];
  }
): Promise<OperationalPlan> {
  const durationFact = acceptedFacts.find((f) => f.factType === 'operation_duration');
  const priorityFact = acceptedFacts.find((f) => f.factType === 'shortfall_priority_rule');

  const operationDays = Math.max(1, Math.round(durationFact?.value ?? 5));
  const operationWindow = durationFact?.textValue || `${operationDays}-day operation`;
  const shortfallPriorityRule =
    priorityFact?.textValue ||
    'Priority order when supplies or funds fall short: (1) Life-safety medical & cold-chain, (2) Daily food rations, (3) Vulnerable shelter (women & children), (4) Bedding & transport logistics.';

  // Compile custom/unseen constraints using area-specific AI calls ONLY if present
  const customFacts = acceptedFacts.filter((f) => f.factType === 'custom_constraint');
  const customConstraints: CustomConstraintItem[] = [];

  if (customFacts.length > 0 && options?.client) {
    const byArea = new Map<PlanningArea, ExtractedFact[]>();
    for (const cf of customFacts) {
      const area: PlanningArea =
        cf.area === 'governance' ? 'shelter' : (cf.area as PlanningArea);
      const list = byArea.get(area) || [];
      list.push(cf);
      byArea.set(area, list);
    }

    let callsAllowed = options.maxRemainingModelCalls ?? 4;

    for (const [area, areaFacts] of byArea.entries()) {
      if (callsAllowed <= 0) {
        for (const af of areaFacts) {
          customConstraints.push({
            id: af.id,
            area,
            description: af.textValue || af.entityName || 'Custom operational rule',
            sourceMessageId: af.sourceMessageId,
            enforced: true,
            status: 'NEEDS REVIEW',
            note: 'Model call budget reached; flagged for coordinator review.',
          });
        }
        continue;
      }

      callsAllowed--;
      const res = await options.client.callJson<CompiledConstraintAdjustment[]>({
        areaTag: area,
        phase: options.phase ?? 'initial_run',
        updateIndex: options.updateIndex ?? null,
        systemInstruction:
          'You interpret novel operational constraints for a disaster relief area into concise structured enforcement notes and numeric adjustments if explicitly stated. Do not invent numbers.',
        prompt: `Evaluate these ${area} constraints:\n${areaFacts
          .map(
            (af) =>
              `- id=${af.id}, source=${af.sourceMessageId}, entity=${af.entityName ?? 'none'}, value=${
                af.value ?? 'none'
              } ${af.unit ?? ''}, rule="${af.textValue ?? ''}"`
          )
          .join('\n')}`,
        responseSchema: CONSTRAINT_COMPILER_SCHEMA,
      });

      if (res.ok && Array.isArray(res.data)) {
        for (const af of areaFacts) {
          const match = res.data.find((d) => d.constraintId === af.id);
          customConstraints.push({
            id: af.id,
            area,
            description: af.textValue || af.entityName || 'Custom operational rule',
            sourceMessageId: af.sourceMessageId,
            enforced: match?.enforced ?? true,
            status:
              match?.status === 'REJECTED' || match?.status === 'WARNING'
                ? match.status
                : 'VALID',
            note: match?.note || af.textValue || 'Constraint applied to operational plan.',
          });
        }
      } else {
        for (const af of areaFacts) {
          customConstraints.push({
            id: af.id,
            area,
            description: af.textValue || af.entityName || 'Custom operational rule',
            sourceMessageId: af.sourceMessageId,
            enforced: true,
            status: 'WARNING',
            note: af.textValue || 'Applied as advisory operational rule.',
          });
        }
      }
    }
  } else {
    for (const cf of customFacts) {
      const area: PlanningArea =
        cf.area === 'governance' ? 'shelter' : (cf.area as PlanningArea);
      customConstraints.push({
        id: cf.id,
        area,
        description: cf.textValue || cf.entityName || 'Custom operational rule',
        sourceMessageId: cf.sourceMessageId,
        enforced: true,
        status: 'VALID',
        note: cf.textValue || 'Applied as operational constraint.',
      });
    }
  }

  // Deterministic 6-module calculation pipeline
  const shelter = buildShelterPlan(acceptedFacts);
  const food = buildFoodPlan(
    acceptedFacts,
    shelter.totalFamilies,
    operationDays,
    operationWindow
  );
  const transport = buildTransportPlan(
    acceptedFacts,
    shelter.camps,
    food.totalFoodKg,
    shelter.totalDisplacedPeople
  );
  const coldVan = transport.vehicleAllocations.find(
    (v) => v.capabilities.includes('cold_box') && v.capabilities.includes('generator')
  );
  const medical = buildMedicalPlan(
    acceptedFacts,
    shelter.totalDisplacedPeople,
    shelter.totalFamilies,
    coldVan ? coldVan.vehicleName : null,
    transport.coldChainCompliant
  );
  const budget = buildBudgetPlan(acceptedFacts, shelter, food, transport, medical);
  const shifts = buildShiftsPlan(
    acceptedFacts,
    shelter.camps,
    medical,
    operationDays,
    operationWindow
  );

  const { validations, overallStatus } = validateOperationalPlan(
    acceptedFacts,
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
    customConstraints
  );

  const masterCtx = {
    operationDays,
    operationWindow,
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
    validations,
    acceptedFacts,
    originalFacts: options?.originalFacts,
    rawMessages: options?.rawMessages,
    rejectedProposals: options?.rejectedProposals,
  };

  const dailySchedule = buildFiveDayMasterSchedule(masterCtx);
  const coordinatorActions = buildCoordinatorActions(masterCtx);
  const decisionExplanations = buildDecisionExplanations(masterCtx);

  const unresolvedIssuesCount = validations.filter((v) => v.status !== 'VALID').length;

  return {
    generatedAt: new Date().toISOString(),
    operationDays,
    operationWindow,
    overallStatus,
    shortfallPriorityRule,
    summary: {
      totalFamilies: shelter.totalFamilies,
      totalPeople: shelter.totalDisplacedPeople,
      totalFoodKg: food.totalFoodKg,
      totalBudgetAvailable: budget.totalAvailableFunds,
      totalPlannedSpend: budget.totalPlannedExpenditure,
      activeCamps: shelter.activeCampsCount,
      availableVolunteers: shifts.totalVolunteersAvailable,
      requiredVolunteerShiftsPerDay: shifts.requiredVolunteerShiftsPerDay,
      unresolvedIssuesCount,
    },
    shelter,
    food,
    transport,
    medical,
    budget,
    shifts,
    dailySchedule,
    coordinatorActions,
    decisionExplanations,
    validations,
    customConstraints,
  };
}
