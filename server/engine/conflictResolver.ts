import type {
  ExtractedFact,
  ExtractedMessageResult,
  RawMessage,
  RejectedProposal,
} from '../../src/types/relief';

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function parseMessageDateScore(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const s = dateStr.trim();

  // ISO format YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]);
  }

  // "16 Nov" or "16 Nov 2026"
  const dmy = s.match(/(\d{1,2})\s+([A-Za-z]{3,})(?:\s+(\d{4}))?/);
  if (dmy) {
    const day = Number(dmy[1]);
    const monKey = dmy[2].slice(0, 3).toLowerCase();
    const mon = MONTHS[monKey] ?? 0;
    const yr = dmy[3] ? Number(dmy[3]) : 2026;
    if (mon > 0) {
      return yr * 10000 + mon * 100 + day;
    }
  }

  // "Nov 16"
  const mdy = s.match(/([A-Za-z]{3,})\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
  if (mdy) {
    const monKey = mdy[1].slice(0, 3).toLowerCase();
    const mon = MONTHS[monKey] ?? 0;
    const day = Number(mdy[2]);
    const yr = mdy[3] ? Number(mdy[3]) : 2026;
    if (mon > 0) {
      return yr * 10000 + mon * 100 + day;
    }
  }

  return 0;
}

function normalizeEntityKey(name: string | null | undefined): string {
  if (!name) return 'default';
  return name
    .toLowerCase()
    .replace(/\b(camp|grounds|ground|fund|pool|only|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'default';
}

function getAuthorityScore(sender: string): number {
  const s = sender.toLowerCase();
  if (/director|district|relief office|commissioner|ndma|pdma/.test(s)) return 4;
  if (/finance|donor|trust|foundation|coordinator/.test(s)) return 3;
  if (/supplier|doctor|medical|driver|volunteer/.test(s)) return 2;
  return 1;
}

function getFactSlotKey(fact: ExtractedFact): string {
  if (fact.factType === 'custom_constraint') {
    return `custom::${fact.area}::${fact.id}`;
  }
  if (
    fact.factType === 'camp_capacity' ||
    fact.factType === 'vehicle_spec' ||
    fact.factType === 'road_restriction' ||
    fact.factType === 'budget_pool' ||
    fact.factType === 'doctor_availability'
  ) {
    return `${fact.factType}::${normalizeEntityKey(fact.entityName)}`;
  }
  if (fact.factType === 'budget_tranche') {
    return `budget_tranche::${normalizeEntityKey(fact.entityName)}::${normalizeEntityKey(
      fact.textValue
    )}`;
  }
  return fact.factType;
}

export interface ConflictResolutionOutput {
  originalFacts: ExtractedFact[];
  acceptedFacts: ExtractedFact[];
  supersededFacts: ExtractedFact[];
  rejectedProposals: RejectedProposal[];
  updatedMessages: ExtractedMessageResult[];
}

/**
 * Resolves conflicts across all extracted facts without hardcoding domain figures.
 * Evaluates hard operational rules first, then explicit message conflict rules,
 * explicit replacements, message dates, and source authority.
 */
export function resolveConflicts(
  rawMessages: RawMessage[],
  extractedMessages: ExtractedMessageResult[]
): ConflictResolutionOutput {
  const rawLookup = new Map(rawMessages.map((m) => [m.id, m]));

  // Clone messages & facts cleanly so we don't mutate caller inputs unexpectedly
  const clonedMessages: ExtractedMessageResult[] = extractedMessages.map((msg) => ({
    ...msg,
    facts: msg.facts.map((f) => ({ ...f })),
  }));

  const originalFacts: ExtractedFact[] = clonedMessages.flatMap((m) => m.facts);
  const rejectedProposals: RejectedProposal[] = [];

  // 1. Collect explicit conflict rules and governance flags from non-proposal facts
  const conflictRules = originalFacts.filter((f) => f.factType === 'conflict_rule');
  const higherFamilyRule = conflictRules.find((r) =>
    /high|max|larger|greater/i.test(`${r.textValue ?? ''} ${r.entityName ?? ''}`)
  );

  // Build baseline vehicle & road & budget reference from non-proposal facts
  const nonProposalFacts = originalFacts.filter((f) => !f.isProposal);

  // Check if fund isolation rule exists
  const fundIsolationFact = nonProposalFacts.find(
    (f) =>
      f.factType === 'fund_isolation_rule' ||
      f.restrictions.some((r) => /no_cross_pool|only/i.test(r))
  );

  // 2. Validate proposals (e.g., proposed_transport_action, proposed_budget_transfer, or invalid numbers)
  for (const msg of clonedMessages) {
    if (msg.isIrrelevant) {
      msg.classification = 'irrelevant';
      msg.statusReason = msg.irrelevanceReason || 'Non-operational message ignored.';
      for (const f of msg.facts) {
        f.status = 'irrelevant';
        f.resolutionNote = msg.statusReason;
      }
      continue;
    }

    const rawText = rawLookup.get(msg.messageId)?.rawText ?? '';

    for (const fact of msg.facts) {
      // Invalid negative numerical values check
      if (
        fact.value !== null &&
        fact.value < 0 &&
        ['family_count', 'household_size', 'ration_price_per_kg', 'camp_capacity', 'volunteer_count', 'budget_pool'].includes(
          fact.factType
        )
      ) {
        fact.status = 'rejected';
        fact.resolutionNote = `Rejected: negative value (${fact.value}) is invalid for ${fact.factType}.`;
        rejectedProposals.push({
          id: `REJ-${fact.id}`,
          messageId: msg.messageId,
          rawText,
          sender: msg.sender,
          messageDate: msg.messageDate,
          rejectionReason: fact.resolutionNote,
          violatedRule: 'Physical & Numerical Validity: operational quantities cannot be negative',
          actualValue: `${fact.value} ${fact.unit ?? ''}`.trim(),
          permittedValue: '>= 0',
          sourceRuleReference: 'Deterministic Numerical Integrity Rule',
          planPreserved: true,
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      // Proposed transport action check against active vehicle fleet & road restrictions
      if (fact.factType === 'proposed_transport_action' || fact.isProposal) {
        if (fact.factType === 'proposed_budget_transfer' && fundIsolationFact) {
          fact.status = 'rejected';
          fact.resolutionNote =
            'Rejected: cross-pool fund transfers violate donor fund isolation rules.';
          rejectedProposals.push({
            id: `REJ-${fact.id}`,
            messageId: msg.messageId,
            rawText,
            sender: msg.sender,
            messageDate: msg.messageDate,
            rejectionReason: fact.resolutionNote,
            violatedRule: 'Restricted Fund Isolation: Money must not move between donor funds',
            actualValue: `Transfer ${fact.value ?? 'funds'} (${fact.entityName ?? 'between pools'})`,
            permittedValue: '0 cross-pool transfers',
            sourceRuleReference: `${fundIsolationFact.sourceMessageId} (${fundIsolationFact.sender})`,
            planPreserved: true,
            timestamp: new Date().toISOString(),
          });
          continue;
        }

        if (fact.factType === 'proposed_transport_action') {
          const vehicleSpecs = nonProposalFacts.filter((f) => f.factType === 'vehicle_spec');
          const targetName = (fact.entityName ?? '').toLowerCase();
          const matchedVehicle =
            vehicleSpecs.find((v) =>
              (v.entityName ?? '').toLowerCase().includes(targetName) ||
              targetName.includes((v.entityName ?? '').toLowerCase())
            ) || vehicleSpecs[0];

          const cargoKg = fact.value ?? 0;
          const vehiclesProposed = fact.secondaryValue ?? 1;
          const capPerVehicle = matchedVehicle?.secondaryValue ?? null;
          const maxAllowedCargo =
            capPerVehicle !== null ? capPerVehicle * Math.max(1, vehiclesProposed) : null;

          // Check capacity violation
          if (capPerVehicle !== null && maxAllowedCargo !== null && cargoKg > maxAllowedCargo) {
            fact.status = 'rejected';
            const reason = `Proposed cargo weight (${cargoKg.toLocaleString()} kg in ${vehiclesProposed} ${
              matchedVehicle?.entityName ?? fact.entityName ?? 'vehicle'
            }) exceeds maximum vehicle capacity of ${maxAllowedCargo.toLocaleString()} kg (${capPerVehicle.toLocaleString()} kg/trip).`;
            fact.resolutionNote = reason;
            rejectedProposals.push({
              id: `REJ-${fact.id}`,
              messageId: msg.messageId,
              rawText,
              sender: msg.sender,
              messageDate: msg.messageDate,
              rejectionReason: reason,
              violatedRule: `Vehicle Carrying Capacity Limit (${
                matchedVehicle?.entityName ?? 'vehicle'
              } max ${capPerVehicle.toLocaleString()} kg per trip)`,
              actualValue: `${cargoKg.toLocaleString()} kg in ${vehiclesProposed} trip(s)`,
              permittedValue: `<= ${maxAllowedCargo.toLocaleString()} kg`,
              sourceRuleReference: matchedVehicle
                ? `${matchedVehicle.sourceMessageId} (${matchedVehicle.sender})`
                : 'Fleet Capacity Specification',
              planPreserved: true,
              timestamp: new Date().toISOString(),
            });
            continue;
          }

          // Check road restriction violation if destination matches a restricted location
          const roadRestrictions = nonProposalFacts.filter(
            (f) => f.factType === 'road_restriction'
          );
          const proposalContext = `${fact.entityName ?? ''} ${fact.textValue ?? ''} ${rawText}`.toLowerCase();
          for (const rr of roadRestrictions) {
            const loc = (rr.entityName ?? '').toLowerCase();
            const isPickupOnly =
              rr.restrictions.includes('pickup_only') ||
              /pickup_only|pickup only|sirf pickup|trucks_blocked/i.test(
                `${rr.textValue ?? ''} ${rr.restrictions.join(' ')}`
              );
            if (
              loc &&
              proposalContext.includes(loc) &&
              isPickupOnly &&
              /truck|van/i.test(targetName)
            ) {
              fact.status = 'rejected';
              const reason = `Proposed ${fact.entityName ?? 'vehicle'} dispatch to ${
                rr.entityName
              } violates road restriction (${rr.textValue || 'pickup only / bridge closed'}).`;
              fact.resolutionNote = reason;
              rejectedProposals.push({
                id: `REJ-${fact.id}`,
                messageId: msg.messageId,
                rawText,
                sender: msg.sender,
                messageDate: msg.messageDate,
                rejectionReason: reason,
                violatedRule: `Road Accessibility Restriction for ${rr.entityName}`,
                actualValue: `${fact.entityName ?? 'Truck/Van'} routed to ${rr.entityName}`,
                permittedValue: '4x4 Pickup only past flooded bridge',
                sourceRuleReference: `${rr.sourceMessageId} (${rr.sender})`,
                planPreserved: true,
                timestamp: new Date().toISOString(),
              });
              break;
            }
          }
          if (fact.status === 'rejected') continue;
        }
      }
    }
  }

  // 3. Group remaining non-rejected, non-irrelevant facts by slot key for conflict resolution
  const slotGroups = new Map<string, ExtractedFact[]>();
  for (const fact of originalFacts) {
    if (fact.status === 'rejected' || fact.status === 'irrelevant') continue;
    const key = getFactSlotKey(fact);
    const list = slotGroups.get(key) || [];
    list.push(fact);
    slotGroups.set(key, list);
  }

  const acceptedFacts: ExtractedFact[] = [];
  const supersededFacts: ExtractedFact[] = [];

  for (const [slotKey, group] of slotGroups.entries()) {
    if (group.length === 1) {
      const only = group[0];
      if (only.uncertaintyFlag) {
        only.status = 'needs_review';
        only.resolutionNote = 'Uncertain wording detected; retained with review flag.';
      } else {
        only.status = 'accepted';
        only.resolutionNote = 'Single authoritative source for this parameter.';
      }
      acceptedFacts.push(only);
      continue;
    }

    // Multiple facts compete for the same slot!
    const sorted = [...group].sort((a, b) => {
      // Rule: explicit conflict rule for family_count ("plan on the higher one")
      if (slotKey === 'family_count' && higherFamilyRule) {
        const av = a.value ?? 0;
        const bv = b.value ?? 0;
        if (av !== bv) return bv - av;
      }

      // Uncertain facts rank below certain facts
      if (a.uncertaintyFlag !== b.uncertaintyFlag) {
        return a.uncertaintyFlag ? 1 : -1;
      }

      // Explicit replacement ("purana rate khatam") + newer date wins
      const rawA = rawLookup.get(a.sourceMessageId);
      const rawB = rawLookup.get(b.sourceMessageId);
      let dateA = parseMessageDateScore(a.messageDate);
      let dateB = parseMessageDateScore(b.messageDate);

      // If a live update has no explicit date, treat it as arriving strictly after initial-run messages
      if (dateA === 0 && rawA?.phase === 'update') {
        dateA = 99990000 + rawA.index;
      }
      if (dateB === 0 && rawB?.phase === 'update') {
        dateB = 99990000 + rawB.index;
      }

      if (dateA !== dateB) {
        return dateB - dateA;
      }

      if (a.replacesEarlierFact !== b.replacesEarlierFact) {
        return a.replacesEarlierFact ? -1 : 1;
      }

      // Authority tie-breaker
      const authA = getAuthorityScore(a.sender);
      const authB = getAuthorityScore(b.sender);
      if (authA !== authB) {
        return authB - authA;
      }

      // Later message index wins
      return b.sourceMessageId.localeCompare(a.sourceMessageId);
    });

    const winner = sorted[0];
    winner.status = winner.uncertaintyFlag ? 'needs_review' : 'accepted';

    if (slotKey === 'family_count' && higherFamilyRule && sorted.length > 1) {
      winner.resolutionNote = `Accepted per ${higherFamilyRule.sourceMessageId} conflict rule (higher family count selected: ${winner.value} vs ${sorted
        .slice(1)
        .map((s) => s.value)
        .join(', ')}).`;
    } else if (winner.replacesEarlierFact) {
      winner.resolutionNote = `Accepted: explicitly replaces earlier statement (${winner.messageDate}, ${winner.sender}).`;
    } else {
      winner.resolutionNote = `Accepted as latest/highest-priority fact (${winner.messageDate}, ${winner.sender}).`;
    }
    acceptedFacts.push(winner);

    for (const loser of sorted.slice(1)) {
      loser.status = 'superseded';
      if (slotKey === 'family_count' && higherFamilyRule) {
        loser.resolutionNote = `Superseded by ${winner.sourceMessageId} (${winner.value} families) under ${higherFamilyRule.sourceMessageId} rule: plan on higher count.`;
      } else {
        loser.resolutionNote = `Superseded by ${winner.sourceMessageId} (${winner.messageDate}, ${winner.sender}): ${
          winner.replacesEarlierFact
            ? 'explicitly cancelled/replaced.'
            : 'newer/higher-priority update.'
        }`;
      }
      supersededFacts.push(loser);
    }
  }

  // 4. Update message-level classification based on resolved fact statuses
  for (const msg of clonedMessages) {
    if (msg.isIrrelevant) continue;
    const statuses = msg.facts.map((f) => f.status);
    if (statuses.length === 0) {
      msg.classification = 'needs_review';
      msg.statusReason = 'No structured operational facts extracted.';
    } else if (statuses.every((s) => s === 'rejected')) {
      msg.classification = 'rejected';
      msg.statusReason = msg.facts[0]?.resolutionNote || 'Violates operational constraint.';
    } else if (statuses.every((s) => s === 'superseded')) {
      msg.classification = 'superseded';
      msg.statusReason = msg.facts[0]?.resolutionNote || 'Superseded by newer/higher-priority message.';
    } else if (statuses.some((s) => s === 'rejected')) {
      msg.classification = 'rejected';
      msg.statusReason =
        msg.facts.find((f) => f.status === 'rejected')?.resolutionNote ||
        'Contains rejected operational proposal.';
    } else if (statuses.some((s) => s === 'needs_review')) {
      msg.classification = 'needs_review';
      msg.statusReason =
        msg.facts.find((f) => f.status === 'needs_review')?.resolutionNote ||
        'Requires coordinator verification.';
    } else {
      msg.classification = 'accepted';
      msg.statusReason =
        msg.facts.find((f) => f.status === 'accepted')?.resolutionNote ||
        'Accepted into active operational plan.';
    }
  }

  return {
    originalFacts,
    acceptedFacts,
    supersededFacts,
    rejectedProposals,
    updatedMessages: clonedMessages,
  };
}
