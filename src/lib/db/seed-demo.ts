import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { computeEqualSplit } from '@/lib/finance';
import { generateJoinCode, logActivity, runInTx } from './repository';
import { getDb } from './sqlite';

/**
 * X1 + Section 13: Creates a fresh read/write sandbox copy of "Rajasthan Trip"
 * for one-click "Try the demo trip", matching the exact Section 13 fixture:
 *   - Day 1–6 (2026-12-01 to 2026-12-06)
 *   - Members: Aman (Admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (joined Day 4)
 *   - Route: Delhi ->(train)-> Jaipur ->(car/cab)-> Ajmer ->(car/cab)-> Pushkar ->(bus)-> Udaipur
 *   - Expenses:
 *       1. Jaipur hotel booking ₹9,000 (Day 1, Aman, Fixed, Aman/Riya/Karan)
 *       2. Dinner in Jaipur ₹2,400 (Day 2, Riya, Equal, Aman/Riya/Karan)
 *       3. Scooter rental ₹1,200 (Day 4, Karan, Equal, All 4)
 *       4. Dinner in Pushkar ₹2,000 (Day 5, Neha, Equal, All 4)
 *   - Expected totals: ₹14,600 total, Karan->Aman ₹3,400, Riya->Neha ₹1,200, Riya->Aman ₹1,000
 */
export function createDemoTripSandbox(existingUserId?: string | null): {
  tripId: string;
  adminUserId: string;
  personas: { memberId: string; userId: string; displayName: string; role: 'admin' | 'member' }[];
} {
  const db = getDb();
  const now = new Date().toISOString();

  return runInTx(db, () => {
    const tripId = crypto.randomUUID();
    const joinCode = generateJoinCode(db);

    const amanUserId = existingUserId ?? crypto.randomUUID();
    const riyaUserId = crypto.randomUUID();
    const karanUserId = crypto.randomUUID();
    const nehaUserId = crypto.randomUUID();

    const ensureProfile = (id: string, name: string, upiId: string) => {
      const found = db.prepare('SELECT id FROM profiles WHERE id = ?').get(id);
      if (!found) {
        db.prepare(
          `INSERT INTO profiles (id, display_name, email, upi_id, auth_provider, created_at)
           VALUES (?, ?, NULL, ?, 'demo', ?)`
        ).run(id, name, upiId, now);
      } else {
        db.prepare('UPDATE profiles SET upi_id = COALESCE(upi_id, ?) WHERE id = ?').run(
          upiId,
          id
        );
      }
    };

    ensureProfile(amanUserId, existingUserId ? getProfileName(db, amanUserId) || 'Aman (You)' : 'Aman', 'aman@okaxis');
    ensureProfile(riyaUserId, 'Riya', 'riya@okicici');
    ensureProfile(karanUserId, 'Karan', 'karan@okhdfcbank');
    ensureProfile(nehaUserId, 'Neha', 'neha@ybl');

    db.prepare(
      `INSERT INTO trips (
         id, name, origin, destination, start_date, end_date, currency, timezone,
         join_code, status, budget, is_demo, created_by, created_at, version
       ) VALUES (?, 'Rajasthan Trip', 'Delhi', 'Udaipur', '2026-12-01', '2026-12-06', 'INR', 'Asia/Kolkata', ?, 'ongoing', 2000000, 1, ?, ?, 1)`
    ).run(tripId, joinCode, amanUserId, now);

    const amanMem = crypto.randomUUID();
    const riyaMem = crypto.randomUUID();
    const karanMem = crypto.randomUUID();
    const nehaMem = crypto.randomUUID();

    const insertMem = db.prepare(
      `INSERT INTO trip_members (id, trip_id, user_id, role, joined_at, left_at)
       VALUES (?, ?, ?, ?, ?, NULL)`
    );
    insertMem.run(amanMem, tripId, amanUserId, 'admin', '2026-12-01T09:00:00+05:30');
    insertMem.run(riyaMem, tripId, riyaUserId, 'member', '2026-12-01T09:05:00+05:30');
    insertMem.run(karanMem, tripId, karanUserId, 'member', '2026-12-01T09:10:00+05:30');
    insertMem.run(nehaMem, tripId, nehaUserId, 'member', '2026-12-04T10:00:00+05:30');

    // Route stops with coordinates pre-populated (works immediately offline & online)
    const s1 = crypto.randomUUID();
    const s2 = crypto.randomUUID();
    const s3 = crypto.randomUUID();
    const s4 = crypto.randomUUID();
    const s5 = crypto.randomUUID();

    const insertStop = db.prepare(
      `INSERT INTO stops (id, trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, mode_to_next, version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    insertStop.run(
      s1, tripId, 1, 'Delhi', 28.6139, 77.209,
      '2026-12-01T06:00:00+05:30', '2026-12-01T07:30:00+05:30', 90,
      'Catch Shatabdi Express from New Delhi station.', 'train', now
    );
    insertStop.run(
      s2, tripId, 2, 'Jaipur', 26.9124, 75.7873,
      '2026-12-01T12:00:00+05:30', '2026-12-03T10:00:00+05:30', 2760,
      'Amer Fort, Hawa Mahal & Bapu Bazaar dinner.', 'car', now
    );
    insertStop.run(
      s3, tripId, 3, 'Ajmer', 26.4499, 74.6399,
      '2026-12-03T12:30:00+05:30', '2026-12-03T16:30:00+05:30', 240,
      'Added on Day 3 between Jaipur and Pushkar!', 'car', now
    );
    insertStop.run(
      s4, tripId, 4, 'Pushkar', 26.4897, 74.5511,
      '2026-12-03T17:15:00+05:30', '2026-12-05T14:00:00+05:30', 2685,
      'Neha joins here on Day 4. Scooter ride & lakeside cafes.', 'bus', now
    );
    insertStop.run(
      s5, tripId, 5, 'Udaipur', 24.5854, 73.7125,
      '2026-12-05T20:00:00+05:30', '2026-12-06T18:00:00+05:30', 1320,
      'Lake Pichola sunset & City Palace before heading home.', null, now
    );

    const insertExp = db.prepare(
      `INSERT INTO expenses (
         id, trip_id, title, amount, category, expense_date, paid_by, split_type,
         is_fixed_cost, stop_id, notes, created_by, created_at, updated_at, version
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'equal', ?, ?, ?, ?, ?, ?, 1)`
    );
    const insertSplit = db.prepare(
      `INSERT INTO expense_splits (id, expense_id, member_id, share, force_included)
       VALUES (?, ?, ?, ?, 0)`
    );

    const day1Three = [
      { memberId: amanMem, joinedAt: '2026-12-01T09:00:00+05:30' },
      { memberId: riyaMem, joinedAt: '2026-12-01T09:05:00+05:30' },
      { memberId: karanMem, joinedAt: '2026-12-01T09:10:00+05:30' },
    ];
    const allFour = [
      ...day1Three,
      { memberId: nehaMem, joinedAt: '2026-12-04T10:00:00+05:30' },
    ];

    const addDemoExp = (
      title: string,
      amount: number,
      category: string,
      date: string,
      paidBy: string,
      createdBy: string,
      isFixed: boolean,
      stopId: string,
      notes: string,
      participants: { memberId: string; joinedAt: string }[]
    ) => {
      const eid = crypto.randomUUID();
      insertExp.run(
        eid, tripId, title, amount, category, date, paidBy,
        isFixed ? 1 : 0, stopId, notes, createdBy, `${date}T12:00:00Z`, now
      );
      const splits = computeEqualSplit(amount, participants);
      for (const sp of splits) {
        insertSplit.run(crypto.randomUUID(), eid, sp.memberId, sp.share);
      }
    };

    addDemoExp(
      'Jaipur hotel booking',
      900000,
      'stay',
      '2026-12-01',
      amanMem,
      amanUserId,
      true,
      s2,
      'Pre-booked heritage haveli for Day 1–3 (fixed cost for Aman, Riya, Karan)',
      day1Three
    );
    addDemoExp(
      'Dinner in Jaipur',
      240000,
      'food',
      '2026-12-02',
      riyaMem,
      riyaUserId,
      false,
      s2,
      'Dal Baati Churma thali near Johari Bazaar',
      day1Three
    );
    addDemoExp(
      'Scooter rental',
      120000,
      'transport',
      '2026-12-04',
      karanMem,
      karanUserId,
      false,
      s4,
      'Two scooters for Pushkar sightseeing (Neha joined Day 4)',
      allFour
    );
    addDemoExp(
      'Dinner in Pushkar',
      200000,
      'food',
      '2026-12-05',
      nehaMem,
      nehaUserId,
      false,
      s4,
      'Rooftop dinner overlooking Pushkar Lake',
      allFour
    );

    // Optional category budgets for X17
    db.prepare(
      'INSERT INTO category_budgets (trip_id, category, amount) VALUES (?, ?, ?)'
    ).run(tripId, 'stay', 1000000);
    db.prepare(
      'INSERT INTO category_budgets (trip_id, category, amount) VALUES (?, ?, ?)'
    ).run(tripId, 'food', 600000);

    logActivity(db, tripId, amanUserId, 'trip_created', {
      name: 'Rajasthan Trip',
      demo: true,
    });
    logActivity(db, tripId, nehaUserId, 'member_joined', {
      displayName: 'Neha',
      joinedAt: '2026-12-04T10:00:00+05:30',
    });
    logActivity(db, tripId, amanUserId, 'stop_added', {
      name: 'Ajmer',
      afterPosition: 2,
    });

    return {
      tripId,
      adminUserId: amanUserId,
      personas: [
        { memberId: amanMem, userId: amanUserId, displayName: getProfileName(db, amanUserId) || 'Aman', role: 'admin' },
        { memberId: riyaMem, userId: riyaUserId, displayName: 'Riya', role: 'member' },
        { memberId: karanMem, userId: karanUserId, displayName: 'Karan', role: 'member' },
        { memberId: nehaMem, userId: nehaUserId, displayName: 'Neha', role: 'member' },
      ],
    };
  });
}

function getProfileName(db: DatabaseSync, userId: string): string | null {
  const row = db
    .prepare('SELECT display_name FROM profiles WHERE id = ?')
    .get(userId) as { display_name: string } | undefined;
  return row?.display_name ?? null;
}
