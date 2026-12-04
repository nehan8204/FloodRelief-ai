export type AreaTag =
  | 'reading'
  | 'shelter'
  | 'food'
  | 'transport'
  | 'medical'
  | 'budget'
  | 'shifts';

export type PlanningArea =
  | 'shelter'
  | 'food'
  | 'transport'
  | 'medical'
  | 'budget'
  | 'shifts';

export type ValidationStatus = 'VALID' | 'WARNING' | 'REJECTED' | 'NEEDS REVIEW';

export type CoordinatorActionStatus =
  | 'Ready'
  | 'Pending'
  | 'Warning'
  | 'Blocked'
  | 'Needs review';

export interface RawMessage {
  id: string;
  index: number;
  rawText: string;
  contentHash: string;
  parsedSenderHint: string | null;
  parsedDateHint: string | null;
  parsedChannelHint: string | null;
  receivedAt: string;
  phase: 'initial' | 'update';
  updateNumber: number | null;
}

export interface ExtractedFact {
  id: string;
  sourceMessageId: string;
  sender: string;
  messageDate: string;
  effectiveDate: string | null;
  area: PlanningArea | 'governance';
  factType: string;
  entityName: string | null;
  value: number | null;
  secondaryValue: number | null;
  tertiaryValue: number | null;
  unit: string | null;
  textValue: string | null;
  capabilities: string[];
  restrictions: string[];
  replacesEarlierFact: boolean;
  uncertaintyFlag: boolean;
  isProposal: boolean;
  status: 'accepted' | 'superseded' | 'rejected' | 'irrelevant' | 'needs_review';
  resolutionNote: string;
}

export interface ExtractedMessageResult {
  messageId: string;
  sender: string;
  channel: string;
  messageDate: string;
  effectiveDate: string | null;
  detectedLanguage?: string;
  isIrrelevant: boolean;
  irrelevanceReason: string | null;
  primaryCategory: PlanningArea | 'governance' | 'irrelevant';
  affectedAreas: PlanningArea[];
  facts: ExtractedFact[];
  classification: 'accepted' | 'superseded' | 'rejected' | 'irrelevant' | 'needs_review';
  statusReason: string;
}

export interface ModelCallTrace {
  callNumber: number;
  timestamp: string;
  phase: 'initial_run' | 'live_update';
  updateIndex: number | null;
  model: string;
  areaTag: AreaTag;
  input: string;
  output: string;
  usageMetadataAvailable: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
  status: 'success' | 'error';
  errorMessage: string | null;
}

export interface TokenTotals {
  callCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  usageMetadataComplete: boolean;
}

export interface RejectedProposal {
  id: string;
  messageId: string;
  rawText: string;
  sender: string;
  messageDate: string;
  rejectionReason: string;
  violatedRule: string;
  actualValue: string;
  permittedValue: string;
  sourceRuleReference: string;
  planPreserved: boolean;
  timestamp: string;
}

export interface ValidationCheck {
  id: string;
  area: PlanningArea;
  rule: string;
  actualValue: string;
  permittedValue: string;
  status: ValidationStatus;
  sourceMessageOrRule: string;
  explanation: string;
}

export interface CustomConstraintItem {
  id: string;
  area: PlanningArea;
  description: string;
  sourceMessageId: string;
  enforced: boolean;
  status: ValidationStatus;
  note: string;
}

export interface CampAllocation {
  campName: string;
  capacity: number;
  allocatedPeople: number;
  allocatedFamilies: number;
  womenAndChildrenCount: number;
  generalPopulationCount: number;
  separateWomenChildrenSection: boolean;
  utilizationPct: number;
  accessRestriction: string | null;
  sourceMessageId: string;
}

export interface ShelterPlan {
  totalFamilies: number;
  householdSize: number;
  totalDisplacedPeople: number;
  unhousedPeople: number;
  womenAndChildrenRatioPct: number;
  totalWomenAndChildren: number;
  totalCampCapacity: number;
  activeCampsCount: number;
  beddingKitUnitCost: number;
  beddingTotalCost: number;
  camps: CampAllocation[];
  familyCountResolutionNote: string;
  status: ValidationStatus;
  warnings: string[];
}

export interface FoodDailyDispatch {
  dayNumber: number;
  dateLabel: string;
  dailyKg: number;
  cumulativeKg: number;
  dailyCost: number;
  cumulativeCost: number;
  trancheReleasedSoFar: number | null;
  cashflowNote: string;
}

export interface FoodPlan {
  families: number;
  rationKgPerFamilyPerDay: number;
  operationDays: number;
  dailyFoodKg: number;
  totalFoodKg: number;
  rationPricePerKg: number;
  deliveryFee: number;
  deliveryFree: boolean;
  totalFoodCost: number;
  foodBudgetPool: number;
  remainingFoodBudget: number;
  tranches: Array<{
    amount: number;
    releaseDate: string;
    sourceMessageId: string;
  }>;
  dailyFoodSchedule: FoodDailyDispatch[];
  trancheStatusNote: string;
  priceSourceMessageId: string;
  status: ValidationStatus;
  warnings: string[];
}

export interface VehicleAllocation {
  vehicleName: string;
  fleetCount: number;
  capacityKgPerTrip: number;
  costPerTrip: number;
  capabilities: string[];
  assignedTrips: number;
  assignedCargoKg: number;
  cargoDescription: string;
  assignedCamps: string[];
  totalCost: number;
  capacityUtilizationPct: number;
  sourceMessageId: string;
}

export interface TransportPlan {
  totalFoodCargoKg: number;
  totalTrips: number;
  totalTruckTrips: number;
  totalTransportCost: number;
  roadRestrictions: Array<{
    location: string;
    restriction: string;
    sourceMessageId: string;
  }>;
  vehicleAllocations: VehicleAllocation[];
  coldChainCompliant: boolean;
  coldChainNote: string;
  status: ValidationStatus;
  warnings: string[];
}

export interface MedicalCoverageSlot {
  windowLabel: string;
  status: 'COVERED' | 'UNCOVERED' | 'STANDBY';
  assignedLead: string;
  note: string;
}

export interface MedicalPlan {
  totalPeople: number;
  medicinePacksRequired: number;
  medicineUnitCost: number;
  totalMedicalCost: number;
  medicalBudgetPool: number;
  remainingMedicalBudget: number;
  doctorName: string | null;
  doctorAvailabilityWindow: string;
  doctorEndHour24: number | null;
  uncoveredOperatingHours: string | null;
  coverageSchedule: MedicalCoverageSlot[];
  coldChainRequirement: string;
  coldChainVehicleAssigned: string | null;
  status: ValidationStatus;
  warnings: string[];
}

export interface BudgetPoolStatus {
  poolKey: string;
  poolLabel: string;
  restrictionLabel: string;
  allocatedLimit: number;
  plannedExpenditure: number;
  remainingBalance: number;
  utilizationPct: number;
  status: ValidationStatus;
  lineItems: Array<{
    label: string;
    amount: number;
    area: PlanningArea;
  }>;
  sourceMessageIds: string[];
}

export interface BudgetPlan {
  totalAvailableFunds: number;
  totalPlannedExpenditure: number;
  totalRemainingBalance: number;
  crossPoolTransfersAllowed: boolean;
  pools: BudgetPoolStatus[];
  status: ValidationStatus;
  warnings: string[];
}

export interface ShiftScheduleEntry {
  campName: string;
  shiftName: string;
  timeWindow: string;
  durationHours: number;
  requiredVolunteers: number;
  assignedVolunteers: number;
  doctorPresentWindow: string;
  doctorCoverageGapNote: string | null;
}

export interface FiveDayShiftRoster {
  dayNumber: number;
  dateLabel: string;
  entries: ShiftScheduleEntry[];
}

export interface ShiftsPlan {
  totalVolunteersAvailable: number;
  maxHoursPerVolunteerPerDay: number;
  campOperatingWindow: string;
  shiftsPerDay: number;
  shiftDurationHours: number;
  minVolunteersPerCampPerShift: number;
  requiredVolunteersPerShift: number;
  requiredVolunteerShiftsPerDay: number;
  availableVolunteerShiftsPerDay: number;
  staffingSurplusOrDeficit: number;
  hoursPerAssignedVolunteer: number;
  doctorCoverageSummary: string;
  dailySchedule: ShiftScheduleEntry[];
  fiveDayRoster: FiveDayShiftRoster[];
  fiveDayTotalVolunteerShifts: number;
  status: ValidationStatus;
  warnings: string[];
}

export interface DayVehicleDispatch {
  vehicleId?: string;
  vehicleName: string;
  vehicleType?: 'truck' | 'pickup' | 'cold_van' | 'boat' | 'other';
  tripsToday: number;
  totalAllocatedTrips?: number;
  tripRangeLabel?: string;
  cargoKgToday: number;
  capacityKgPerTrip?: number;
  capacityUtilizationTodayPct?: number;
  assignedCamps?: string[];
  capabilities?: string[];
  cargoCategory?: string;
  cargoSummary: string;
  routeNote: string;
  estimatedCostToday: number;
  coldChainRequired?: boolean;
  coldChainCompliant?: boolean;
  requiresBridgeHandoff?: boolean;
  roadRestrictionsApplied?: string[];
  specialHandling?: string[];
}

export interface DayPlan {
  dayNumber: number;
  dateLabel: string;
  readinessStatus: 'READY' | 'WARNING' | 'BLOCKED';
  foodDispatch: {
    dailyKg: number;
    cumulativeKg: number;
    dailyCost: number;
    campShares: Array<{ campName: string; kg: number }>;
    note: string;
  };
  shelterOperations: {
    activeCamps: number;
    housedPeople: number;
    unhousedPeople: number;
    womenAndChildrenCount: number;
    beddingSetupToday: boolean;
    note: string;
  };
  vehicleDeliveries: DayVehicleDispatch[];
  medicalCoverage: {
    coveredWindow: string;
    uncoveredWindow: string | null;
    coldChainActive: boolean;
    packsDistributedToday: number;
    note: string;
  };
  volunteerShifts: {
    morningShiftSummary: string;
    eveningShiftSummary: string;
    assignedPerDay: number;
    requiredPerDay: number;
    deficit: number;
    entries: ShiftScheduleEntry[];
  };
  dailyExpenseRs: number;
  cumulativeExpenseRs: number;
  releasedFundsAvailableRs: number;
  cashflowNote: string;
  tasks: Array<{
    id: string;
    area: PlanningArea;
    action: string;
    detail: string;
    status: CoordinatorActionStatus;
  }>;
  warnings: string[];
}

export interface CoordinatorAction {
  id: string;
  area: PlanningArea;
  task: string;
  quantity: string;
  destination: string;
  deadline: string;
  restriction: string;
  status: CoordinatorActionStatus;
  sourceMessageId: string;
  rationale: string;
}

export interface DecisionExplanation {
  id: string;
  area: PlanningArea | 'governance';
  title: string;
  status: 'accepted' | 'warning' | 'rejected';
  sourceMessage: {
    messageId: string;
    sender: string;
    date: string;
    excerpt: string;
  };
  extractedFact: string;
  conflict: string | null;
  rule: string;
  calculation: string;
  finalDecision: string;
  affectedOperations: string[];
}

export interface OperationalPlan {
  generatedAt: string;
  operationDays: number;
  operationWindow: string;
  overallStatus: ValidationStatus;
  shortfallPriorityRule: string;
  summary: {
    totalFamilies: number;
    totalPeople: number;
    totalFoodKg: number;
    totalBudgetAvailable: number;
    totalPlannedSpend: number;
    activeCamps: number;
    availableVolunteers: number;
    requiredVolunteerShiftsPerDay: number;
    unresolvedIssuesCount: number;
  };
  shelter: ShelterPlan;
  food: FoodPlan;
  transport: TransportPlan;
  medical: MedicalPlan;
  budget: BudgetPlan;
  shifts: ShiftsPlan;
  dailySchedule: DayPlan[];
  coordinatorActions: CoordinatorAction[];
  decisionExplanations: DecisionExplanation[];
  validations: ValidationCheck[];
  customConstraints: CustomConstraintItem[];
}

export interface LiveUpdateRecord {
  updateIndex: number;
  timestamp: string;
  rawMessage: string;
  messageId: string;
  status: 'applied' | 'rejected' | 'irrelevant' | 'error' | 'duplicate';
  statusReason: string;
  detectedChanges: string[];
  affectedAreas: PlanningArea[];
  modelCallsUsed: number;
  updateTokens: TokenTotals;
  durationMs: number;
  planPreserved: boolean;
  diffSummary: Array<{
    field: string;
    area: PlanningArea;
    previous: string;
    updated: string;
  }>;
}

export interface SystemState {
  runId: string | null;
  sourceFilename: string | null;
  modelName: string;
  modelJustification: string;
  lastRunDurationMs: number | null;
  messages: RawMessage[];
  extractedMessages: ExtractedMessageResult[];
  originalFacts: ExtractedFact[];
  acceptedFacts: ExtractedFact[];
  supersededFacts: ExtractedFact[];
  rejectedProposals: RejectedProposal[];
  plan: OperationalPlan | null;
  traces: ModelCallTrace[];
  updates: LiveUpdateRecord[];
  tokenSummary: {
    initialRun: TokenTotals;
    updates: Array<{ updateIndex: number } & TokenTotals>;
    grandTotal: TokenTotals;
  };
  lastError: string | null;
}
