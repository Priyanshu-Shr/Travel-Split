import type {
  ExpenseCategory,
  ExpenseRecord,
  MemberRecord,
  StopRecord,
  TransferRecord,
} from '@/lib/finance';

export interface TripInfo {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  timezone: string;
  joinCode: string;
  status: 'planning' | 'ongoing' | 'closed';
  closedAt: string | null;
  budget: number | null;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  version: number;
}

export interface StopWithMeta extends StopRecord {
  version: number;
  updatedAt: string;
}

export interface ExpenseWithMeta extends ExpenseRecord {
  version: number;
  createdBy: string;
  updatedAt: string;
}

export interface SettlementPaymentRow {
  id: string;
  tripId: string;
  fromMember: string;
  toMember: string;
  amount: number;
  status: 'pending' | 'paid';
  paidAt: string | null;
}

export interface ActivityRow {
  id: string;
  tripId: string;
  actor: string;
  actorName: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface TripBundle {
  trip: TripInfo;
  currentMember: MemberRecord;
  members: MemberRecord[];
  stops: StopWithMeta[];
  expenses: ExpenseWithMeta[];
  transfers: TransferRecord[];
  categoryBudgets: Partial<Record<ExpenseCategory, number>>;
  settlementPayments: SettlementPaymentRow[];
  activityLog: ActivityRow[];
}
