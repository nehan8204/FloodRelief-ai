import type {
  ExtractedFact,
  MedicalCoverageSlot,
  MedicalPlan,
  ValidationStatus,
} from '../../src/types/relief';
import { formatHour24, parseWindowHours } from './dateUtils';

export function buildMedicalPlan(
  acceptedFacts: ExtractedFact[],
  totalPeople: number,
  totalFamilies: number,
  coldChainVehicleName: string | null,
  coldChainCompliant: boolean
): MedicalPlan {
  const warnings: string[] = [];

  const medCostFact = acceptedFacts.find((f) => f.factType === 'medicine_unit_cost');
  const medPoolFact = acceptedFacts.find(
    (f) => f.factType === 'budget_pool' && (f.entityName ?? '').toLowerCase().includes('medical')
  );
  const doctorFact = acceptedFacts.find((f) => f.factType === 'doctor_availability');
  const coldChainFact = acceptedFacts.find((f) => f.factType === 'cold_chain_requirement');
  const opHoursFact = acceptedFacts.find((f) => f.factType === 'camp_operating_hours');

  const isPerFamily = /family/i.test(`${medCostFact?.textValue ?? ''} ${medCostFact?.unit ?? ''}`);
  const medicinePacksRequired = isPerFamily ? totalFamilies : totalPeople;
  const medicineUnitCost = medCostFact?.value ?? 0;
  const totalMedicalCost = Math.round(medicinePacksRequired * medicineUnitCost);
  const medicalBudgetPool = medPoolFact?.value ?? 0;
  const remainingMedicalBudget = medicalBudgetPool - totalMedicalCost;

  const doctorName = doctorFact?.entityName || null;
  const doctorEndHour24 = doctorFact?.value ?? null;
  const doctorAvailabilityWindow =
    doctorFact?.textValue ||
    (doctorEndHour24 !== null ? `Until ${formatHour24(doctorEndHour24)} daily` : 'Unspecified');

  const campWindow = opHoursFact?.textValue || '08:00 - 20:00';
  const { start: opStart, end: opEnd } = parseWindowHours(campWindow);

  const coverageSchedule: MedicalCoverageSlot[] = [];
  let uncoveredOperatingHours: string | null = null;

  if (doctorEndHour24 !== null) {
    const coveredEnd = Math.min(opEnd, doctorEndHour24);
    if (coveredEnd > opStart) {
      coverageSchedule.push({
        windowLabel: `${formatHour24(opStart)} - ${formatHour24(coveredEnd)}`,
        status: 'COVERED',
        assignedLead: doctorName || 'Assigned Doctor',
        note: `On-site physician consultations, maternal/child triage, and cold-chain immunization active across camps.`,
      });
    }
    if (opEnd > doctorEndHour24) {
      uncoveredOperatingHours = `${formatHour24(doctorEndHour24)} - ${formatHour24(opEnd)}`;
      coverageSchedule.push({
        windowLabel: uncoveredOperatingHours,
        status: 'UNCOVERED',
        assignedLead: 'Emergency Referral Standby (No Doctor On Site)',
        note: `${doctorName || 'Doctor'} departs at ${formatHour24(
          doctorEndHour24
        )}; evening shift volunteers must escalate acute cases to nearest district hospital/tele-triage.`,
      });
      warnings.push(
        `Uncovered medical window (${uncoveredOperatingHours}): ${
          doctorName || 'Doctor'
        } leaves at ${formatHour24(doctorEndHour24)} while camps operate until ${formatHour24(opEnd)}.`
      );
    }
  } else {
    coverageSchedule.push({
      windowLabel: `${formatHour24(opStart)} - ${formatHour24(opEnd)}`,
      status: 'STANDBY',
      assignedLead: doctorName || 'Doctor schedule unspecified',
      note: 'Doctor hours were not explicitly constrained in source messages; confirm daily shift availability.',
    });
  }

  const coldChainRequirement =
    coldChainFact?.textValue || 'Standard medical handling';

  if (!medCostFact) warnings.push('Medicine pack unit cost not found in messages.');
  if (coldChainFact && !coldChainCompliant) {
    warnings.push('Cold-chain transportation requirement is not satisfied by current fleet allocation.');
  }

  let status: ValidationStatus = 'VALID';
  if (medicalBudgetPool > 0 && remainingMedicalBudget < 0) {
    status = 'REJECTED';
    warnings.push(
      `Medical budget deficit: Rs ${totalMedicalCost.toLocaleString()} exceeds medical-only pool Rs ${medicalBudgetPool.toLocaleString()}.`
    );
  } else if (coldChainFact && !coldChainCompliant) {
    status = 'REJECTED';
  } else if (warnings.length > 0) {
    status = 'WARNING';
  }

  return {
    totalPeople,
    medicinePacksRequired,
    medicineUnitCost,
    totalMedicalCost,
    medicalBudgetPool,
    remainingMedicalBudget,
    doctorName,
    doctorAvailabilityWindow,
    doctorEndHour24,
    uncoveredOperatingHours,
    coverageSchedule,
    coldChainRequirement,
    coldChainVehicleAssigned: coldChainVehicleName,
    status,
    warnings,
  };
}
