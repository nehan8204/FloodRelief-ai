import crypto from 'crypto';
import { APP_CONFIG } from '../config';
import { extractMessagesWithAI } from '../ai/extractor';
import { parseRawMessages } from '../ai/messageReader';
import { computeTokenSummary, TrackedModelClient } from '../ai/modelClient';
import type {
  LiveUpdateRecord,
  OperationalPlan,
  PlanningArea,
  SystemState,
} from '../../src/types/relief';
import { resolveConflicts } from './conflictResolver';
import { resolveAffectedAreas } from './dependencyManager';
import { buildCompleteOperationalPlan } from './planBuilder';
import { savePersistedState } from './stateStore';

function computePlanDiff(
  prev: OperationalPlan | null,
  next: OperationalPlan | null
): Array<{ field: string; area: PlanningArea; previous: string; updated: string }> {
  if (!prev || !next) return [];
  const diffs: Array<{ field: string; area: PlanningArea; previous: string; updated: string }> = [];

  const check = (
    field: string,
    area: PlanningArea,
    a: string | number,
    b: string | number
  ) => {
    if (String(a) !== String(b)) {
      diffs.push({ field, area, previous: String(a), updated: String(b) });
    }
  };

  check('Total Families', 'shelter', prev.shelter.totalFamilies, next.shelter.totalFamilies);
  check('Total Displaced People', 'shelter', prev.shelter.totalDisplacedPeople, next.shelter.totalDisplacedPeople);
  check('Bedding Cost', 'shelter', `Rs ${prev.shelter.beddingTotalCost.toLocaleString()}`, `Rs ${next.shelter.beddingTotalCost.toLocaleString()}`);
  check('Total Food (kg)', 'food', `${prev.food.totalFoodKg.toLocaleString()} kg`, `${next.food.totalFoodKg.toLocaleString()} kg`);
  check('Ration Price/kg', 'food', `Rs ${prev.food.rationPricePerKg}`, `Rs ${next.food.rationPricePerKg}`);
  check('Total Food Cost', 'food', `Rs ${prev.food.totalFoodCost.toLocaleString()}`, `Rs ${next.food.totalFoodCost.toLocaleString()}`);
  check('Total Trips', 'transport', prev.transport.totalTrips, next.transport.totalTrips);
  check('Transport Cost', 'transport', `Rs ${prev.transport.totalTransportCost.toLocaleString()}`, `Rs ${next.transport.totalTransportCost.toLocaleString()}`);
  check('Medicine Packs', 'medical', prev.medical.medicinePacksRequired, next.medical.medicinePacksRequired);
  check('Medical Cost', 'medical', `Rs ${prev.medical.totalMedicalCost.toLocaleString()}`, `Rs ${next.medical.totalMedicalCost.toLocaleString()}`);
  check('Total Planned Spend', 'budget', `Rs ${prev.budget.totalPlannedExpenditure.toLocaleString()}`, `Rs ${next.budget.totalPlannedExpenditure.toLocaleString()}`);
  check('Remaining Total Budget', 'budget', `Rs ${prev.budget.totalRemainingBalance.toLocaleString()}`, `Rs ${next.budget.totalRemainingBalance.toLocaleString()}`);
  check('Volunteers Available', 'shifts', prev.shifts.totalVolunteersAvailable, next.shifts.totalVolunteersAvailable);
  check('Required Shifts/Day', 'shifts', prev.shifts.requiredVolunteerShiftsPerDay, next.shifts.requiredVolunteerShiftsPerDay);

  return diffs;
}

function buildCompactContextSummary(state: SystemState): string {
  if (!state.plan) return '';
  const p = state.plan;
  const camps = p.shelter.camps.map((c) => `${c.campName}(cap=${c.capacity})`).join(', ');
  const fleet = p.transport.vehicleAllocations
    .map((v) => `${v.vehicleName}(count=${v.fleetCount},cap=${v.capacityKgPerTrip}kg,cost=${v.costPerTrip})`)
    .join(', ');
  const pools = p.budget.pools
    .map((b) => `${b.poolKey}:${b.allocatedLimit}[${b.restrictionLabel}]`)
    .join(', ');

  return [
    `Families=${p.shelter.totalFamilies}, Days=${p.operationDays}, RationKg/fam/day=${p.food.rationKgPerFamilyPerDay}, RationRs/kg=${p.food.rationPricePerKg}`,
    `Camps: ${camps}`,
    `Fleet: ${fleet}`,
    `Pools: ${pools}`,
    `Volunteers=${p.shifts.totalVolunteersAvailable}, MaxHours=${p.shifts.maxHoursPerVolunteerPerDay}`,
  ].join('\n');
}

export async function runInitialPack(
  rawText: string,
  sourceFilename: string
): Promise<SystemState> {
  const startMs = Date.now();
  const rawMessages = parseRawMessages(rawText, {
    startIndex: 1,
    phase: 'initial',
    updateNumber: null,
  });

  if (rawMessages.length === 0) {
    throw new Error('The provided text file does not contain any readable messages.');
  }

  const client = new TrackedModelClient();
  const extraction = await extractMessagesWithAI(client, rawMessages, {
    phase: 'initial_run',
    updateIndex: null,
  });

  const traces = client.getTraces();
  const tokenSummary = computeTokenSummary(traces);

  if (!extraction.ok) {
    const failedState: SystemState = {
      runId: `RUN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      sourceFilename,
      modelName: APP_CONFIG.modelName,
      modelJustification: APP_CONFIG.modelJustification,
      lastRunDurationMs: Date.now() - startMs,
      messages: rawMessages,
      extractedMessages: [],
      originalFacts: [],
      acceptedFacts: [],
      supersededFacts: [],
      rejectedProposals: [],
      plan: null,
      traces,
      updates: [],
      tokenSummary,
      lastError: extraction.error || 'AI extraction failed.',
    };
    savePersistedState(failedState);
    return failedState;
  }

  const resolved = resolveConflicts(rawMessages, extraction.results);
  const plan = await buildCompleteOperationalPlan(resolved.acceptedFacts, {
    client,
    phase: 'initial_run',
    updateIndex: null,
    maxRemainingModelCalls: 6,
    rawMessages,
    originalFacts: resolved.originalFacts,
    rejectedProposals: resolved.rejectedProposals,
  });

  const finalTraces = client.getTraces();
  const finalState: SystemState = {
    runId: `RUN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    sourceFilename,
    modelName: APP_CONFIG.modelName,
    modelJustification: APP_CONFIG.modelJustification,
    lastRunDurationMs: Date.now() - startMs,
    messages: rawMessages,
    extractedMessages: resolved.updatedMessages,
    originalFacts: resolved.originalFacts,
    acceptedFacts: resolved.acceptedFacts,
    supersededFacts: resolved.supersededFacts,
    rejectedProposals: resolved.rejectedProposals,
    plan,
    traces: finalTraces,
    updates: [],
    tokenSummary: computeTokenSummary(finalTraces),
    lastError: null,
  };

  savePersistedState(finalState);
  return finalState;
}

export async function processLiveUpdate(
  currentState: SystemState,
  rawMessageText: string
): Promise<{
  state: SystemState;
  updateRecord: LiveUpdateRecord;
}> {
  const startMs = Date.now();
  const previousPlan = currentState.plan;
  const updateIndex = currentState.updates.length + 1;

  if (!previousPlan) {
    throw new Error('Cannot apply a live update before an initial operational plan exists.');
  }

  const nextMsgIndex = currentState.messages.length + 1;
  const parsedIncoming = parseRawMessages(rawMessageText, {
    startIndex: nextMsgIndex,
    phase: 'update',
    updateNumber: updateIndex,
  });

  if (parsedIncoming.length === 0) {
    throw new Error('Incoming update message is empty.');
  }

  const incomingMsg = parsedIncoming[0];

  // Duplicate check
  const duplicate = currentState.messages.find(
    (m) => m.contentHash === incomingMsg.contentHash
  );
  if (duplicate) {
    const updateRecord: LiveUpdateRecord = {
      updateIndex,
      timestamp: new Date().toISOString(),
      rawMessage: incomingMsg.rawText,
      messageId: incomingMsg.id,
      status: 'duplicate',
      statusReason: `Duplicate of already processed ${duplicate.id}. Existing plan preserved.`,
      detectedChanges: [],
      affectedAreas: [],
      modelCallsUsed: 0,
      updateTokens: {
        callCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        usageMetadataComplete: true,
      },
      durationMs: Date.now() - startMs,
      planPreserved: true,
      diffSummary: [],
    };
    const nextState: SystemState = {
      ...currentState,
      updates: [...currentState.updates, updateRecord],
    };
    savePersistedState(nextState);
    return { state: nextState, updateRecord };
  }

  const client = new TrackedModelClient(currentState.traces);
  const extraction = await extractMessagesWithAI(client, [incomingMsg], {
    phase: 'live_update',
    updateIndex,
    existingContextSummary: buildCompactContextSummary(currentState),
  });

  const tracesAfterRead = client.getTraces();
  const tokenSummaryAfterRead = computeTokenSummary(tracesAfterRead);
  const updateTokensAfterRead =
    tokenSummaryAfterRead.updates.find((u) => u.updateIndex === updateIndex) ?? {
      callCount: client.getCallCountForUpdate(updateIndex),
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      usageMetadataComplete: false,
    };

  // Model error -> NEVER destroy previous valid plan!
  if (!extraction.ok || extraction.results.length === 0) {
    const errReason =
      extraction.error || 'Model failed to parse incoming message; previous valid plan preserved.';
    const updateRecord: LiveUpdateRecord = {
      updateIndex,
      timestamp: new Date().toISOString(),
      rawMessage: incomingMsg.rawText,
      messageId: incomingMsg.id,
      status: 'error',
      statusReason: errReason,
      detectedChanges: [],
      affectedAreas: [],
      modelCallsUsed: client.getCallCountForUpdate(updateIndex),
      updateTokens: updateTokensAfterRead,
      durationMs: Date.now() - startMs,
      planPreserved: true,
      diffSummary: [],
    };
    const safeState: SystemState = {
      ...currentState,
      traces: tracesAfterRead,
      tokenSummary: tokenSummaryAfterRead,
      updates: [...currentState.updates, updateRecord],
      lastError: errReason,
    };
    savePersistedState(safeState);
    return { state: safeState, updateRecord };
  }

  const incomingExtracted = extraction.results[0];

  // Irrelevant message -> log without modifying plan
  if (incomingExtracted.isIrrelevant) {
    const updateRecord: LiveUpdateRecord = {
      updateIndex,
      timestamp: new Date().toISOString(),
      rawMessage: incomingMsg.rawText,
      messageId: incomingMsg.id,
      status: 'irrelevant',
      statusReason: incomingExtracted.irrelevanceReason || 'Non-operational message.',
      detectedChanges: ['Non-operational message ignored'],
      affectedAreas: [],
      modelCallsUsed: client.getCallCountForUpdate(updateIndex),
      updateTokens: updateTokensAfterRead,
      durationMs: Date.now() - startMs,
      planPreserved: true,
      diffSummary: [],
    };
    const nextState: SystemState = {
      ...currentState,
      messages: [...currentState.messages, incomingMsg],
      extractedMessages: [...currentState.extractedMessages, incomingExtracted],
      traces: tracesAfterRead,
      tokenSummary: tokenSummaryAfterRead,
      updates: [...currentState.updates, updateRecord],
      lastError: null,
    };
    savePersistedState(nextState);
    return { state: nextState, updateRecord };
  }

  // Run conflict resolution across combined messages
  const allMessages = [...currentState.messages, incomingMsg];
  const allExtracted = [...currentState.extractedMessages, incomingExtracted];
  const resolved = resolveConflicts(allMessages, allExtracted);

  const newlyRejected = resolved.rejectedProposals.filter(
    (r) => r.messageId === incomingMsg.id
  );
  const affectedAreas = resolveAffectedAreas(
    incomingExtracted.facts,
    incomingExtracted.affectedAreas
  );

  // If the incoming message was rejected for violating an operational rule -> preserve previous valid plan!
  if (newlyRejected.length > 0) {
    const primaryRej = newlyRejected[0];
    const updateRecord: LiveUpdateRecord = {
      updateIndex,
      timestamp: new Date().toISOString(),
      rawMessage: incomingMsg.rawText,
      messageId: incomingMsg.id,
      status: 'rejected',
      statusReason: `${primaryRej.violatedRule}: ${primaryRej.rejectionReason}`,
      detectedChanges: incomingExtracted.facts.map(
        (f) => `${f.factType}: ${f.value ?? f.textValue ?? ''}`
      ),
      affectedAreas,
      modelCallsUsed: client.getCallCountForUpdate(updateIndex),
      updateTokens: updateTokensAfterRead,
      durationMs: Date.now() - startMs,
      planPreserved: true,
      diffSummary: [],
    };

    const preservedWithRejectionDecisions: OperationalPlan = {
      ...previousPlan,
      decisionExplanations: [
        ...previousPlan.decisionExplanations,
        ...newlyRejected.map((rej) => ({
          id: `DEC-REJECTED-${rej.messageId}`,
          area: 'transport' as const,
          title: `Rejected Proposal from ${rej.sender} (${rej.messageId})`,
          status: 'rejected' as const,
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
        })),
      ],
      coordinatorActions: [
        ...previousPlan.coordinatorActions,
        ...newlyRejected.map((rej) => ({
          id: `ACT-REJ-${rej.messageId}`,
          area: 'transport' as const,
          task: `Blocked unsafe/invalid proposal from ${rej.sender}`,
          quantity: rej.actualValue,
          destination: 'Rejected before plan mutation',
          deadline: 'Immediate hold',
          restriction: rej.violatedRule,
          status: 'Blocked' as const,
          sourceMessageId: rej.messageId,
          rationale: `${rej.rejectionReason} Previous valid plan preserved.`,
        })),
      ],
    };

    const nextState: SystemState = {
      ...currentState,
      messages: allMessages,
      extractedMessages: resolved.updatedMessages,
      originalFacts: resolved.originalFacts,
      acceptedFacts: resolved.acceptedFacts,
      supersededFacts: resolved.supersededFacts,
      rejectedProposals: resolved.rejectedProposals,
      plan: preservedWithRejectionDecisions, // Operational figures strictly preserved!
      traces: tracesAfterRead,
      tokenSummary: tokenSummaryAfterRead,
      updates: [...currentState.updates, updateRecord],
      lastError: null,
    };
    savePersistedState(nextState);
    return { state: nextState, updateRecord };
  }

  // Recompute operational plan (only remaining budget up to max 5 total calls in this update)
  const remainingCallBudget = Math.max(
    0,
    APP_CONFIG.maxUpdateModelCalls - client.getCallCountForUpdate(updateIndex)
  );
  const updatedPlan = await buildCompleteOperationalPlan(resolved.acceptedFacts, {
    client,
    phase: 'live_update',
    updateIndex,
    maxRemainingModelCalls: remainingCallBudget,
    rawMessages: allMessages,
    originalFacts: resolved.originalFacts,
    rejectedProposals: resolved.rejectedProposals,
  });

  const finalTraces = client.getTraces();
  const finalTokenSummary = computeTokenSummary(finalTraces);
  const finalUpdateTokens =
    finalTokenSummary.updates.find((u) => u.updateIndex === updateIndex) ??
    updateTokensAfterRead;

  const diffSummary = computePlanDiff(previousPlan, updatedPlan);
  const detectedChanges = incomingExtracted.facts.map((f) => {
    const valStr = f.value !== null ? `${f.value}${f.unit ? ' ' + f.unit : ''}` : f.textValue ?? '';
    return `${f.factType}${f.entityName ? ` (${f.entityName})` : ''}: ${valStr}`;
  });

  const updateRecord: LiveUpdateRecord = {
    updateIndex,
    timestamp: new Date().toISOString(),
    rawMessage: incomingMsg.rawText,
    messageId: incomingMsg.id,
    status: 'applied',
    statusReason:
      resolved.updatedMessages.find((m) => m.messageId === incomingMsg.id)?.statusReason ||
      'Operational plan updated and revalidated.',
    detectedChanges,
    affectedAreas,
    modelCallsUsed: client.getCallCountForUpdate(updateIndex),
    updateTokens: finalUpdateTokens,
    durationMs: Date.now() - startMs,
    planPreserved: false,
    diffSummary,
  };

  const finalState: SystemState = {
    ...currentState,
    messages: allMessages,
    extractedMessages: resolved.updatedMessages,
    originalFacts: resolved.originalFacts,
    acceptedFacts: resolved.acceptedFacts,
    supersededFacts: resolved.supersededFacts,
    rejectedProposals: resolved.rejectedProposals,
    plan: updatedPlan,
    traces: finalTraces,
    updates: [...currentState.updates, updateRecord],
    tokenSummary: finalTokenSummary,
    lastError: null,
  };

  savePersistedState(finalState);
  return { state: finalState, updateRecord };
}
