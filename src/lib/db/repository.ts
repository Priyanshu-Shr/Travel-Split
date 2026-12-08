import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  checkMemberEligibility,
  computeBalances,
  computeSettlement,
  type ExpenseCategory,
  type ExpenseRecord,
  type MemberRecord,
  type MemberRole,
  type SplitType,
  type StopRecord,
  type TransferRecord,
  type TravelMode,
} from '@/lib/finance';
import { emitTripEvent } from './events';
import { getDb } from './sqlite';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function runInTx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(db: DatabaseSync): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    }
    const exists = db
      .prepare('SELECT id FROM trips WHERE join_code = ?')
      .get(code);
    if (!exists) return code;
  }
  throw new Error('Could not generate unique join code.');
}

export function logActivity(
  db: DatabaseSync,
  tripId: string,
  actorUserId: string,
  type: string,
  payload: Record<string, unknown>
): void {
  db.prepare(
    'INSERT INTO activity_log (id, trip_id, actor, type, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    tripId,
    actorUserId,
    type,
    JSON.stringify(payload),
    new Date().toISOString()
  );
}

export interface TripRow {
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
  trip: TripRow;
  currentMember: MemberRecord;
  members: MemberRecord[];
  stops: (StopRecord & { version: number; updatedAt: string })[];
  expenses: (ExpenseRecord & { version: number; createdBy: string; updatedAt: string })[];
  transfers: TransferRecord[];
  categoryBudgets: Partial<Record<ExpenseCategory, number>>;
  settlementPayments: SettlementPaymentRow[];
  activityLog: ActivityRow[];
}

export function requireMembership(
  db: DatabaseSync,
  tripId: string,
  userId: string
): MemberRecord {
  const row = db
    .prepare(
      `SELECT tm.id, tm.user_id, p.display_name, tm.role, tm.joined_at, tm.left_at, p.upi_id
       FROM trip_members tm
       JOIN profiles p ON p.id = tm.user_id
       WHERE tm.trip_id = ? AND tm.user_id = ?`
    )
    .get(tripId, userId) as
    | {
        id: string;
        user_id: string;
        display_name: string;
        role: MemberRole;
        joined_at: string;
        left_at: string | null;
        upi_id: string | null;
      }
    | undefined;

  if (!row) {
    throw new ApiError(403, 'You are not a member of this trip.');
  }

  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role,
    joinedAt: row.joined_at,
    leftAt: row.left_at,
    upiId: row.upi_id,
  };
}

export function requireAdmin(
  db: DatabaseSync,
  tripId: string,
  userId: string
): MemberRecord {
  const member = requireMembership(db, tripId, userId);
  if (member.role !== 'admin') {
    throw new ApiError(403, 'Only a Trip Admin can perform this action.');
  }
  return member;
}

export function getTripRow(db: DatabaseSync, tripId: string): TripRow {
  const row = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as
    | {
        id: string;
        name: string;
        origin: string;
        destination: string;
        start_date: string;
        end_date: string;
        currency: string;
        timezone: string;
        join_code: string;
        status: 'planning' | 'ongoing' | 'closed';
        closed_at: string | null;
        budget: number | null;
        is_demo: number;
        created_by: string;
        created_at: string;
        version: number;
      }
    | undefined;

  if (!row) {
    throw new ApiError(404, 'Trip not found.');
  }

  return {
    id: row.id,
    name: row.name,
    origin: row.origin,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    currency: row.currency,
    timezone: row.timezone,
    joinCode: row.join_code,
    status: row.status,
    closedAt: row.closed_at,
    budget: row.budget,
    isDemo: row.is_demo === 1,
    createdBy: row.created_by,
    createdAt: row.created_at,
    version: row.version,
  };
}

export function listUserTrips(userId: string): (TripRow & {
  memberCount: number;
  totalSpent: number;
  myRole: MemberRole;
})[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT t.*, tm.role AS my_role,
        (SELECT COUNT(*) FROM trip_members tm2 WHERE tm2.trip_id = t.id) AS member_count,
        (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.trip_id = t.id AND e.deleted_at IS NULL) AS total_spent
       FROM trips t
       JOIN trip_members tm ON tm.trip_id = t.id
       WHERE tm.user_id = ?
       ORDER BY t.created_at DESC`
    )
    .all(userId) as {
    id: string;
    name: string;
    origin: string;
    destination: string;
    start_date: string;
    end_date: string;
    currency: string;
    timezone: string;
    join_code: string;
    status: 'planning' | 'ongoing' | 'closed';
    closed_at: string | null;
    budget: number | null;
    is_demo: number;
    created_by: string;
    created_at: string;
    version: number;
    my_role: MemberRole;
    member_count: number;
    total_spent: number;
  }[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    origin: r.origin,
    destination: r.destination,
    startDate: r.start_date,
    endDate: r.end_date,
    currency: r.currency,
    timezone: r.timezone,
    joinCode: r.join_code,
    status: r.status,
    closedAt: r.closed_at,
    budget: r.budget,
    isDemo: r.is_demo === 1,
    createdBy: r.created_by,
    createdAt: r.created_at,
    version: r.version,
    myRole: r.my_role,
    memberCount: r.member_count,
    totalSpent: r.total_spent,
  }));
}

export function getTripBundle(tripId: string, userId: string): TripBundle {
  const db = getDb();
  const currentMember = requireMembership(db, tripId, userId);
  const trip = getTripRow(db, tripId);

  const memberRows = db
    .prepare(
      `SELECT tm.id, tm.user_id, p.display_name, tm.role, tm.joined_at, tm.left_at, p.upi_id
       FROM trip_members tm
       JOIN profiles p ON p.id = tm.user_id
       WHERE tm.trip_id = ?
       ORDER BY tm.joined_at ASC, tm.id ASC`
    )
    .all(tripId) as {
    id: string;
    user_id: string;
    display_name: string;
    role: MemberRole;
    joined_at: string;
    left_at: string | null;
    upi_id: string | null;
  }[];

  const members: MemberRecord[] = memberRows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    displayName: r.display_name,
    role: r.role,
    joinedAt: r.joined_at,
    leftAt: r.left_at,
    upiId: r.upi_id,
  }));

  const stopRows = db
    .prepare('SELECT * FROM stops WHERE trip_id = ? ORDER BY position ASC')
    .all(tripId) as {
    id: string;
    position: number;
    name: string;
    lat: number | null;
    lng: number | null;
    arrival_at: string | null;
    departure_at: string | null;
    stay_minutes: number | null;
    notes: string | null;
    mode_to_next: TravelMode | null;
    version: number;
    updated_at: string;
  }[];

  const stops = stopRows.map((s) => ({
    id: s.id,
    position: s.position,
    name: s.name,
    lat: s.lat,
    lng: s.lng,
    arrivalAt: s.arrival_at,
    departureAt: s.departure_at,
    stayMinutes: s.stay_minutes,
    notes: s.notes,
    modeToNext: s.mode_to_next,
    version: s.version,
    updatedAt: s.updated_at,
  }));

  const expRows = db
    .prepare(
      `SELECT * FROM expenses WHERE trip_id = ? AND deleted_at IS NULL
       ORDER BY expense_date DESC, created_at DESC`
    )
    .all(tripId) as {
    id: string;
    title: string;
    amount: number;
    category: ExpenseCategory;
    expense_date: string;
    paid_by: string;
    split_type: SplitType;
    is_fixed_cost: number;
    stop_id: string | null;
    notes: string | null;
    receipt_url: string | null;
    original_amount: number | null;
    original_currency: string | null;
    fx_rate: number | null;
    created_by: string;
    created_at: string;
    updated_at: string;
    version: number;
  }[];

  const splitRows = db
    .prepare(
      `SELECT es.expense_id, es.member_id, es.share, es.force_included
       FROM expense_splits es
       JOIN expenses e ON e.id = es.expense_id
       WHERE e.trip_id = ? AND e.deleted_at IS NULL`
    )
    .all(tripId) as {
    expense_id: string;
    member_id: string;
    share: number;
    force_included: number;
  }[];

  const splitsByExp = new Map<
    string,
    { memberId: string; share: number; forceIncluded: boolean }[]
  >();
  for (const sp of splitRows) {
    const arr = splitsByExp.get(sp.expense_id) ?? [];
    arr.push({
      memberId: sp.member_id,
      share: sp.share,
      forceIncluded: sp.force_included === 1,
    });
    splitsByExp.set(sp.expense_id, arr);
  }

  const expenses = expRows.map((e) => ({
    id: e.id,
    title: e.title,
    amount: e.amount,
    category: e.category,
    expenseDate: e.expense_date,
    paidBy: e.paid_by,
    splitType: e.split_type,
    isFixedCost: e.is_fixed_cost === 1,
    stopId: e.stop_id,
    notes: e.notes,
    receiptUrl: e.receipt_url,
    originalAmount: e.original_amount,
    originalCurrency: e.original_currency,
    fxRate: e.fx_rate,
    createdBy: e.created_by,
    createdAt: e.created_at,
    updatedAt: e.updated_at,
    version: e.version,
    splits: splitsByExp.get(e.id) ?? [],
  }));

  const transferRows = db
    .prepare(
      `SELECT * FROM transfers WHERE trip_id = ? AND deleted_at IS NULL
       ORDER BY transfer_date DESC, created_at DESC`
    )
    .all(tripId) as {
    id: string;
    from_member: string;
    to_member: string;
    amount: number;
    transfer_date: string;
    note: string | null;
    created_at: string;
  }[];

  const transfers: TransferRecord[] = transferRows.map((t) => ({
    id: t.id,
    fromMember: t.from_member,
    toMember: t.to_member,
    amount: t.amount,
    transferDate: t.transfer_date,
    note: t.note,
    createdAt: t.created_at,
  }));

  const catBudgetRows = db
    .prepare('SELECT category, amount FROM category_budgets WHERE trip_id = ?')
    .all(tripId) as { category: ExpenseCategory; amount: number }[];
  const categoryBudgets: Partial<Record<ExpenseCategory, number>> = {};
  for (const cb of catBudgetRows) {
    categoryBudgets[cb.category] = cb.amount;
  }

  const settlementRows = db
    .prepare('SELECT * FROM settlement_payments WHERE trip_id = ?')
    .all(tripId) as {
    id: string;
    trip_id: string;
    from_member: string;
    to_member: string;
    amount: number;
    status: 'pending' | 'paid';
    paid_at: string | null;
  }[];

  const settlementPayments: SettlementPaymentRow[] = settlementRows.map((s) => ({
    id: s.id,
    tripId: s.trip_id,
    fromMember: s.from_member,
    toMember: s.to_member,
    amount: s.amount,
    status: s.status,
    paidAt: s.paid_at,
  }));

  const activityRows = db
    .prepare(
      `SELECT a.*, COALESCE(p.display_name, 'System') AS actor_name
       FROM activity_log a
       LEFT JOIN profiles p ON p.id = a.actor
       WHERE a.trip_id = ?
       ORDER BY a.created_at DESC
       LIMIT 100`
    )
    .all(tripId) as {
    id: string;
    trip_id: string;
    actor: string;
    actor_name: string;
    type: string;
    payload: string;
    created_at: string;
  }[];

  const activityLog: ActivityRow[] = activityRows.map((a) => ({
    id: a.id,
    tripId: a.trip_id,
    actor: a.actor,
    actorName: a.actor_name,
    type: a.type,
    payload: JSON.parse(a.payload || '{}') as Record<string, unknown>,
    createdAt: a.created_at,
  }));

  return {
    trip,
    currentMember,
    members,
    stops,
    expenses,
    transfers,
    categoryBudgets,
    settlementPayments,
    activityLog,
  };
}

export function createTrip(input: {
  userId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  status?: 'planning' | 'ongoing';
  budget?: number | null;
  intermediateStops?: { name: string; modeToNext?: TravelMode }[];
  originMode?: TravelMode;
}): TripRow {
  const db = getDb();
  const tripId = crypto.randomUUID();
  const now = new Date().toISOString();

  const trip = runInTx(db, () => {
    const joinCode = generateJoinCode(db);
    const status = input.status ?? 'ongoing';

    db.prepare(
      `INSERT INTO trips (id, name, origin, destination, start_date, end_date, currency, timezone, join_code, status, budget, created_by, created_at, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, ?, ?, ?, 1)`
    ).run(
      tripId,
      input.name.trim(),
      input.origin.trim(),
      input.destination.trim(),
      input.startDate,
      input.endDate,
      input.currency.toUpperCase(),
      joinCode,
      status,
      input.budget ?? null,
      input.userId,
      now
    );

    const memberId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO trip_members (id, trip_id, user_id, role, joined_at, left_at)
       VALUES (?, ?, ?, 'admin', ?, NULL)`
    ).run(memberId, tripId, input.userId, now);

    // Create Origin, optional intermediate stops, and Destination
    const mids = input.intermediateStops ?? [];
    db.prepare(
      `INSERT INTO stops (id, trip_id, position, name, mode_to_next, version, updated_at)
       VALUES (?, ?, 1, ?, ?, 1, ?)`
    ).run(
      crypto.randomUUID(),
      tripId,
      input.origin.trim(),
      input.originMode ?? 'car',
      now
    );

    let pos = 2;
    for (const mid of mids) {
      db.prepare(
        `INSERT INTO stops (id, trip_id, position, name, mode_to_next, version, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(
        crypto.randomUUID(),
        tripId,
        pos++,
        mid.name.trim(),
        mid.modeToNext ?? 'car',
        now
      );
    }

    db.prepare(
      `INSERT INTO stops (id, trip_id, position, name, mode_to_next, version, updated_at)
       VALUES (?, ?, ?, ?, NULL, 1, ?)`
    ).run(crypto.randomUUID(), tripId, pos, input.destination.trim(), now);

    logActivity(db, tripId, input.userId, 'trip_created', {
      name: input.name.trim(),
    });

    return getTripRow(db, tripId);
  });

  return trip;
}

export function getJoinPreview(joinCode: string): {
  trip: Pick<TripRow, 'id' | 'name' | 'origin' | 'destination' | 'startDate' | 'endDate' | 'status' | 'currency'>;
  members: { displayName: string; role: MemberRole }[];
} {
  const db = getDb();
  const normalized = joinCode.trim().toUpperCase();
  const row = db
    .prepare(
      'SELECT id, name, origin, destination, start_date, end_date, status, currency FROM trips WHERE join_code = ?'
    )
    .get(normalized) as
    | {
        id: string;
        name: string;
        origin: string;
        destination: string;
        start_date: string;
        end_date: string;
        status: 'planning' | 'ongoing' | 'closed';
        currency: string;
      }
    | undefined;

  if (!row) {
    throw new ApiError(404, 'Invalid or expired join code.');
  }

  const members = db
    .prepare(
      `SELECT p.display_name, tm.role
       FROM trip_members tm
       JOIN profiles p ON p.id = tm.user_id
       WHERE tm.trip_id = ?
       ORDER BY tm.joined_at ASC`
    )
    .all(row.id) as { display_name: string; role: MemberRole }[];

  return {
    trip: {
      id: row.id,
      name: row.name,
      origin: row.origin,
      destination: row.destination,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
      currency: row.currency,
    },
    members: members.map((m) => ({
      displayName: m.display_name,
      role: m.role,
    })),
  };
}

export function joinTripByCode(
  joinCode: string,
  userId: string
): { tripId: string; alreadyMember: boolean } {
  const db = getDb();
  const normalized = joinCode.trim().toUpperCase();
  const trip = db
    .prepare('SELECT id, status FROM trips WHERE join_code = ?')
    .get(normalized) as { id: string; status: string } | undefined;

  if (!trip) {
    throw new ApiError(404, 'Invalid or expired join code.');
  }

  const existing = db
    .prepare('SELECT id FROM trip_members WHERE trip_id = ? AND user_id = ?')
    .get(trip.id, userId) as { id: string } | undefined;

  if (existing) {
    return { tripId: trip.id, alreadyMember: true };
  }

  if (trip.status === 'closed') {
    throw new ApiError(400, 'This trip is already closed.');
  }

  const now = new Date().toISOString();
  runInTx(db, () => {
    db.prepare(
      `INSERT INTO trip_members (id, trip_id, user_id, role, joined_at, left_at)
       VALUES (?, ?, ?, 'member', ?, NULL)`
    ).run(crypto.randomUUID(), trip.id, userId, now);

    const profile = db
      .prepare('SELECT display_name FROM profiles WHERE id = ?')
      .get(userId) as { display_name: string } | undefined;

    logActivity(db, trip.id, userId, 'member_joined', {
      displayName: profile?.display_name ?? 'Member',
      joinedAt: now,
    });
  });

  emitTripEvent({ tripId: trip.id, entity: 'member', action: 'joined', actorId: userId });
  return { tripId: trip.id, alreadyMember: false };
}

export function regenerateJoinCode(tripId: string, userId: string): string {
  const db = getDb();
  requireAdmin(db, tripId, userId);

  const code = runInTx(db, () => {
    const newCode = generateJoinCode(db);
    db.prepare(
      'UPDATE trips SET join_code = ?, version = version + 1 WHERE id = ?'
    ).run(newCode, tripId);
    logActivity(db, tripId, userId, 'join_code_regenerated', {});
    return newCode;
  });

  emitTripEvent({ tripId, entity: 'trip', action: 'code_regenerated', actorId: userId });
  return code;
}

export function updateTripSettings(
  tripId: string,
  userId: string,
  input: {
    version: number;
    name?: string;
    startDate?: string;
    endDate?: string;
    currency?: string;
    status?: 'planning' | 'ongoing';
    budget?: number | null;
    categoryBudgets?: Partial<Record<ExpenseCategory, number | null>>;
  }
): TripRow {
  const db = getDb();
  requireAdmin(db, tripId, userId);

  const updated = runInTx(db, () => {
    const current = getTripRow(db, tripId);
    if (current.version !== input.version) {
      throw new ApiError(
        409,
        'Someone just changed this – review and retry',
        current
      );
    }

    const res = db
      .prepare(
        `UPDATE trips
         SET name = ?, start_date = ?, end_date = ?, currency = ?,
             status = ?, budget = ?, version = version + 1
         WHERE id = ? AND version = ?`
      )
      .run(
        input.name?.trim() ?? current.name,
        input.startDate ?? current.startDate,
        input.endDate ?? current.endDate,
        (input.currency ?? current.currency).toUpperCase(),
        current.status === 'closed' ? 'closed' : (input.status ?? current.status),
        input.budget === undefined ? current.budget : input.budget,
        tripId,
        input.version
      );

    if (res.changes === 0) {
      throw new ApiError(
        409,
        'Someone just changed this – review and retry',
        getTripRow(db, tripId)
      );
    }

    if (input.categoryBudgets) {
      for (const [cat, amt] of Object.entries(input.categoryBudgets)) {
        if (amt === null || amt <= 0) {
          db.prepare(
            'DELETE FROM category_budgets WHERE trip_id = ? AND category = ?'
          ).run(tripId, cat);
        } else {
          db.prepare(
            `INSERT INTO category_budgets (trip_id, category, amount)
             VALUES (?, ?, ?)
             ON CONFLICT(trip_id, category) DO UPDATE SET amount = excluded.amount`
          ).run(tripId, cat, amt);
        }
      }
    }

    logActivity(db, tripId, userId, 'trip_updated', {
      name: input.name ?? current.name,
    });

    return getTripRow(db, tripId);
  });

  emitTripEvent({ tripId, entity: 'trip', action: 'updated', actorId: userId });
  return updated;
}

export function deleteTrip(tripId: string, userId: string): void {
  const db = getDb();
  requireAdmin(db, tripId, userId);
  db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
}

export function updateMember(
  tripId: string,
  userId: string,
  targetMemberId: string,
  action: {
    type: 'set_role' | 'mark_left' | 'rejoin' | 'remove';
    role?: MemberRole;
    leftAt?: string;
  }
): void {
  const db = getDb();
  requireAdmin(db, tripId, userId);

  runInTx(db, () => {
    const target = db
      .prepare(
        `SELECT tm.*, p.display_name
         FROM trip_members tm
         JOIN profiles p ON p.id = tm.user_id
         WHERE tm.id = ? AND tm.trip_id = ?`
      )
      .get(targetMemberId, tripId) as
      | {
          id: string;
          user_id: string;
          role: MemberRole;
          joined_at: string;
          left_at: string | null;
          display_name: string;
        }
      | undefined;

    if (!target) {
      throw new ApiError(404, 'Member not found.');
    }

    const countOtherAdmins = () => {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM trip_members
           WHERE trip_id = ? AND id <> ? AND role = 'admin'`
        )
        .get(tripId, targetMemberId) as { cnt: number };
      return row.cnt;
    };

    if (action.type === 'set_role') {
      const nextRole = action.role ?? 'member';
      if (target.role === 'admin' && nextRole !== 'admin' && countOtherAdmins() === 0) {
        throw new ApiError(400, 'A trip must always have at least one admin.');
      }
      db.prepare('UPDATE trip_members SET role = ? WHERE id = ?').run(
        nextRole,
        targetMemberId
      );
      logActivity(db, tripId, userId, 'member_role_changed', {
        memberName: target.display_name,
        role: nextRole,
      });
    } else if (action.type === 'mark_left') {
      const leftAt = action.leftAt ?? new Date().toISOString();
      db.prepare('UPDATE trip_members SET left_at = ? WHERE id = ?').run(
        leftAt,
        targetMemberId
      );
      logActivity(db, tripId, userId, 'member_left', {
        memberName: target.display_name,
        leftAt,
      });
    } else if (action.type === 'rejoin') {
      db.prepare('UPDATE trip_members SET left_at = NULL WHERE id = ?').run(
        targetMemberId
      );
      logActivity(db, tripId, userId, 'member_rejoined', {
        memberName: target.display_name,
        rejoinedAt: new Date().toISOString(),
        originalJoinedAt: target.joined_at,
      });
    } else if (action.type === 'remove') {
      if (target.role === 'admin' && countOtherAdmins() === 0) {
        throw new ApiError(400, 'A trip must always have at least one admin.');
      }
      const hasExpenses = db
        .prepare(
          `SELECT 1 FROM expenses WHERE trip_id = ? AND deleted_at IS NULL AND paid_by = ?
           UNION
           SELECT 1 FROM expense_splits es JOIN expenses e ON e.id = es.expense_id
           WHERE e.trip_id = ? AND e.deleted_at IS NULL AND es.member_id = ?
           LIMIT 1`
        )
        .get(tripId, targetMemberId, tripId, targetMemberId);

      if (hasExpenses) {
        throw new ApiError(
          400,
          'Member has existing expenses. Mark them as left instead of removing.'
        );
      }

      db.prepare('DELETE FROM trip_members WHERE id = ?').run(targetMemberId);
      logActivity(db, tripId, userId, 'member_removed', {
        memberName: target.display_name,
      });
    }
  });

  emitTripEvent({ tripId, entity: 'member', action: action.type, actorId: userId });
}

function computeStayMinutes(
  arrivalAt: string | null | undefined,
  departureAt: string | null | undefined,
  explicitStayMinutes: number | null | undefined
): number | null {
  if (explicitStayMinutes !== undefined && explicitStayMinutes !== null) {
    return explicitStayMinutes;
  }
  if (arrivalAt && departureAt) {
    const a = Date.parse(arrivalAt);
    const d = Date.parse(departureAt);
    if (!Number.isNaN(a) && !Number.isNaN(d) && d >= a) {
      return Math.round((d - a) / 60000);
    }
  }
  return null;
}

export function insertStopAfter(
  tripId: string,
  userId: string,
  input: {
    afterStopId?: string | null;
    name: string;
    arrivalAt?: string | null;
    departureAt?: string | null;
    stayMinutes?: number | null;
    notes?: string | null;
    modeToNext?: TravelMode | null;
  }
): string {
  const db = getDb();
  requireMembership(db, tripId, userId);

  const newId = runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot modify stops on a closed trip.');
    }

    const stops = db
      .prepare('SELECT id, position, mode_to_next FROM stops WHERE trip_id = ? ORDER BY position ASC')
      .all(tripId) as { id: string; position: number; mode_to_next: TravelMode | null }[];

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const stay = computeStayMinutes(input.arrivalAt, input.departureAt, input.stayMinutes);

    if (stops.length === 0) {
      db.prepare(
        `INSERT INTO stops (id, trip_id, position, name, arrival_at, departure_at, stay_minutes, notes, mode_to_next, version, updated_at)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?, NULL, 1, ?)`
      ).run(
        id,
        tripId,
        input.name.trim(),
        input.arrivalAt ?? null,
        input.departureAt ?? null,
        stay,
        input.notes ?? null,
        now
      );
      return id;
    }

    let afterStop = stops.find((s) => s.id === input.afterStopId);
    if (!afterStop) {
      // Insert before destination by default if no afterStop specified
      afterStop = stops.length >= 2 ? stops[stops.length - 2] : stops[0];
    }

    const inheritedMode: TravelMode | null =
      input.modeToNext ?? afterStop.mode_to_next ?? 'car';

    // If inserting after the last stop, previous last stop gets a default mode
    if (afterStop.position === stops[stops.length - 1].position && !afterStop.mode_to_next) {
      db.prepare('UPDATE stops SET mode_to_next = ? WHERE id = ?').run('car', afterStop.id);
    }

    // Shift subsequent positions safely in reverse order to avoid UNIQUE constraint conflicts
    const toShift = stops
      .filter((s) => s.position > afterStop!.position)
      .sort((a, b) => b.position - a.position);
    for (const s of toShift) {
      db.prepare(
        'UPDATE stops SET position = ?, version = version + 1, updated_at = ? WHERE id = ?'
      ).run(s.position + 1, now, s.id);
    }

    const isNowLast = toShift.length === 0;
    db.prepare(
      `INSERT INTO stops (id, trip_id, position, name, arrival_at, departure_at, stay_minutes, notes, mode_to_next, version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      tripId,
      afterStop.position + 1,
      input.name.trim(),
      input.arrivalAt ?? null,
      input.departureAt ?? null,
      stay,
      input.notes ?? null,
      isNowLast ? null : inheritedMode,
      now
    );

    logActivity(db, tripId, userId, 'stop_added', {
      name: input.name.trim(),
      afterPosition: afterStop.position,
    });

    return id;
  });

  emitTripEvent({ tripId, entity: 'stop', action: 'added', actorId: userId });
  return newId;
}

export function updateStop(
  tripId: string,
  stopId: string,
  userId: string,
  input: {
    version: number;
    name?: string;
    arrivalAt?: string | null;
    departureAt?: string | null;
    stayMinutes?: number | null;
    notes?: string | null;
    modeToNext?: TravelMode | null;
    lat?: number | null;
    lng?: number | null;
  }
): void {
  const db = getDb();
  requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot modify stops on a closed trip.');
    }

    const existing = db
      .prepare('SELECT * FROM stops WHERE id = ? AND trip_id = ?')
      .get(stopId, tripId) as
      | {
          id: string;
          name: string;
          arrival_at: string | null;
          departure_at: string | null;
          stay_minutes: number | null;
          notes: string | null;
          mode_to_next: TravelMode | null;
          lat: number | null;
          lng: number | null;
          version: number;
        }
      | undefined;

    if (!existing) {
      throw new ApiError(404, 'Stop not found.');
    }
    if (existing.version !== input.version) {
      throw new ApiError(
        409,
        'Someone just changed this – review and retry',
        existing
      );
    }

    const nextArrival =
      input.arrivalAt === undefined ? existing.arrival_at : input.arrivalAt;
    const nextDeparture =
      input.departureAt === undefined ? existing.departure_at : input.departureAt;
    const stay = computeStayMinutes(
      nextArrival,
      nextDeparture,
      input.stayMinutes === undefined ? existing.stay_minutes : input.stayMinutes
    );

    const now = new Date().toISOString();
    const res = db
      .prepare(
        `UPDATE stops
         SET name = ?, arrival_at = ?, departure_at = ?, stay_minutes = ?,
             notes = ?, mode_to_next = ?, lat = ?, lng = ?,
             version = version + 1, updated_at = ?
         WHERE id = ? AND version = ?`
      )
      .run(
        input.name?.trim() ?? existing.name,
        nextArrival,
        nextDeparture,
        stay,
        input.notes === undefined ? existing.notes : input.notes,
        input.modeToNext === undefined ? existing.mode_to_next : input.modeToNext,
        input.lat === undefined ? existing.lat : input.lat,
        input.lng === undefined ? existing.lng : input.lng,
        now,
        stopId,
        input.version
      );

    if (res.changes === 0) {
      throw new ApiError(409, 'Someone just changed this – review and retry');
    }

    logActivity(db, tripId, userId, 'stop_updated', {
      name: input.name?.trim() ?? existing.name,
      modeToNext: input.modeToNext,
    });
  });

  emitTripEvent({ tripId, entity: 'stop', action: 'updated', actorId: userId });
}

export function reorderStops(
  tripId: string,
  userId: string,
  orderedIds: string[]
): void {
  const db = getDb();
  requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot reorder stops on a closed trip.');
    }

    const stops = db
      .prepare('SELECT id, mode_to_next FROM stops WHERE trip_id = ? ORDER BY position ASC')
      .all(tripId) as { id: string; mode_to_next: TravelMode | null }[];

    if (stops.length !== orderedIds.length) {
      throw new ApiError(400, 'Reorder list does not match stops in trip.');
    }
    const existingSet = new Set(stops.map((s) => s.id));
    for (const id of orderedIds) {
      if (!existingSet.has(id)) {
        throw new ApiError(400, 'Invalid stop ID in reorder list.');
      }
    }

    const now = new Date().toISOString();
    // Pass 1: negative temp positions
    orderedIds.forEach((id, idx) => {
      db.prepare('UPDATE stops SET position = ? WHERE id = ? AND trip_id = ?').run(
        -1000 - idx,
        id,
        tripId
      );
    });
    // Pass 2: final 1-based positions
    orderedIds.forEach((id, idx) => {
      const isLast = idx === orderedIds.length - 1;
      const prevMode = stops.find((s) => s.id === id)?.mode_to_next ?? 'car';
      db.prepare(
        `UPDATE stops
         SET position = ?, mode_to_next = ?, version = version + 1, updated_at = ?
         WHERE id = ? AND trip_id = ?`
      ).run(idx + 1, isLast ? null : prevMode, now, id, tripId);
    });

    logActivity(db, tripId, userId, 'stops_reordered', {});
  });

  emitTripEvent({ tripId, entity: 'stop', action: 'reordered', actorId: userId });
}

export function deleteStop(tripId: string, stopId: string, userId: string): void {
  const db = getDb();
  requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot delete stops on a closed trip.');
    }

    const stops = db
      .prepare('SELECT id, position, name FROM stops WHERE trip_id = ? ORDER BY position ASC')
      .all(tripId) as { id: string; position: number; name: string }[];

    const targetIdx = stops.findIndex((s) => s.id === stopId);
    if (targetIdx === -1) {
      throw new ApiError(404, 'Stop not found.');
    }
    if (targetIdx === 0 || targetIdx === stops.length - 1) {
      throw new ApiError(
        400,
        'Origin and destination stops cannot be deleted (you can edit them instead).'
      );
    }

    db.prepare('DELETE FROM stops WHERE id = ?').run(stopId);

    const now = new Date().toISOString();
    const remaining = stops.filter((s) => s.id !== stopId);
    remaining.forEach((s, idx) => {
      db.prepare(
        'UPDATE stops SET position = ?, version = version + 1, updated_at = ? WHERE id = ?'
      ).run(idx + 1, now, s.id);
    });

    logActivity(db, tripId, userId, 'stop_deleted', { name: stops[targetIdx].name });
  });

  emitTripEvent({ tripId, entity: 'stop', action: 'deleted', actorId: userId });
}

export function createExpenseWithSplits(
  tripId: string,
  userId: string,
  input: {
    title: string;
    amount: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidBy: string;
    splitType: SplitType;
    isFixedCost: boolean;
    stopId?: string | null;
    notes?: string | null;
    receiptUrl?: string | null;
    originalAmount?: number | null;
    originalCurrency?: string | null;
    fxRate?: number | null;
    splits: { memberId: string; share: number; forceIncluded?: boolean }[];
  }
): string {
  const db = getDb();
  const actorMember = requireMembership(db, tripId, userId);

  const expenseId = runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot add expenses to a closed trip.');
    }

    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new ApiError(400, 'Amount must be a positive integer in minor units.');
    }

    const splitSum = input.splits.reduce((acc, s) => acc + s.share, 0);
    if (splitSum !== input.amount) {
      throw new ApiError(400, 'Split shares must sum exactly to the expense amount.');
    }

    const tripMembers = db
      .prepare('SELECT id, joined_at, left_at FROM trip_members WHERE trip_id = ?')
      .all(tripId) as { id: string; joined_at: string; left_at: string | null }[];
    const memberMap = new Map(tripMembers.map((m) => [m.id, m]));

    if (!memberMap.has(input.paidBy)) {
      throw new ApiError(400, 'Payer must be a member of this trip.');
    }

    const resolvedSplits = input.splits.map((sp) => {
      const m = memberMap.get(sp.memberId);
      if (!m) {
        throw new ApiError(400, 'All split participants must belong to this trip.');
      }
      const elig = checkMemberEligibility(
        { joinedAt: m.joined_at, leftAt: m.left_at },
        input.expenseDate,
        trip.timezone
      );
      const isForce = Boolean(sp.forceIncluded) || (!elig.eligible && !input.isFixedCost);
      if (!elig.eligible && actorMember.role !== 'admin') {
        throw new ApiError(
          403,
          'Only a Trip Admin can force-include a member who was not on the trip on this date.'
        );
      }
      return {
        memberId: sp.memberId,
        share: sp.share,
        forceIncluded: !elig.eligible ? true : isForce,
      };
    });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO expenses (
         id, trip_id, title, amount, category, expense_date, paid_by, split_type,
         is_fixed_cost, stop_id, notes, receipt_url, original_amount, original_currency, fx_rate,
         created_by, created_at, updated_at, version
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      tripId,
      input.title.trim(),
      input.amount,
      input.category,
      input.expenseDate,
      input.paidBy,
      input.splitType,
      input.isFixedCost ? 1 : 0,
      input.stopId ?? null,
      input.notes ?? null,
      input.receiptUrl ?? null,
      input.originalAmount ?? null,
      input.originalCurrency ?? null,
      input.fxRate ?? null,
      userId,
      now,
      now
    );

    const insertSplit = db.prepare(
      `INSERT INTO expense_splits (id, expense_id, member_id, share, force_included)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const sp of resolvedSplits) {
      insertSplit.run(
        crypto.randomUUID(),
        id,
        sp.memberId,
        sp.share,
        sp.forceIncluded ? 1 : 0
      );
    }

    logActivity(db, tripId, userId, 'expense_added', {
      title: input.title.trim(),
      amount: input.amount,
      currency: trip.currency,
    });

    return id;
  });

  emitTripEvent({ tripId, entity: 'expense', action: 'added', actorId: userId });
  return expenseId;
}

export function updateExpenseWithSplits(
  tripId: string,
  expenseId: string,
  userId: string,
  input: {
    version: number;
    title: string;
    amount: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidBy: string;
    splitType: SplitType;
    isFixedCost: boolean;
    stopId?: string | null;
    notes?: string | null;
    originalAmount?: number | null;
    originalCurrency?: string | null;
    fxRate?: number | null;
    splits: { memberId: string; share: number; forceIncluded?: boolean }[];
  }
): void {
  const db = getDb();
  const actorMember = requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot edit expenses on a closed trip.');
    }

    const existing = db
      .prepare('SELECT * FROM expenses WHERE id = ? AND trip_id = ? AND deleted_at IS NULL')
      .get(expenseId, tripId) as
      | { id: string; created_by: string; version: number; title: string }
      | undefined;

    if (!existing) {
      throw new ApiError(404, 'Expense not found.');
    }
    if (actorMember.role !== 'admin' && existing.created_by !== userId) {
      throw new ApiError(403, 'You can only edit your own expenses.');
    }
    if (existing.version !== input.version) {
      throw new ApiError(
        409,
        'Someone just changed this – review and retry',
        existing
      );
    }

    const splitSum = input.splits.reduce((acc, s) => acc + s.share, 0);
    if (splitSum !== input.amount) {
      throw new ApiError(400, 'Split shares must sum exactly to the expense amount.');
    }

    const tripMembers = db
      .prepare('SELECT id, joined_at, left_at FROM trip_members WHERE trip_id = ?')
      .all(tripId) as { id: string; joined_at: string; left_at: string | null }[];
    const memberMap = new Map(tripMembers.map((m) => [m.id, m]));

    if (!memberMap.has(input.paidBy)) {
      throw new ApiError(400, 'Payer must be a member of this trip.');
    }

    const resolvedSplits = input.splits.map((sp) => {
      const m = memberMap.get(sp.memberId);
      if (!m) {
        throw new ApiError(400, 'Invalid member in splits.');
      }
      const elig = checkMemberEligibility(
        { joinedAt: m.joined_at, leftAt: m.left_at },
        input.expenseDate,
        trip.timezone
      );
      if (!elig.eligible && actorMember.role !== 'admin') {
        throw new ApiError(
          403,
          'Only a Trip Admin can force-include a member who was not on the trip on this date.'
        );
      }
      return {
        memberId: sp.memberId,
        share: sp.share,
        forceIncluded: !elig.eligible ? true : Boolean(sp.forceIncluded),
      };
    });

    const now = new Date().toISOString();
    const res = db
      .prepare(
        `UPDATE expenses
         SET title = ?, amount = ?, category = ?, expense_date = ?, paid_by = ?,
             split_type = ?, is_fixed_cost = ?, stop_id = ?, notes = ?,
             original_amount = ?, original_currency = ?, fx_rate = ?,
             updated_at = ?, version = version + 1
         WHERE id = ? AND version = ?`
      )
      .run(
        input.title.trim(),
        input.amount,
        input.category,
        input.expenseDate,
        input.paidBy,
        input.splitType,
        input.isFixedCost ? 1 : 0,
        input.stopId ?? null,
        input.notes ?? null,
        input.originalAmount ?? null,
        input.originalCurrency ?? null,
        input.fxRate ?? null,
        now,
        expenseId,
        input.version
      );

    if (res.changes === 0) {
      throw new ApiError(409, 'Someone just changed this – review and retry');
    }

    db.prepare('DELETE FROM expense_splits WHERE expense_id = ?').run(expenseId);
    const insertSplit = db.prepare(
      `INSERT INTO expense_splits (id, expense_id, member_id, share, force_included)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const sp of resolvedSplits) {
      insertSplit.run(
        crypto.randomUUID(),
        expenseId,
        sp.memberId,
        sp.share,
        sp.forceIncluded ? 1 : 0
      );
    }

    logActivity(db, tripId, userId, 'expense_updated', {
      title: input.title.trim(),
      amount: input.amount,
      currency: trip.currency,
    });
  });

  emitTripEvent({ tripId, entity: 'expense', action: 'updated', actorId: userId });
}

export function softDeleteExpense(
  tripId: string,
  expenseId: string,
  userId: string
): void {
  const db = getDb();
  const actorMember = requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot delete expenses on a closed trip.');
    }

    const existing = db
      .prepare('SELECT id, title, amount, created_by FROM expenses WHERE id = ? AND trip_id = ? AND deleted_at IS NULL')
      .get(expenseId, tripId) as
      | { id: string; title: string; amount: number; created_by: string }
      | undefined;

    if (!existing) {
      throw new ApiError(404, 'Expense not found.');
    }
    if (actorMember.role !== 'admin' && existing.created_by !== userId) {
      throw new ApiError(403, 'You can only delete your own expenses.');
    }

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE expenses SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?'
    ).run(now, now, expenseId);

    logActivity(db, tripId, userId, 'expense_deleted', {
      title: existing.title,
      amount: existing.amount,
      currency: trip.currency,
    });
  });

  emitTripEvent({ tripId, entity: 'expense', action: 'deleted', actorId: userId });
}

export function createTransfer(
  tripId: string,
  userId: string,
  input: {
    fromMember: string;
    toMember: string;
    amount: number;
    transferDate: string;
    note?: string | null;
  }
): string {
  const db = getDb();
  requireMembership(db, tripId, userId);

  const id = runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    if (trip.status === 'closed') {
      throw new ApiError(400, 'Cannot record mid-trip transfers on a closed trip.');
    }
    if (input.fromMember === input.toMember) {
      throw new ApiError(400, 'Sender and receiver must be different members.');
    }
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new ApiError(400, 'Transfer amount must be positive.');
    }

    const members = db
      .prepare(
        `SELECT tm.id, p.display_name FROM trip_members tm
         JOIN profiles p ON p.id = tm.user_id WHERE tm.trip_id = ?`
      )
      .all(tripId) as { id: string; display_name: string }[];
    const map = new Map(members.map((m) => [m.id, m.display_name]));

    if (!map.has(input.fromMember) || !map.has(input.toMember)) {
      throw new ApiError(400, 'Both members must belong to this trip.');
    }

    const trId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO transfers (id, trip_id, from_member, to_member, amount, transfer_date, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      trId,
      tripId,
      input.fromMember,
      input.toMember,
      input.amount,
      input.transferDate,
      input.note ?? null,
      userId,
      now
    );

    logActivity(db, tripId, userId, 'transfer_recorded', {
      fromName: map.get(input.fromMember),
      toName: map.get(input.toMember),
      amount: input.amount,
      currency: trip.currency,
    });

    return trId;
  });

  emitTripEvent({ tripId, entity: 'transfer', action: 'added', actorId: userId });
  return id;
}

export function closeOrReopenTrip(
  tripId: string,
  userId: string,
  mode: 'close' | 'reopen'
): void {
  const db = getDb();
  requireAdmin(db, tripId, userId);

  runInTx(db, () => {
    const trip = getTripRow(db, tripId);
    const now = new Date().toISOString();

    if (mode === 'close') {
      if (trip.status === 'closed') return;
      const bundle = getTripBundle(tripId, userId);
      const balances = computeBalances(
        bundle.members,
        bundle.expenses,
        bundle.transfers
      );
      const payments = computeSettlement(balances);

      db.prepare('DELETE FROM settlement_payments WHERE trip_id = ?').run(tripId);
      const insertStmt = db.prepare(
        `INSERT INTO settlement_payments (id, trip_id, from_member, to_member, amount, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`
      );
      for (const p of payments) {
        insertStmt.run(crypto.randomUUID(), tripId, p.from, p.to, p.amount);
      }

      db.prepare(
        `UPDATE trips SET status = 'closed', closed_at = ?, version = version + 1 WHERE id = ?`
      ).run(now, tripId);

      logActivity(db, tripId, userId, 'trip_closed', {
        paymentCount: payments.length,
      });
    } else {
      db.prepare(
        `UPDATE trips SET status = 'ongoing', closed_at = NULL, version = version + 1 WHERE id = ?`
      ).run(tripId);
      logActivity(db, tripId, userId, 'trip_reopened', {});
    }
  });

  emitTripEvent({ tripId, entity: 'trip', action: mode, actorId: userId });
}

export function toggleSettlementPaymentStatus(
  tripId: string,
  paymentId: string,
  userId: string,
  status: 'pending' | 'paid'
): void {
  const db = getDb();
  requireMembership(db, tripId, userId);

  runInTx(db, () => {
    const now = status === 'paid' ? new Date().toISOString() : null;
    const res = db
      .prepare(
        'UPDATE settlement_payments SET status = ?, paid_at = ? WHERE id = ? AND trip_id = ?'
      )
      .run(status, now, paymentId, tripId);

    if (res.changes === 0) {
      throw new ApiError(404, 'Settlement payment not found.');
    }

    logActivity(db, tripId, userId, 'settlement_marked', { status });
  });

  emitTripEvent({ tripId, entity: 'settlement', action: status, actorId: userId });
}
