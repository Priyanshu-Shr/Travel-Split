export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | string;

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
];

export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk';

export const TRAVEL_MODES: TravelMode[] = [
  'car',
  'bus',
  'train',
  'flight',
  'bike',
  'walk',
];

export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';

export type MemberRole = 'admin' | 'member';

export interface MemberRecord {
  id: string;
  userId?: string;
  displayName: string;
  role: MemberRole;
  joinedAt: string; // ISO UTC timestamp
  leftAt: string | null; // ISO UTC timestamp or null
  upiId?: string | null;
}

export interface ExpenseSplitRow {
  memberId: string;
  share: number; // integer minor units
  forceIncluded: boolean;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  amount: number; // integer minor units > 0
  category: ExpenseCategory;
  expenseDate: string; // YYYY-MM-DD in trip timezone
  paidBy: string; // memberId
  splitType: SplitType;
  isFixedCost: boolean;
  stopId?: string | null;
  notes?: string | null;
  receiptUrl?: string | null;
  originalAmount?: number | null; // integer minor units in original currency
  originalCurrency?: string | null;
  fxRate?: number | null;
  createdAt?: string;
  deletedAt?: string | null;
  splits: ExpenseSplitRow[];
}

export interface TransferRecord {
  id: string;
  fromMember: string;
  toMember: string;
  amount: number; // integer minor units > 0
  transferDate: string; // YYYY-MM-DD
  note?: string | null;
  createdAt?: string;
  deletedAt?: string | null;
}

export interface StopRecord {
  id: string;
  position: number;
  name: string;
  lat?: number | null;
  lng?: number | null;
  arrivalAt?: string | null;
  departureAt?: string | null;
  stayMinutes?: number | null;
  notes?: string | null;
  modeToNext?: TravelMode | null;
}

export interface MemberBalance {
  memberId: string;
  paid: number;
  consumed: number;
  transfersOut: number;
  transfersIn: number;
  net: number;
}

export interface SettlementPayment {
  from: string;
  to: string;
  amount: number; // integer minor units > 0
}

export interface LedgerEntry {
  kind: 'expense' | 'transfer';
  id: string;
  date: string;
  title: string;
  totalAmount: number;
  paidBy?: string;
  paidByName?: string;
  memberShare: number;
  delta: number;
  runningBalance: number;
  forceIncluded: boolean;
  isFixedCost: boolean;
  category?: ExpenseCategory;
  note?: string | null;
}

export interface ExcludedExpenseEntry {
  expenseId: string;
  date: string;
  title: string;
  totalAmount: number;
  paidByName: string;
  reason: 'Joined after this date' | 'Left before this date' | 'Not selected';
}

export interface MemberLedger {
  memberId: string;
  entries: LedgerEntry[];
  excludedExpenses: ExcludedExpenseEntry[];
  finalRunningBalance: number;
}
