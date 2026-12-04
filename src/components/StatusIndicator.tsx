import { AlertTriangle, CheckCircle2, Clock, HelpCircle, MinusCircle, XCircle } from 'lucide-react';
import type { CoordinatorActionStatus, ValidationStatus } from '../types/relief';

export type StatusValue =
  | ValidationStatus
  | CoordinatorActionStatus
  | 'READY'
  | 'BLOCKED'
  | 'VALID PLAN'
  | 'INVALID PLAN'
  | 'accepted'
  | 'superseded'
  | 'rejected'
  | 'irrelevant'
  | 'needs_review'
  | 'applied'
  | 'duplicate'
  | 'error'
  | 'IDLE'
  | 'STANDBY';

interface StatusIndicatorProps {
  status: StatusValue;
  labelOverride?: string;
}

export function StatusIndicator({ status, labelOverride }: StatusIndicatorProps) {
  const norm = status.toUpperCase();

  if (
    norm === 'VALID' ||
    norm === 'VALID PLAN' ||
    norm === 'ACCEPTED' ||
    norm === 'APPLIED' ||
    norm === 'READY'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#239B75]/35 bg-[#239B75]/10 text-[#197457] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#239B75] shrink-0" />
        <span>{labelOverride ?? norm}</span>
      </span>
    );
  }

  if (
    norm === 'WARNING' ||
    norm === 'NEEDS REVIEW' ||
    norm === 'NEEDS_REVIEW' ||
    norm === 'PENDING'
  ) {
    const label = norm === 'NEEDS_REVIEW' ? 'NEEDS REVIEW' : norm;
    const Icon = norm === 'PENDING' ? Clock : AlertTriangle;
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#FF9B45]/45 bg-[#FF9B45]/14 text-[#9E5311] whitespace-nowrap shrink-0">
        <Icon className="w-3.5 h-3.5 text-[#D9741D] shrink-0" />
        <span>{labelOverride ?? label}</span>
      </span>
    );
  }

  if (
    norm === 'REJECTED' ||
    norm === 'INVALID PLAN' ||
    norm === 'ERROR' ||
    norm === 'BLOCKED'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#E65353]/40 bg-[#E65353]/12 text-[#B32E2E] whitespace-nowrap shrink-0">
        <XCircle className="w-3.5 h-3.5 text-[#E65353] shrink-0" />
        <span>{labelOverride ?? norm}</span>
      </span>
    );
  }

  if (norm === 'SUPERSEDED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#263B50]/25 bg-[#263B50]/10 text-[#263B50] whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 text-[#263B50] shrink-0" />
        <span>{labelOverride ?? 'SUPERSEDED'}</span>
      </span>
    );
  }

  if (norm === 'IRRELEVANT' || norm === 'DUPLICATE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#263B50]/15 bg-[#F3F6F9] text-[#4B5E73] whitespace-nowrap shrink-0">
        <MinusCircle className="w-3.5 h-3.5 text-[#4B5E73] shrink-0" />
        <span>{labelOverride ?? norm}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-md border border-[#263B50]/15 bg-[#F3F6F9] text-[#4B5E73] whitespace-nowrap shrink-0">
      <HelpCircle className="w-3.5 h-3.5 text-[#4B5E73] shrink-0" />
      <span>{labelOverride ?? norm}</span>
    </span>
  );
}
