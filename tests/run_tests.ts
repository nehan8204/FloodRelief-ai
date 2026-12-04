import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { parseRawMessages } from '../server/ai/messageReader';
import { resolveConflicts } from '../server/engine/conflictResolver';
import { resolveAffectedAreas } from '../server/engine/dependencyManager';
import { buildCompleteOperationalPlan } from '../server/engine/planBuilder';
import {
  buildVehicleSimulations,
  computeTopologyLayout,
  evaluateVehicleAtSimTime,
} from '../src/utils/transportSimMath';
import type { ExtractedFact, ExtractedMessageResult } from '../src/types/relief';

function makeFact(partial: Partial<ExtractedFact> & Pick<ExtractedFact, 'id' | 'sourceMessageId' | 'area' | 'factType'>): ExtractedFact {
  return {
    sender: 'Test Sender',
    messageDate: '15 Nov',
    effectiveDate: null,
    entityName: null,
    value: null,
    secondaryValue: null,
    tertiaryValue: null,
    unit: null,
    textValue: null,
    capabilities: [],
    restrictions: [],
    replacesEarlierFact: false,
    uncertaintyFlag: false,
    isProposal: false,
    status: 'accepted',
    resolutionNote: '',
    ...partial,
  };
}

async function runTests() {
  let passed = 0;

  // 1. Test Message Reader on external sample_pack.txt
  const sampleText = fs.readFileSync(path.resolve(process.cwd(), 'data/sample_pack.txt'), 'utf-8');
  const parsed = parseRawMessages(sampleText);
  assert.strictEqual(parsed.length, 12, 'Should parse exactly 12 messages from data/sample_pack.txt');
  assert.ok(parsed[0].rawText.includes('District Relief Office'), 'Preserves exact sender text');
  assert.ok(parsed[5].rawText.includes('Purana rate khatam'), 'Preserves exact Roman Urdu text');
  passed++;
  console.log('✓ Test 1: Message Reader parses external .txt pack accurately without modification');

  // 2. Test Conflict Resolution (higher family count rule + outdated price + wrong transport proposal + irrelevant)
  const fakeMessages = parseRawMessages(`
    1. Office, email, 14 Nov: Camp A holds 250, Camp B holds 200, Camp C holds 150. 96 families, 5 people/family.
    2. Director, email, 14 Nov: 5 days. 3 kg/day. Higher family count wins. No cross-pool transfer.
    3. Donor, email, 15 Nov: Food fund Rs 900,000 food only.
    4. Finance, email, 15 Nov: Medical Rs 300,000 medical only. Shelter & transport Rs 450,000. Bedding Rs 2,500/family. Med Rs 350/person.
    5. Supplier, WhatsApp, 10 Nov: Rate Rs 220/kg.
    6. Supplier, WhatsApp, 16 Nov: New rate Rs 260/kg, old rate ended.
    7. Fleet, email, 15 Nov: 2 trucks 1000kg Rs 18000; 1 pickup 600kg Rs 8000; 1 van cold box generator 300kg Rs 10000.
    8. Driver, WhatsApp, 16 Nov: Camp C pickup only.
    9. Med, WhatsApp, 16 Nov: Dr Sana until 6pm. Cold box with power required.
    10. Vol, email, 16 Nov: 24 volunteers, max 8h, 2 shifts of 6h (8am-8pm), min 4/camp/shift.
    11. Village, WhatsApp, 17 Nov: 112 families arrived.
    12. News, WhatsApp, 17 Nov: Can we film tomorrow?
  `);

  const extracted: ExtractedMessageResult[] = [
    {
      messageId: 'MSG-001', sender: 'Office', channel: 'email', messageDate: '14 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'shelter', affectedAreas: ['shelter'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F1', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'camp_capacity', entityName: 'Camp A', value: 250 }),
        makeFact({ id: 'F2', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'camp_capacity', entityName: 'Camp B', value: 200 }),
        makeFact({ id: 'F3', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'camp_capacity', entityName: 'Camp C', value: 150 }),
        makeFact({ id: 'F4', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'women_children_ratio', value: 70, restrictions: ['separate_women_children'] }),
        makeFact({ id: 'F5', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'family_count', value: 96 }),
        makeFact({ id: 'F6', sourceMessageId: 'MSG-001', sender: 'Office', messageDate: '14 Nov', area: 'shelter', factType: 'household_size', value: 5 }),
      ],
    },
    {
      messageId: 'MSG-002', sender: 'Director', channel: 'email', messageDate: '14 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'governance', affectedAreas: ['food', 'budget', 'shelter'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F7', sourceMessageId: 'MSG-002', sender: 'Director', messageDate: '14 Nov', area: 'governance', factType: 'operation_duration', value: 5, textValue: '20 to 24 Nov' }),
        makeFact({ id: 'F8', sourceMessageId: 'MSG-002', sender: 'Director', messageDate: '14 Nov', area: 'food', factType: 'ration_per_family_per_day', value: 3 }),
        makeFact({ id: 'F9', sourceMessageId: 'MSG-002', sender: 'Director', messageDate: '14 Nov', area: 'governance', factType: 'conflict_rule', textValue: 'higher_family_count' }),
        makeFact({ id: 'F10', sourceMessageId: 'MSG-002', sender: 'Director', messageDate: '14 Nov', area: 'budget', factType: 'fund_isolation_rule', restrictions: ['no_cross_pool_transfer'] }),
      ],
    },
    {
      messageId: 'MSG-003', sender: 'Donor', channel: 'email', messageDate: '15 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'budget', affectedAreas: ['budget', 'food'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F11', sourceMessageId: 'MSG-003', sender: 'Donor', messageDate: '15 Nov', area: 'budget', factType: 'budget_pool', entityName: 'food', value: 900000, restrictions: ['food_only'] }),
        makeFact({ id: 'F12', sourceMessageId: 'MSG-003', sender: 'Donor', messageDate: '15 Nov', area: 'budget', factType: 'budget_tranche', entityName: 'food', value: 500000, textValue: '20 Nov' }),
        makeFact({ id: 'F13', sourceMessageId: 'MSG-003', sender: 'Donor', messageDate: '15 Nov', area: 'budget', factType: 'budget_tranche', entityName: 'food', value: 400000, textValue: '24 Nov' }),
      ],
    },
    {
      messageId: 'MSG-004', sender: 'Finance', channel: 'email', messageDate: '15 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'budget', affectedAreas: ['budget', 'medical', 'shelter'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F14', sourceMessageId: 'MSG-004', sender: 'Finance', messageDate: '15 Nov', area: 'budget', factType: 'budget_pool', entityName: 'medical', value: 300000, restrictions: ['medical_only'] }),
        makeFact({ id: 'F15', sourceMessageId: 'MSG-004', sender: 'Finance', messageDate: '15 Nov', area: 'budget', factType: 'budget_pool', entityName: 'shelter_and_transport', value: 450000, restrictions: ['shelter_and_transport_only'] }),
        makeFact({ id: 'F16', sourceMessageId: 'MSG-004', sender: 'Finance', messageDate: '15 Nov', area: 'shelter', factType: 'bedding_unit_cost', value: 2500 }),
        makeFact({ id: 'F17', sourceMessageId: 'MSG-004', sender: 'Finance', messageDate: '15 Nov', area: 'medical', factType: 'medicine_unit_cost', value: 350, textValue: 'per_person' }),
      ],
    },
    {
      messageId: 'MSG-005', sender: 'Supplier', channel: 'WhatsApp', messageDate: '10 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'food', affectedAreas: ['food'],
      classification: 'accepted', statusReason: '',
      facts: [makeFact({ id: 'F18', sourceMessageId: 'MSG-005', sender: 'Supplier', messageDate: '10 Nov', area: 'food', factType: 'ration_price_per_kg', value: 220 })],
    },
    {
      messageId: 'MSG-006', sender: 'Supplier', channel: 'WhatsApp', messageDate: '16 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'food', affectedAreas: ['food', 'budget'],
      classification: 'accepted', statusReason: '',
      facts: [makeFact({ id: 'F19', sourceMessageId: 'MSG-006', sender: 'Supplier', messageDate: '16 Nov', area: 'food', factType: 'ration_price_per_kg', value: 260, restrictions: ['delivery_free'], replacesEarlierFact: true })],
    },
    {
      messageId: 'MSG-007', sender: 'Fleet', channel: 'email', messageDate: '15 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'transport', affectedAreas: ['transport'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F20', sourceMessageId: 'MSG-007', sender: 'Fleet', messageDate: '15 Nov', area: 'transport', factType: 'vehicle_spec', entityName: 'truck', value: 2, secondaryValue: 1000, tertiaryValue: 18000 }),
        makeFact({ id: 'F21', sourceMessageId: 'MSG-007', sender: 'Fleet', messageDate: '15 Nov', area: 'transport', factType: 'vehicle_spec', entityName: '4x4 pickup', value: 1, secondaryValue: 600, tertiaryValue: 8000, capabilities: ['4x4'] }),
        makeFact({ id: 'F22', sourceMessageId: 'MSG-007', sender: 'Fleet', messageDate: '15 Nov', area: 'transport', factType: 'vehicle_spec', entityName: 'van', value: 1, secondaryValue: 300, tertiaryValue: 10000, capabilities: ['generator', 'cold_box'] }),
      ],
    },
    {
      messageId: 'MSG-008', sender: 'Driver', channel: 'WhatsApp', messageDate: '16 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'transport', affectedAreas: ['transport'],
      classification: 'accepted', statusReason: '',
      facts: [makeFact({ id: 'F23', sourceMessageId: 'MSG-008', sender: 'Driver', messageDate: '16 Nov', area: 'transport', factType: 'road_restriction', entityName: 'Camp C', textValue: 'pickup_only', restrictions: ['pickup_only'] })],
    },
    {
      messageId: 'MSG-009', sender: 'Med', channel: 'WhatsApp', messageDate: '16 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'medical', affectedAreas: ['medical', 'transport', 'shifts'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F24', sourceMessageId: 'MSG-009', sender: 'Med', messageDate: '16 Nov', area: 'medical', factType: 'doctor_availability', entityName: 'Dr Sana', value: 18, textValue: 'Until 18:00' }),
        makeFact({ id: 'F25', sourceMessageId: 'MSG-009', sender: 'Med', messageDate: '16 Nov', area: 'medical', factType: 'cold_chain_requirement', textValue: 'Cold box with power for whole trip', restrictions: ['cold_box_with_power'] }),
      ],
    },
    {
      messageId: 'MSG-010', sender: 'Vol', channel: 'email', messageDate: '16 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'shifts', affectedAreas: ['shifts'],
      classification: 'accepted', statusReason: '',
      facts: [
        makeFact({ id: 'F26', sourceMessageId: 'MSG-010', sender: 'Vol', messageDate: '16 Nov', area: 'shifts', factType: 'volunteer_count', value: 24 }),
        makeFact({ id: 'F27', sourceMessageId: 'MSG-010', sender: 'Vol', messageDate: '16 Nov', area: 'shifts', factType: 'max_hours_per_volunteer', value: 8 }),
        makeFact({ id: 'F28', sourceMessageId: 'MSG-010', sender: 'Vol', messageDate: '16 Nov', area: 'shifts', factType: 'camp_operating_hours', value: 12, secondaryValue: 6, tertiaryValue: 2, textValue: '8 am to 8 pm' }),
        makeFact({ id: 'F29', sourceMessageId: 'MSG-010', sender: 'Vol', messageDate: '16 Nov', area: 'shifts', factType: 'min_volunteers_per_camp_per_shift', value: 4 }),
      ],
    },
    {
      messageId: 'MSG-011', sender: 'Village', channel: 'WhatsApp', messageDate: '17 Nov', effectiveDate: null,
      isIrrelevant: false, irrelevanceReason: null, primaryCategory: 'shelter', affectedAreas: ['shelter'],
      classification: 'accepted', statusReason: '',
      facts: [makeFact({ id: 'F30', sourceMessageId: 'MSG-011', sender: 'Village', messageDate: '17 Nov', area: 'shelter', factType: 'family_count', value: 112 })],
    },
    {
      messageId: 'MSG-012', sender: 'News', channel: 'WhatsApp', messageDate: '17 Nov', effectiveDate: null,
      isIrrelevant: true, irrelevanceReason: 'Media filming request does not affect relief operations.', primaryCategory: 'irrelevant', affectedAreas: [],
      classification: 'irrelevant', statusReason: '',
      facts: [],
    },
  ];

  const resolved = resolveConflicts(fakeMessages, extracted);
  const plan = await buildCompleteOperationalPlan(resolved.acceptedFacts, {
    rawMessages: fakeMessages,
    originalFacts: resolved.originalFacts,
    rejectedProposals: resolved.rejectedProposals,
  });

  assert.strictEqual(plan.shelter.totalFamilies, 112, 'Higher family count (112) must win over 96');
  assert.strictEqual(plan.shelter.totalDisplacedPeople, 560, '112 * 5 = 560 people');
  assert.strictEqual(plan.shelter.beddingTotalCost, 280000, '112 * 2500 = Rs 280,000');
  assert.strictEqual(plan.food.totalFoodKg, 1680, '112 * 3 * 5 = 1,680 kg');
  assert.strictEqual(plan.food.rationPricePerKg, 260, 'New rate Rs 260 supersedes Rs 220');
  assert.strictEqual(plan.food.totalFoodCost, 436800, '1680 * 260 = Rs 436,800');
  assert.strictEqual(plan.food.dailyFoodSchedule.length, 5, '5-day daily food schedule generated');
  assert.strictEqual(plan.medical.totalMedicalCost, 196000, '560 * 350 = Rs 196,000');
  assert.strictEqual(plan.medical.uncoveredOperatingHours, '18:00 - 20:00', 'Uncovered medical hours flagged');
  assert.strictEqual(plan.transport.coldChainCompliant, true, 'Cold chain van must be assigned');
  assert.strictEqual(plan.shifts.requiredVolunteerShiftsPerDay, 24, '3 camps * 2 shifts * 4 = 24');
  assert.strictEqual(plan.shifts.availableVolunteerShiftsPerDay, 24, '24 volunteers * 1 shift = 24');
  assert.strictEqual(plan.shifts.fiveDayRoster.length, 5, '5-day volunteer roster generated');
  assert.strictEqual(plan.budget.pools.length, 3, '3 isolated restricted pools');
  assert.ok(plan.budget.pools.every((p) => p.remainingBalance >= 0), 'All pools solvent');
  assert.strictEqual(plan.dailySchedule.length, 5, '5-day master schedule generated');
  assert.strictEqual(plan.dailySchedule[0].dateLabel, '20 Nov', 'Day 01 date parsed from window');
  assert.strictEqual(plan.dailySchedule[4].dateLabel, '24 Nov', 'Day 05 date parsed from window');
  const scheduledTripsSum = plan.dailySchedule.reduce(
    (s, d) => s + d.vehicleDeliveries.reduce((vs, v) => vs + v.tripsToday, 0),
    0
  );
  assert.strictEqual(scheduledTripsSum, plan.transport.totalTrips, 'Daily vehicle trips sum exactly to totalTrips');
  assert.ok(plan.coordinatorActions.length >= 6, 'Coordinator action items populated');
  assert.ok(plan.decisionExplanations.length >= 6, '7-part decision explanations populated');
  passed++;
  console.log('✓ Test 2: All 6 planning modules + 5-day schedule + explainability + validation passed');

  // 3. Test Wrong Transport Proposal Rejection
  const wrongMsg = parseRawMessages('Driver: I will send 10,000 kg in one truck tomorrow.', {
    startIndex: 13,
    phase: 'update',
    updateNumber: 1,
  })[0];
  const wrongExtracted: ExtractedMessageResult = {
    messageId: wrongMsg.id,
    sender: 'Driver',
    channel: 'WhatsApp',
    messageDate: '17 Nov',
    effectiveDate: null,
    isIrrelevant: false,
    irrelevanceReason: null,
    primaryCategory: 'transport',
    affectedAreas: ['transport'],
    classification: 'accepted',
    statusReason: '',
    facts: [
      makeFact({
        id: 'F-WRONG',
        sourceMessageId: wrongMsg.id,
        sender: 'Driver',
        messageDate: '17 Nov',
        area: 'transport',
        factType: 'proposed_transport_action',
        entityName: 'truck',
        value: 10000,
        secondaryValue: 1,
        isProposal: true,
      }),
    ],
  };

  const resolvedWithWrong = resolveConflicts([...fakeMessages, wrongMsg], [...extracted, wrongExtracted]);
  assert.strictEqual(resolvedWithWrong.rejectedProposals.length, 1, 'Wrong 10,000kg single-truck proposal must be rejected');
  assert.ok(
    resolvedWithWrong.rejectedProposals[0].violatedRule.includes('Capacity'),
    'Rejection must cite exact capacity rule'
  );
  passed++;
  console.log('✓ Test 3: Plausible-but-wrong transport proposal rejected with exact rule citation');

  // 4. Test Dependency Graph Cascading
  const familyAreas = resolveAffectedAreas([
    makeFact({ id: 'D1', sourceMessageId: 'M1', area: 'shelter', factType: 'family_count', value: 120 }),
  ]);
  assert.deepStrictEqual(
    familyAreas,
    ['shelter', 'food', 'transport', 'medical', 'budget', 'shifts'],
    'Family count change cascades to all 6 dependent areas'
  );
  const priceAreas = resolveAffectedAreas([
    makeFact({ id: 'D2', sourceMessageId: 'M2', area: 'food', factType: 'ration_price_per_kg', value: 280 }),
  ]);
  assert.deepStrictEqual(priceAreas, ['food', 'budget'], 'Ration price change impacts food and budget only');
  passed++;
  console.log('✓ Test 4: Dependency graph accurately isolates affected areas');

  // 5. Test Understaffing & Over-Capacity Detection
  const shortPlan = await buildCompleteOperationalPlan([
    ...resolved.acceptedFacts.filter((f) => f.factType !== 'volunteer_count' && f.factType !== 'family_count'),
    makeFact({ id: 'U1', sourceMessageId: 'X1', area: 'shifts', factType: 'volunteer_count', value: 16 }),
    makeFact({ id: 'U2', sourceMessageId: 'X2', area: 'shelter', factType: 'family_count', value: 150 }),
  ]);
  assert.strictEqual(shortPlan.shifts.staffingSurplusOrDeficit, -8, 'Should detect -8 shift deficit');
  assert.strictEqual(shortPlan.shelter.unhousedPeople, 150, '750 people - 600 cap = 150 unhoused');
  assert.notStrictEqual(shortPlan.overallStatus, 'VALID', 'Must NEVER mark an understaffed/overcapacity plan as VALID');
  passed++;
  console.log('✓ Test 5: Understaffing and over-capacity shortfalls detected without hiding or fabricating');

  // 6. Test Relief in Motion Simulation Math & Grounded Daily Dispatch Consistency
  const day1 = plan.dailySchedule[0];
  const day2 = plan.dailySchedule[1];
  const day3 = plan.dailySchedule[2];

  assert.ok(day1.vehicleDeliveries.length >= 3, 'Day 01 should schedule active fleet deliveries');
  assert.strictEqual(day2.vehicleDeliveries.length, 0, 'Day 02 should be standby sustainment day');
  assert.ok(day3.vehicleDeliveries.length >= 1, 'Day 03 should schedule truck resupply trip');

  for (const d of plan.dailySchedule) {
    for (const vd of d.vehicleDeliveries) {
      assert.ok(vd.vehicleId && vd.vehicleType, 'Enriched vehicleId & vehicleType present');
      assert.ok((vd.capacityUtilizationTodayPct ?? 0) <= 100, `${vd.vehicleName} must never exceed 100% capacity`);
      if (vd.vehicleType === 'truck') {
        assert.ok(
          !(vd.assignedCamps ?? []).includes('Camp C'),
          'Heavy truck must never be routed to restricted Camp C'
        );
      }
    }
  }

  const layoutD1 = computeTopologyLayout(plan, day1);
  assert.strictEqual(layoutD1.hasClosure, true, 'Road closure must be modeled in layout');
  assert.deepStrictEqual(layoutD1.restrictedCampNames, ['Camp C'], 'Camp C flagged restricted');

  const simsD1 = buildVehicleSimulations(plan, day1, layoutD1);
  assert.strictEqual(simsD1.length, day1.vehicleDeliveries.length, 'One simulation per scheduled dispatch');
  const truckSim = simsD1.find((s) => s.vehicleType === 'truck');
  const pickupSim = simsD1.find((s) => s.vehicleType === 'pickup');
  const coldSim = simsD1.find((s) => s.vehicleType === 'cold_van');
  assert.ok(truckSim && pickupSim && coldSim, 'Truck, 4x4 pickup, and cold-chain van all simulated on Day 01');
  assert.ok(!truckSim.targetCamps.includes('Camp C'), 'Truck simulation targets must exclude restricted Camp C');
  assert.ok(pickupSim.targetCamps.includes('Camp C'), '4x4 pickup simulation must serve restricted Camp C');
  assert.ok(coldSim.targetCamps.includes('Bridge Cold-Box Handoff'), 'Cold-chain van coordinates bridge handoff');

  const midFrame = evaluateVehicleAtSimTime(truckSim, 0.5, layoutD1.hubPos);
  const endFrame = evaluateVehicleAtSimTime(truckSim, 1.0, layoutD1.hubPos);
  assert.ok(midFrame.progressPct > 0 && midFrame.progressPct < 100, 'Mid-cycle progress is between 0 and 100');
  assert.strictEqual(endFrame.progressPct, 100, 'End-cycle progress reaches 100%');

  const simsD2 = buildVehicleSimulations(plan, day2, computeTopologyLayout(plan, day2));
  assert.strictEqual(simsD2.length, 0, 'Day 02 standby day produces zero moving dispatches');

  const simsD3 = buildVehicleSimulations(plan, day3, computeTopologyLayout(plan, day3));
  assert.strictEqual(simsD3.length, 1, 'Day 03 produces distinct single-truck resupply route');

  passed++;
  console.log('✓ Test 6: Relief in Motion geometry, day switching, capacity limits, and road closures verified');

  console.log(`\nALL ${passed} TESTS PASSED SUCCESSFULLY.`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
