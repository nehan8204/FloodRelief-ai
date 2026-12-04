import type { SystemState, TokenTotals } from '../../src/types/relief';

function formatTokenLine(label: string, totals: TokenTotals): string {
  if (totals.callCount === 0) {
    return `${label}: 0 model calls (0 tokens)`;
  }
  if (!totals.usageMetadataComplete) {
    return `${label}: ${totals.callCount} calls | Input=${totals.inputTokens ?? 'Unavailable (provider omitted)'} | Output=${totals.outputTokens ?? 'Unavailable (provider omitted)'} | Total=${totals.totalTokens ?? 'Unavailable (provider omitted)'}`;
  }
  return `${label}: ${totals.callCount} calls | Input=${totals.inputTokens} | Output=${totals.outputTokens} | Total=${totals.totalTokens}`;
}

export function formatTraceText(state: SystemState): string {
  const lines: string[] = [];
  lines.push('================================================================================');
  lines.push('FLOODRELIEF AI — MODEL EXECUTION TRACE & AUDIT LOG');
  lines.push('================================================================================');
  lines.push(`Run ID:        ${state.runId ?? 'N/A'}`);
  lines.push(`Source File:   ${state.sourceFilename ?? 'N/A'}`);
  lines.push(`Model:         ${state.modelName}`);
  lines.push(`Justification: ${state.modelJustification}`);
  lines.push(`Plan Status:   ${state.plan?.overallStatus ?? 'NO PLAN'}`);
  lines.push('');

  if (state.traces.length === 0) {
    lines.push('No model calls recorded.');
  } else {
    for (const t of state.traces) {
      const phaseLabel =
        t.phase === 'initial_run' ? 'INITIAL RUN' : `LIVE UPDATE #${t.updateIndex ?? '?'}`;
      lines.push(`--------------------------------------------------------------------------------`);
      lines.push(
        `Call #${t.callNumber} | Phase: ${phaseLabel} | Model: ${t.model} | Area: ${t.areaTag} | Status: ${t.status.toUpperCase()} (${t.latencyMs} ms)`
      );
      if (t.usageMetadataAvailable) {
        lines.push(
          `Tokens (Provider UsageMetadata): Input=${t.inputTokens ?? 'N/A'}, Output=${t.outputTokens ?? 'N/A'}, Total=${t.totalTokens ?? 'N/A'}`
        );
      } else {
        lines.push('Tokens (Provider UsageMetadata): Unavailable from provider response');
      }
      if (t.errorMessage) {
        lines.push(`Error: ${t.errorMessage}`);
      }
      lines.push('Input:');
      lines.push(t.input);
      lines.push('Output:');
      lines.push(t.output || '(empty)');
      lines.push('');
    }
  }

  if (state.rejectedProposals.length > 0) {
    lines.push('================================================================================');
    lines.push('REJECTED MESSAGES & OPERATIONAL RULE VIOLATIONS');
    lines.push('================================================================================');
    for (const r of state.rejectedProposals) {
      lines.push(`[${r.messageId}] Sender: ${r.sender} (${r.messageDate})`);
      lines.push(`Message:        ${r.rawText}`);
      lines.push(`Violated Rule:  ${r.violatedRule}`);
      lines.push(`Actual Value:   ${r.actualValue}`);
      lines.push(`Permitted:      ${r.permittedValue}`);
      lines.push(`Rule Source:    ${r.sourceRuleReference}`);
      lines.push(`Plan Preserved: ${r.planPreserved ? 'YES' : 'NO'}`);
      lines.push('');
    }
  }

  lines.push('================================================================================');
  lines.push('TOKEN USAGE SUMMARY (PROVIDER-REPORTED ONLY)');
  lines.push('================================================================================');
  lines.push(formatTokenLine('Initial Full Run Total', state.tokenSummary.initialRun));
  for (const upd of state.tokenSummary.updates) {
    lines.push(formatTokenLine(`Live Update #${upd.updateIndex} Total`, upd));
  }
  lines.push(formatTokenLine('Grand Total (All Calls)', state.tokenSummary.grandTotal));
  lines.push('================================================================================');

  return lines.join('\n');
}

export function formatHumanOperationalReport(state: SystemState): string {
  const plan = state.plan;
  if (!plan) {
    return 'No operational plan has been generated yet.';
  }

  const lines: string[] = [];
  lines.push('FLOODRELIEF AI — 5-DAY OPERATIONAL RELIEF PLAN');
  lines.push(`Generated: ${plan.generatedAt} | Window: ${plan.operationWindow} (${plan.operationDays} days)`);
  lines.push(`Overall Validation Status: ${plan.overallStatus}`);
  lines.push(`Priority Rule: ${plan.shortfallPriorityRule}`);
  lines.push('');

  lines.push('1. SHELTER & ACCOMMODATION');
  lines.push(
    `   Families: ${plan.shelter.totalFamilies} | People: ${plan.shelter.totalDisplacedPeople} (${plan.shelter.householdSize}/family) | Women & Children: ${plan.shelter.totalWomenAndChildren} (${plan.shelter.womenAndChildrenRatioPct}%)`
  );
  lines.push(`   Resolution Note: ${plan.shelter.familyCountResolutionNote}`);
  lines.push(`   Bedding Kits: ${plan.shelter.totalFamilies} @ Rs ${plan.shelter.beddingKitUnitCost.toLocaleString()} = Rs ${plan.shelter.beddingTotalCost.toLocaleString()}`);
  for (const c of plan.shelter.camps) {
    lines.push(
      `   - ${c.campName}: ${c.allocatedPeople}/${c.capacity} people (${c.utilizationPct}%) | Women & Children Section: ${c.womenAndChildrenCount} | General: ${c.generalPopulationCount}${c.accessRestriction ? ` | Access: ${c.accessRestriction}` : ''}`
    );
  }
  lines.push('');

  lines.push('2. FOOD RATIONS');
  lines.push(
    `   Daily: ${plan.food.dailyFoodKg.toLocaleString()} kg (${plan.food.families} families x ${plan.food.rationKgPerFamilyPerDay} kg/day) | 5-Day Total: ${plan.food.totalFoodKg.toLocaleString()} kg`
  );
  lines.push(
    `   Price: Rs ${plan.food.rationPricePerKg}/kg (${plan.food.deliveryFree ? 'Free Delivery' : `Delivery Rs ${plan.food.deliveryFee}`}) | Total Food Cost: Rs ${plan.food.totalFoodCost.toLocaleString()}`
  );
  lines.push(
    `   Food Pool: Rs ${plan.food.foodBudgetPool.toLocaleString()} | Remaining: Rs ${plan.food.remainingFoodBudget.toLocaleString()}`
  );
  lines.push(`   Tranches: ${plan.food.trancheStatusNote}`);
  lines.push('');

  lines.push('3. TRANSPORT & LOGISTICS');
  lines.push(`   Total Trips: ${plan.transport.totalTrips} (Truck trips: ${plan.transport.totalTruckTrips}) | Transport Cost: Rs ${plan.transport.totalTransportCost.toLocaleString()}`);
  lines.push(`   Cold Chain: ${plan.transport.coldChainNote}`);
  for (const v of plan.transport.vehicleAllocations) {
    lines.push(
      `   - ${v.vehicleName}: ${v.assignedTrips} trip(s), ${v.assignedCargoKg} kg (${v.capacityUtilizationPct}% cap), Rs ${v.totalCost.toLocaleString()} -> Camps: ${v.assignedCamps.join(', ')}`
    );
  }
  lines.push('');

  lines.push('4. MEDICAL OPERATIONS');
  lines.push(
    `   Packs: ${plan.medical.medicinePacksRequired} @ Rs ${plan.medical.medicineUnitCost} = Rs ${plan.medical.totalMedicalCost.toLocaleString()} | Pool: Rs ${plan.medical.medicalBudgetPool.toLocaleString()} | Remaining: Rs ${plan.medical.remainingMedicalBudget.toLocaleString()}`
  );
  lines.push(`   Doctor: ${plan.medical.doctorName ?? 'Unspecified'} (${plan.medical.doctorAvailabilityWindow})`);
  lines.push(`   Cold-Chain Vehicle: ${plan.medical.coldChainVehicleAssigned ?? 'None'}`);
  lines.push('');

  lines.push('5. RESTRICTED BUDGET POOLS (NO CROSS-POOL TRANSFERS)');
  for (const p of plan.budget.pools) {
    lines.push(
      `   - ${p.poolLabel} [${p.restrictionLabel}]: Limit Rs ${p.allocatedLimit.toLocaleString()} | Planned Rs ${p.plannedExpenditure.toLocaleString()} | Remaining Rs ${p.remainingBalance.toLocaleString()} (${p.status})`
    );
  }
  lines.push('');

  lines.push('6. VOLUNTEER SHIFTS');
  lines.push(
    `   Volunteers: ${plan.shifts.totalVolunteersAvailable} | Max Hours: ${plan.shifts.maxHoursPerVolunteerPerDay}h/day | Shifts: ${plan.shifts.shiftsPerDay} x ${plan.shifts.shiftDurationHours}h (${plan.shifts.campOperatingWindow})`
  );
  lines.push(
    `   Required: ${plan.shifts.requiredVolunteerShiftsPerDay}/day | Available: ${plan.shifts.availableVolunteerShiftsPerDay}/day | Balance: ${plan.shifts.staffingSurplusOrDeficit}`
  );
  lines.push(`   Doctor Coverage: ${plan.shifts.doctorCoverageSummary}`);
  lines.push('');

  lines.push('7. FIVE-DAY MASTER SCHEDULE');
  for (const day of plan.dailySchedule) {
    const tripsToday = day.vehicleDeliveries.reduce((s, v) => s + v.tripsToday, 0);
    lines.push(
      `   Day ${String(day.dayNumber).padStart(2, '0')} (${day.dateLabel}) [${day.readinessStatus}] | Food: ${day.foodDispatch.dailyKg} kg (cum ${day.foodDispatch.cumulativeKg} kg) | Trips: ${tripsToday} | Expense: Rs ${day.dailyExpenseRs.toLocaleString()} | Shifts: ${day.volunteerShifts.assignedPerDay}/${day.volunteerShifts.requiredPerDay}`
    );
    if (day.warnings.length > 0) {
      lines.push(`      Warnings: ${day.warnings.join(' ; ')}`);
    }
  }
  lines.push('');

  lines.push('8. VALIDATION CHECKS');
  for (const v of plan.validations) {
    lines.push(`   [${v.status}] ${v.rule} -> Actual: ${v.actualValue} (Source: ${v.sourceMessageOrRule})`);
  }

  return lines.join('\n');
}
