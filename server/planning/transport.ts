import type {
  CampAllocation,
  ExtractedFact,
  TransportPlan,
  ValidationStatus,
  VehicleAllocation,
} from '../../src/types/relief';

export function buildTransportPlan(
  acceptedFacts: ExtractedFact[],
  camps: CampAllocation[],
  totalFoodKg: number,
  totalPeople: number
): TransportPlan {
  const warnings: string[] = [];

  const vehicleFacts = acceptedFacts.filter((f) => f.factType === 'vehicle_spec');
  const roadFacts = acceptedFacts.filter((f) => f.factType === 'road_restriction');
  const coldChainFact = acceptedFacts.find((f) => f.factType === 'cold_chain_requirement');

  const roadRestrictions = roadFacts.map((rf) => ({
    location: rf.entityName || 'Restricted Zone',
    restriction: rf.textValue || rf.restrictions.join(', ') || 'Restricted access',
    sourceMessageId: rf.sourceMessageId,
  }));

  const fleet = vehicleFacts.map((vf) => {
    const name = vf.entityName || 'Vehicle';
    const caps = new Set(vf.capabilities.map((c) => c.toLowerCase()));
    const lowerName = name.toLowerCase();
    if (/cold/.test(lowerName)) caps.add('cold_box');
    if (/gen/.test(lowerName)) caps.add('generator');
    if (/4x4|pickup/.test(lowerName)) caps.add('4x4');

    return {
      vehicleName: name,
      fleetCount: Math.max(1, Math.round(vf.value ?? 1)),
      capacityKgPerTrip: Math.max(0, vf.secondaryValue ?? 0),
      costPerTrip: Math.max(0, vf.tertiaryValue ?? 0),
      capabilities: Array.from(caps),
      sourceMessageId: vf.sourceMessageId,
    };
  });

  // Identify pickup-only / truck-blocked camps vs general-access camps
  const restrictedCampFoodKg: Array<{ campName: string; foodKg: number }> = [];
  let unrestrictedFoodKg = 0;
  const unrestrictedCampNames: string[] = [];

  let allocatedFoodSum = 0;
  camps.forEach((camp, idx) => {
    const share =
      idx === camps.length - 1
        ? Math.max(0, Math.round((totalFoodKg - allocatedFoodSum) * 100) / 100)
        : totalPeople > 0
          ? Math.round(totalFoodKg * (camp.allocatedPeople / totalPeople) * 100) / 100
          : 0;
    allocatedFoodSum += share;

    const isRestricted = roadFacts.some((rf) => {
      const loc = (rf.entityName ?? '').toLowerCase();
      const campLower = camp.campName.toLowerCase();
      return (
        loc &&
        (campLower.includes(loc) || loc.includes(campLower)) &&
        (/pickup|truck|closed|band/i.test(`${rf.textValue ?? ''} ${rf.restrictions.join(' ')}`))
      );
    });

    if (isRestricted) {
      restrictedCampFoodKg.push({ campName: camp.campName, foodKg: share });
    } else {
      unrestrictedFoodKg += share;
      unrestrictedCampNames.push(camp.campName);
    }
  });

  const allocations: VehicleAllocation[] = [];

  // 1. Assign 4x4 Pickup to restricted (pickup-only) camps
  const pickupVehicle = fleet.find(
    (v) =>
      v.capabilities.includes('4x4') ||
      /pickup|4x4|jeep/i.test(v.vehicleName)
  );
  const restrictedTotalKg = restrictedCampFoodKg.reduce((s, c) => s + c.foodKg, 0);

  if (restrictedTotalKg > 0) {
    if (pickupVehicle && pickupVehicle.capacityKgPerTrip > 0) {
      const trips = Math.ceil(restrictedTotalKg / pickupVehicle.capacityKgPerTrip);
      const maxLoad = trips * pickupVehicle.capacityKgPerTrip;
      allocations.push({
        vehicleName: pickupVehicle.vehicleName,
        fleetCount: pickupVehicle.fleetCount,
        capacityKgPerTrip: pickupVehicle.capacityKgPerTrip,
        costPerTrip: pickupVehicle.costPerTrip,
        capabilities: pickupVehicle.capabilities,
        assignedTrips: trips,
        assignedCargoKg: Math.round(restrictedTotalKg * 100) / 100,
        cargoDescription: `Food rations (${Math.round(restrictedTotalKg)} kg) via flood bypass to restricted-access camp(s)`,
        assignedCamps: restrictedCampFoodKg.map((c) => c.campName),
        totalCost: trips * pickupVehicle.costPerTrip,
        capacityUtilizationPct:
          maxLoad > 0 ? Math.round((restrictedTotalKg / maxLoad) * 1000) / 10 : 0,
        sourceMessageId: pickupVehicle.sourceMessageId,
      });
    } else {
      warnings.push(
        `No 4x4 pickup available to deliver ${restrictedTotalKg} kg to road-restricted camp(s): ${restrictedCampFoodKg
          .map((c) => c.campName)
          .join(', ')}.`
      );
    }
  }

  // 2. Assign heavy trucks (or largest non-cold-chain vehicles) to unrestricted camps
  const heavyTrucks = fleet.find(
    (v) =>
      /truck/i.test(v.vehicleName) ||
      (!v.capabilities.includes('cold_box') && v !== pickupVehicle)
  ) || pickupVehicle;

  if (unrestrictedFoodKg > 0) {
    if (heavyTrucks && heavyTrucks.capacityKgPerTrip > 0) {
      const trips = Math.ceil(unrestrictedFoodKg / heavyTrucks.capacityKgPerTrip);
      const maxLoad = trips * heavyTrucks.capacityKgPerTrip;
      const existing = allocations.find((a) => a.vehicleName === heavyTrucks.vehicleName);
      if (existing) {
        existing.assignedTrips += trips;
        existing.assignedCargoKg += Math.round(unrestrictedFoodKg * 100) / 100;
        existing.assignedCamps = Array.from(
          new Set([...existing.assignedCamps, ...unrestrictedCampNames])
        );
        existing.totalCost = existing.assignedTrips * existing.costPerTrip;
      } else {
        allocations.push({
          vehicleName: heavyTrucks.vehicleName,
          fleetCount: heavyTrucks.fleetCount,
          capacityKgPerTrip: heavyTrucks.capacityKgPerTrip,
          costPerTrip: heavyTrucks.costPerTrip,
          capabilities: heavyTrucks.capabilities,
          assignedTrips: trips,
          assignedCargoKg: Math.round(unrestrictedFoodKg * 100) / 100,
          cargoDescription: `Bulk rations (${Math.round(unrestrictedFoodKg)} kg) up to bridge / open camps`,
          assignedCamps: unrestrictedCampNames,
          totalCost: trips * heavyTrucks.costPerTrip,
          capacityUtilizationPct:
            maxLoad > 0 ? Math.round((unrestrictedFoodKg / maxLoad) * 1000) / 10 : 0,
          sourceMessageId: heavyTrucks.sourceMessageId,
        });
      }
    } else {
      warnings.push(
        `No vehicle with carrying capacity available for ${unrestrictedFoodKg} kg of rations.`
      );
    }
  }

  // 3. Assign cold-chain vehicle (generator + cold box) for vaccines, insulin, and medicine packs
  const coldVan = fleet.find(
    (v) =>
      (v.capabilities.includes('cold_box') && v.capabilities.includes('generator')) ||
      (/cold|van/i.test(v.vehicleName) && v.capabilities.includes('cold_box'))
  );

  let coldChainCompliant = false;
  let coldChainNote = 'No cold-chain requirement specified.';

  if (coldChainFact || totalPeople > 0) {
    if (coldVan) {
      coldChainCompliant = true;
      const hasRestrictedCamp = restrictedCampFoodKg.length > 0;
      coldChainNote = hasRestrictedCamp
        ? `Vaccines, insulin, and medicine packs assigned to ${coldVan.vehicleName} (generator + cold box). Powered cold-box transfer coordinated at bridge handoff for ${restrictedCampFoodKg
            .map((c) => c.campName)
            .join(', ')}.`
        : `All cold-chain medical supplies assigned to ${coldVan.vehicleName} with powered cold box.`;

      allocations.push({
        vehicleName: coldVan.vehicleName,
        fleetCount: coldVan.fleetCount,
        capacityKgPerTrip: coldVan.capacityKgPerTrip,
        costPerTrip: coldVan.costPerTrip,
        capabilities: coldVan.capabilities,
        assignedTrips: 1,
        assignedCargoKg: Math.min(coldVan.capacityKgPerTrip, Math.max(1, Math.round(totalPeople * 0.25))),
        cargoDescription: `Vaccines, insulin & ${totalPeople} medicine packs (powered cold box)`,
        assignedCamps: unrestrictedCampNames.length > 0 ? unrestrictedCampNames : camps.map((c) => c.campName),
        totalCost: coldVan.costPerTrip,
        capacityUtilizationPct:
          coldVan.capacityKgPerTrip > 0
            ? Math.round(
                (Math.min(coldVan.capacityKgPerTrip, Math.max(1, Math.round(totalPeople * 0.25))) /
                  coldVan.capacityKgPerTrip) *
                  1000
              ) / 10
            : 0,
        sourceMessageId: coldVan.sourceMessageId,
      });

      if (hasRestrictedCamp) {
        warnings.push(
          `Bridge handoff required: ${coldVan.vehicleName} delivers powered cold-box vaccines to bridge checkpoint; portable powered cold-box unit transfers to 4x4 pickup for ${restrictedCampFoodKg
            .map((c) => c.campName)
            .join(', ')}.`
        );
      }
    } else if (coldChainFact) {
      coldChainCompliant = false;
      coldChainNote = 'Cold-chain requirement active, but no vehicle with generator + cold box is available in fleet.';
      warnings.push(coldChainNote);
    }
  }

  const totalTrips = allocations.reduce((s, a) => s + a.assignedTrips, 0);
  const totalTruckTrips = allocations
    .filter((a) => /truck/i.test(a.vehicleName))
    .reduce((s, a) => s + a.assignedTrips, 0);
  const totalTransportCost = allocations.reduce((s, a) => s + a.totalCost, 0);

  let status: ValidationStatus = 'VALID';
  if (!coldChainCompliant && coldChainFact) {
    status = 'REJECTED';
  } else if (warnings.length > 0) {
    status = 'WARNING';
  }

  return {
    totalFoodCargoKg: totalFoodKg,
    totalTrips,
    totalTruckTrips,
    totalTransportCost,
    roadRestrictions,
    vehicleAllocations: allocations,
    coldChainCompliant,
    coldChainNote,
    status,
    warnings,
  };
}
