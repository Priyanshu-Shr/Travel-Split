import type { MemberRecord } from './types';

/**
 * Converts an ISO timestamp to YYYY-MM-DD calendar date in the trip's timezone.
 */
export function toDateInTimezone(
  isoTimestamp: string,
  timezone = 'Asia/Kolkata'
): string {
  // If already a bare YYYY-MM-DD date string, return as-is
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoTimestamp)) {
    return isoTimestamp;
  }
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp: ${isoTimestamp}`);
  }
  // en-CA formats deterministically as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatShortDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export interface EligibilityCheck {
  eligible: boolean;
  reason?: 'Joined after this date' | 'Left before this date';
  badgeLabel?: string;
  joinDate: string;
  leftDate: string | null;
}

/**
 * Section 8.2 Eligibility Rule:
 * eligible(member, expense_date) =
 *   date(joined_at) <= expense_date
 *   AND (left_at is null OR expense_date <= date(left_at))
 */
export function checkMemberEligibility(
  member: Pick<MemberRecord, 'joinedAt' | 'leftAt'>,
  expenseDate: string,
  timezone = 'Asia/Kolkata'
): EligibilityCheck {
  const joinDate = toDateInTimezone(member.joinedAt, timezone);
  const leftDate = member.leftAt
    ? toDateInTimezone(member.leftAt, timezone)
    : null;

  if (expenseDate < joinDate) {
    return {
      eligible: false,
      reason: 'Joined after this date',
      badgeLabel: `Joins ${formatShortDate(joinDate)}`,
      joinDate,
      leftDate,
    };
  }

  if (leftDate !== null && expenseDate > leftDate) {
    return {
      eligible: false,
      reason: 'Left before this date',
      badgeLabel: `Left ${formatShortDate(leftDate)}`,
      joinDate,
      leftDate,
    };
  }

  return {
    eligible: true,
    joinDate,
    leftDate,
  };
}

export function isMemberEligible(
  member: Pick<MemberRecord, 'joinedAt' | 'leftAt'>,
  expenseDate: string,
  timezone = 'Asia/Kolkata'
): boolean {
  return checkMemberEligibility(member, expenseDate, timezone).eligible;
}
