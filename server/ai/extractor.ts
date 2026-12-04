import { Type, type Schema } from '@google/genai';
import type {
  ExtractedFact,
  ExtractedMessageResult,
  PlanningArea,
  RawMessage,
} from '../../src/types/relief';
import type { TrackedModelClient } from './modelClient';

interface RawExtractedFactPayload {
  area: PlanningArea | 'governance';
  factType: string;
  entityName?: string | null;
  value?: number | null;
  secondaryValue?: number | null;
  tertiaryValue?: number | null;
  unit?: string | null;
  textValue?: string | null;
  capabilities?: string[];
  restrictions?: string[];
  replacesEarlierFact?: boolean;
  uncertaintyFlag?: boolean;
  isProposal?: boolean;
}

interface RawExtractedMessagePayload {
  messageId: string;
  sender: string;
  channel: string;
  messageDate: string;
  effectiveDate?: string | null;
  detectedLanguage?: string;
  isIrrelevant: boolean;
  irrelevanceReason?: string | null;
  primaryCategory: PlanningArea | 'governance' | 'irrelevant';
  affectedAreas: PlanningArea[];
  facts: RawExtractedFactPayload[];
}

const EXTRACTION_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      messageId: { type: Type.STRING },
      sender: { type: Type.STRING },
      channel: { type: Type.STRING },
      messageDate: {
        type: Type.STRING,
        description: "Exact date stated in the message (e.g. '16 Nov'). Use 'Unspecified' if no date is present.",
      },
      effectiveDate: { type: Type.STRING, nullable: true },
      detectedLanguage: { type: Type.STRING },
      isIrrelevant: { type: Type.BOOLEAN },
      irrelevanceReason: { type: Type.STRING, nullable: true },
      primaryCategory: { type: Type.STRING },
      affectedAreas: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      facts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            area: { type: Type.STRING },
            factType: { type: Type.STRING },
            entityName: { type: Type.STRING, nullable: true },
            value: {
              type: Type.NUMBER,
              nullable: true,
              description: 'Primary numeric value (e.g., vehicle count, price, capacity, families, total hours).',
            },
            secondaryValue: {
              type: Type.NUMBER,
              nullable: true,
              description: 'Secondary numeric value (e.g., vehicle capacity kg per trip, shift duration hours, proposed vehicle count).',
            },
            tertiaryValue: {
              type: Type.NUMBER,
              nullable: true,
              description: 'Tertiary numeric value (e.g., vehicle cost per trip in Rs, shifts per day).',
            },
            unit: { type: Type.STRING, nullable: true },
            textValue: { type: Type.STRING, nullable: true },
            capabilities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Vehicle or asset capabilities such as 'cold_box', 'generator', '4x4'.",
            },
            restrictions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            replacesEarlierFact: { type: Type.BOOLEAN },
            uncertaintyFlag: { type: Type.BOOLEAN },
            isProposal: { type: Type.BOOLEAN },
          },
          required: [
            'area',
            'factType',
            'entityName',
            'value',
            'secondaryValue',
            'tertiaryValue',
            'unit',
            'textValue',
            'capabilities',
            'restrictions',
            'replacesEarlierFact',
            'uncertaintyFlag',
            'isProposal',
          ],
        },
      },
    },
    required: [
      'messageId',
      'sender',
      'channel',
      'messageDate',
      'detectedLanguage',
      'isIrrelevant',
      'primaryCategory',
      'affectedAreas',
      'facts',
    ],
  },
};

const SYSTEM_INSTRUCTION = `You extract structured operational facts from disaster-relief messages in English and Roman Urdu.
CRITICAL RULES:
1. Extract ONLY facts explicitly present in each message. Never invent numbers, facts, or dates. If a message does NOT state a date, set messageDate to "Unspecified".
2. Understand Roman Urdu naturally (e.g., "naya rate", "purana rate khatam", "sarak band", "sirf pickup", "khud ginti", "kal se", "pani bohat hai").
3. Valid area values: "shelter", "food", "transport", "medical", "budget", "shifts", "governance".
4. Valid affectedAreas values: "shelter", "food", "transport", "medical", "budget", "shifts".
5. Canonical factType values (use exact names whenever applicable):
   - Governance: "operation_duration" (value=days, textValue=date range), "conflict_rule" (textValue="higher_family_count"|"latest_date"|"official_priority"|rule text), "fund_isolation_rule" (restrictions=["no_cross_pool_transfer"]), "shortfall_priority_rule" (textValue=rule)
   - Shelter: "camp_capacity" (entityName=camp name, value=max people), "family_count" (value=families, textValue=source note), "household_size" (value=people per family), "women_children_ratio" (ONE combined fact: value=percent 0-100, restrictions=["separate_women_children"] if stated), "bedding_unit_cost" (value=cost per family, unit="Rs/family")
   - Food: "ration_per_family_per_day" (value=kg), "ration_price_per_kg" (value=cost per kg, restrictions=["delivery_free"] if free delivery stated), "food_delivery_fee" (value=cost)
   - Transport: "vehicle_spec" (MUST populate: entityName=vehicle type, value=fleet count, secondaryValue=capacity kg per trip, tertiaryValue=cost per trip, capabilities=["cold_box","generator","4x4"] as stated), "road_restriction" (entityName=camp or road, textValue="pickup_only"|"trucks_blocked"|"road_closed" + details), "proposed_transport_action" (isProposal=true, entityName=vehicle type, value=cargo kg, secondaryValue=vehicle count, textValue=cargo/route summary)
   - Medical: "medicine_unit_cost" (value=cost, textValue="per_person"|"per_family"), "doctor_availability" (entityName=doctor name, value=end hour in 24h format e.g. 18 for 6pm, textValue=window), "cold_chain_requirement" (textValue=requirement, restrictions=["cold_box_with_power"])
   - Budget: "budget_pool" (entityName="food"|"medical"|"shelter_and_transport"|"shelter"|"transport", value=amount, restrictions=["food_only"|"medical_only"|"shelter_and_transport_only"|"no_cross_pool_transfer"]), "budget_tranche" (entityName=pool name, value=amount, textValue=release date), "proposed_budget_transfer" (isProposal=true, entityName=source->target, value=amount, textValue=reason)
   - Shifts: "volunteer_count" (value=count), "max_hours_per_volunteer" (value=max hours), "camp_operating_hours" (MUST populate: textValue=window e.g. "08:00-20:00", value=total hours e.g. 12, secondaryValue=shift duration hours e.g. 6, tertiaryValue=shifts per day e.g. 2), "min_volunteers_per_camp_per_shift" (value=count)
   - Any novel/unseen rule or constraint not covered above: "custom_constraint" (area=affected area, entityName=target if any, value=numeric limit if any, unit=unit, textValue=exact constraint rule)
6. Set replacesEarlierFact=true ONLY when the message explicitly cancels/updates an earlier fact (e.g., "new rate", "naya rate", "purana khatam", "revised", "updated", "ab Rs ... ho gaya hai").
7. Set isProposal=true when a message proposes an action/dispatch/transfer (e.g., "I will send 10,000 kg in one truck tomorrow", "transfer funds from X to Y").
8. Mark isIrrelevant=true ONLY for non-operational noise (e.g., media filming request, greetings without facts).
9. Keep JSON concise.`;

const VALID_AREAS = new Set<string>([
  'shelter',
  'food',
  'transport',
  'medical',
  'budget',
  'shifts',
]);

function normalizeAreas(areas: string[] | undefined): PlanningArea[] {
  if (!Array.isArray(areas)) return [];
  return Array.from(
    new Set(areas.filter((a): a is PlanningArea => VALID_AREAS.has(a)))
  );
}

export async function extractMessagesWithAI(
  client: TrackedModelClient,
  messages: RawMessage[],
  options: {
    phase: 'initial_run' | 'live_update';
    updateIndex: number | null;
    existingContextSummary?: string;
  }
): Promise<{
  ok: boolean;
  results: ExtractedMessageResult[];
  error?: string;
}> {
  if (messages.length === 0) {
    return { ok: true, results: [] };
  }

  const serializedMessages = messages
    .map((m) => `[${m.id}] ${m.rawText}`)
    .join('\n\n');

  const prompt = options.existingContextSummary
    ? `Active baseline context (for reference of entities/rules only):\n${options.existingContextSummary}\n\nExtract facts from the new message(s):\n\n${serializedMessages}`
    : `Extract structured facts from these messages:\n\n${serializedMessages}`;

  const callRes = await client.callJson<RawExtractedMessagePayload[]>({
    areaTag: 'reading',
    phase: options.phase,
    updateIndex: options.updateIndex,
    systemInstruction: SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: EXTRACTION_SCHEMA,
  });

  if (!callRes.ok || !Array.isArray(callRes.data)) {
    return {
      ok: false,
      results: [],
      error: callRes.error || 'Failed to extract structured facts from messages.',
    };
  }

  const msgLookup = new Map(messages.map((m) => [m.id, m]));
  const results: ExtractedMessageResult[] = [];

  for (let i = 0; i < callRes.data.length; i++) {
    const item = callRes.data[i];
    const sourceMsg = msgLookup.get(item.messageId) || messages[i];
    if (!sourceMsg) continue;

    const sender = item.sender || sourceMsg.parsedSenderHint || 'Unknown Sender';
    const messageDate = item.messageDate || sourceMsg.parsedDateHint || 'Unspecified';
    const channel = item.channel || sourceMsg.parsedChannelHint || 'unknown';
    const affectedAreas = normalizeAreas(item.affectedAreas);

    const facts: ExtractedFact[] = (Array.isArray(item.facts) ? item.facts : []).map(
      (f, idx) => ({
        id: `${sourceMsg.id}-F${idx + 1}`,
        sourceMessageId: sourceMsg.id,
        sender,
        messageDate,
        effectiveDate: item.effectiveDate || null,
        area:
          f.area === 'governance' || VALID_AREAS.has(f.area)
            ? f.area
            : 'governance',
        factType: f.factType || 'custom_constraint',
        entityName: f.entityName ?? null,
        value: typeof f.value === 'number' && Number.isFinite(f.value) ? f.value : null,
        secondaryValue:
          typeof f.secondaryValue === 'number' && Number.isFinite(f.secondaryValue)
            ? f.secondaryValue
            : null,
        tertiaryValue:
          typeof f.tertiaryValue === 'number' && Number.isFinite(f.tertiaryValue)
            ? f.tertiaryValue
            : null,
        unit: f.unit ?? null,
        textValue: f.textValue ?? null,
        capabilities: Array.isArray(f.capabilities) ? f.capabilities : [],
        restrictions: Array.isArray(f.restrictions) ? f.restrictions : [],
        replacesEarlierFact: Boolean(f.replacesEarlierFact),
        uncertaintyFlag: Boolean(f.uncertaintyFlag),
        isProposal: Boolean(f.isProposal),
        status: item.isIrrelevant ? 'irrelevant' : 'accepted',
        resolutionNote: item.isIrrelevant
          ? item.irrelevanceReason || 'Non-operational message.'
          : 'Extracted from source message.',
      })
    );

    results.push({
      messageId: sourceMsg.id,
      sender,
      channel,
      messageDate,
      effectiveDate: item.effectiveDate || null,
      detectedLanguage: item.detectedLanguage || 'English',
      isIrrelevant: Boolean(item.isIrrelevant),
      irrelevanceReason: item.irrelevanceReason ?? null,
      primaryCategory:
        item.primaryCategory === 'governance' ||
        item.primaryCategory === 'irrelevant' ||
        VALID_AREAS.has(item.primaryCategory)
          ? item.primaryCategory
          : affectedAreas[0] || 'governance',
      affectedAreas,
      facts,
      classification: item.isIrrelevant ? 'irrelevant' : 'accepted',
      statusReason: item.isIrrelevant
        ? item.irrelevanceReason || 'Flagged as non-operational message.'
        : 'Pending deterministic conflict resolution.',
    });
  }

  return { ok: true, results };
}
