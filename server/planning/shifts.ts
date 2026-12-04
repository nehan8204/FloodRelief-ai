import type {
  CampAllocation,
  ExtractedFact,
  FiveDayShiftRoster,
  MedicalPlan,
  ShiftScheduleEntry,
  ShiftsPlan,
  ValidationStatus,
} from '../../src/types/relief';
import {
  buildOperationDateLabels,
  formatHour24,
  parseWindowHours,
} from './dateUtils';

export function buildShiftsPlan(
  acceptedFacts: ExtractedFact[],
  camps: CampAllocation[],
  medical: MedicalPlan,
  operationDays: number,
  operationWindow = `${operationDays}-day operation`
): ShiftsPlan {
  const warnings: string[] = [];

  const volunteerFact = acceptedFacts.find((f) => f.factType === 'volunteer_count');
  const maxHoursFact = acceptedFacts.find((f) => f.factType === 'max_hours_per_volunteer');
  const opHoursFact = acceptedFacts.find((f) => f.factType === 'camp_operating_hours');
  const minVolFact = acceptedFacts.find((f) => f.factType === 'min_volunteers_per_camp_per_shift');

  const totalVolunteersAvailable = Math.max(0, Math.round(volunteerFact?.value ?? 0));
  const maxHoursPerVolunteerPerDay = maxHoursFact?.value ?? 8;
  const campOperatingWindow = opHoursFact?.textValue || '08:00 - 20:00';
  const { start: opStart, end: opEnd } = parseWindowHours(campOperatingWindow);
  const totalOpHours = opHoursFact?.value ?? Math.max(1, opEnd - opStart);
  const shiftsPerDay = Math.max(1, Math.round(opHoursFact?.tertiaryValue ?? 2));
  const shiftDurationHours =
    opHoursFact?.secondaryValue ?? Math.round((totalOpHours / shiftsPerDay) * 10) / 10;
  const minVolunteersPerCampPerShift = Math.max(0, Math.round(minVolFact?.value ?? 0));

  const activeCampsCount = camps.length;
  const requiredVolunteersPerShift = activeCampsCount * minVolunteersPerCampPerShift;
  const requiredVolunteerShiftsPerDay = requiredVolunteersPerShift * shiftsPerDay;

  const maxShiftsPerVolunteerPerDay =
    shiftDurationHours > 0 ? Math.floor(maxHoursPerVolunteerPerDay / shiftDurationHours) : 0;
  const availableVolunteerShiftsPerDay =
    totalVolunteersAvailable * maxShiftsPerVolunteerPerDay;

  const staffingSurplusOrDeficit =
    availableVolunteerShiftsPerDay - requiredVolunteerShiftsPerDay;

  const hoursPerAssignedVolunteer =
    availableVolunteerShiftsPerDay > 0 ? shiftDurationHours : 0;

  const doctorEndHour = medical.doctorEndHour24;
  const doctorName = medical.doctorName || 'Camp Doctor';

  const dailySchedule: ShiftScheduleEntry[] = [];
  let remainingPool = availableVolunteerShiftsPerDay;

  // Allocate volunteers fairly across shifts & camps while detecting understaffing
  for (let sIdx = 0; sIdx < shiftsPerDay; sIdx++) {
    const sStart = opStart + sIdx * shiftDurationHours;
    const sEnd = sStart + shiftDurationHours;
    const timeWindow = `${formatHour24(sStart)} - ${formatHour24(sEnd)}`;
    const shiftLabel =
      sIdx === 0
        ? 'Morning Shift (Shift 1)'
        : sIdx === 1
          ? 'Evening Shift (Shift 2)'
          : `Shift ${sIdx + 1}`;

    let doctorPresentWindow = 'Not scheduled';
    let doctorCoverageGapNote: string | null = null;

    if (doctorEndHour !== null) {
      if (sStart >= doctorEndHour) {
        doctorPresentWindow = 'No doctor on duty (after doctor hours)';
        doctorCoverageGapNote = `${doctorName} unavailable after ${formatHour24(
          doctorEndHour
        )}; triage / emergency referral protocol required.`;
      } else if (sEnd > doctorEndHour) {
        doctorPresentWindow = `${formatHour24(sStart)} - ${formatHour24(doctorEndHour)} (${doctorName})`;
        doctorCoverageGapNote = `${doctorName} departs at ${formatHour24(
          doctorEndHour
        )}; ${sEnd - doctorEndHour}h gap (${formatHour24(doctorEndHour)}-${formatHour24(sEnd)}).`;
      } else {
        doctorPresentWindow = `${timeWindow} (${doctorName} available)`;
      }
    }

    for (const camp of camps) {
      const assigned = Math.min(minVolunteersPerCampPerShift, remainingPool);
      remainingPool = Math.max(0, remainingPool - assigned);

      dailySchedule.push({
        campName: camp.campName,
        shiftName: shiftLabel,
        timeWindow,
        durationHours: shiftDurationHours,
        requiredVolunteers: minVolunteersPerCampPerShift,
        assignedVolunteers: assigned,
        doctorPresentWindow,
        doctorCoverageGapNote,
      });
    }
  }

  const dateLabels = buildOperationDateLabels(operationWindow, operationDays);
  const fiveDayRoster: FiveDayShiftRoster[] = dateLabels.map((dateLabel, idx) => ({
    dayNumber: idx + 1,
    dateLabel,
    entries: dailySchedule.map((e) => ({ ...e })),
  }));

  if (staffingSurplusOrDeficit < 0) {
    warnings.push(
      `Understaffing detected: ${Math.abs(
        staffingSurplusOrDeficit
      )} volunteer-shifts/day short (${availableVolunteerShiftsPerDay} available vs ${requiredVolunteerShiftsPerDay} required without exceeding ${maxHoursPerVolunteerPerDay}h/day limit).`
    );
  }

  if (doctorEndHour !== null && opEnd > doctorEndHour) {
    warnings.push(
      `Medical shift coverage notice: camps operate until ${formatHour24(
        opEnd
      )}, while ${doctorName} is available only until ${formatHour24(doctorEndHour)}.`
    );
  }

  const doctorCoverageSummary =
    doctorEndHour !== null
      ? `${doctorName} covers ${formatHour24(opStart)}-${formatHour24(
          doctorEndHour
        )} across Shift 1 and partial Shift 2; ${formatHour24(doctorEndHour)}-${formatHour24(
          opEnd
        )} requires standby referral.`
      : 'Doctor availability window not specified.';

  let status: ValidationStatus = 'VALID';
  if (staffingSurplusOrDeficit < 0 || shiftDurationHours > maxHoursPerVolunteerPerDay) {
    status = 'WARNING';
  }

  return {
    totalVolunteersAvailable,
    maxHoursPerVolunteerPerDay,
    campOperatingWindow,
    shiftsPerDay,
    shiftDurationHours,
    minVolunteersPerCampPerShift,
    requiredVolunteersPerShift,
    requiredVolunteerShiftsPerDay,
    availableVolunteerShiftsPerDay,
    staffingSurplusOrDeficit,
    hoursPerAssignedVolunteer,
    doctorCoverageSummary,
    dailySchedule,
    fiveDayRoster,
    fiveDayTotalVolunteerShifts: requiredVolunteerShiftsPerDay * operationDays,
    status,
    warnings,
  };
}
