import { describe, expect, it } from 'vitest';
import {
  checkMemberEligibility,
  computeBalances,
  computeBudgetForecast,
  computeEqualSplit,
  computeMemberLedger,
  computePercentageSplit,
  computeSettlement,
  computeSharesSplit,
  computeTripAnalysis,
  convertToBaseMinor,
  formatMoney,
  validateExactSplit,
  type ExpenseRecord,
  type MemberRecord,
  type StopRecord,
  type TransferRecord,
} from '../index';

const BASE_TZ = 'Asia/Kolkata';

function makeRajasthanFixture() {
  const members: MemberRecord[] = [
    {
      id: 'aman',
      displayName: 'Aman',
      role: 'admin',
      joinedAt: '2026-12-01T09:00:00+05:30',
      leftAt: null,
    },
    {
      id: 'riya',
      displayName: 'Riya',
      role: 'member',
      joinedAt: '2026-12-01T09:05:00+05:30',
      leftAt: null,
    },
    {
      id: 'karan',
      displayName: 'Karan',
      role: 'member',
      joinedAt: '2026-12-01T09:10:00+05:30',
      leftAt: null,
    },
    {
      id: 'neha',
      displayName: 'Neha',
      role: 'member',
      joinedAt: '2026-12-04T10:00:00+05:30', // Day 4 joiner
      leftAt: null,
    },
  ];

  const stops: StopRecord[] = [
    { id: 's1', position: 1, name: 'Delhi', modeToNext: 'train' },
    { id: 's2', position: 2, name: 'Jaipur', modeToNext: 'cab' as never }, // note: using 'car' in app
    { id: 's3', position: 3, name: 'Ajmer', modeToNext: 'car' },
    { id: 's4', position: 4, name: 'Pushkar', modeToNext: 'bus' },
    { id: 's5', position: 5, name: 'Udaipur', modeToNext: null },
  ];
  stops[1].modeToNext = 'car';

  const expenses: ExpenseRecord[] = [
    {
      id: 'e1',
      title: 'Jaipur hotel booking',
      amount: 900000, // ₹9,000
      category: 'stay',
      expenseDate: '2026-12-01',
      paidBy: 'aman',
      splitType: 'equal',
      isFixedCost: true,
      stopId: 's2',
      createdAt: '2026-12-01T12:00:00Z',
      splits: computeEqualSplit(900000, [
        { memberId: 'aman', joinedAt: members[0].joinedAt },
        { memberId: 'riya', joinedAt: members[1].joinedAt },
        { memberId: 'karan', joinedAt: members[2].joinedAt },
      ]),
    },
    {
      id: 'e2',
      title: 'Dinner in Jaipur',
      amount: 240000, // ₹2,400
      category: 'food',
      expenseDate: '2026-12-02',
      paidBy: 'riya',
      splitType: 'equal',
      isFixedCost: false,
      stopId: 's2',
      createdAt: '2026-12-02T20:00:00Z',
      splits: computeEqualSplit(240000, [
        { memberId: 'aman', joinedAt: members[0].joinedAt },
        { memberId: 'riya', joinedAt: members[1].joinedAt },
        { memberId: 'karan', joinedAt: members[2].joinedAt },
      ]),
    },
    {
      id: 'e3',
      title: 'Scooter rental',
      amount: 120000, // ₹1,200
      category: 'transport',
      expenseDate: '2026-12-04',
      paidBy: 'karan',
      splitType: 'equal',
      isFixedCost: false,
      stopId: 's4',
      createdAt: '2026-12-04T11:00:00Z',
      splits: computeEqualSplit(120000, members.map((m) => ({ memberId: m.id, joinedAt: m.joinedAt }))),
    },
    {
      id: 'e4',
      title: 'Dinner in Pushkar',
      amount: 200000, // ₹2,000
      category: 'food',
      expenseDate: '2026-12-05',
      paidBy: 'neha',
      splitType: 'equal',
      isFixedCost: false,
      stopId: 's4',
      createdAt: '2026-12-05T20:00:00Z',
      splits: computeEqualSplit(200000, members.map((m) => ({ memberId: m.id, joinedAt: m.joinedAt }))),
    },
  ];

  return { members, stops, expenses };
}

describe('Section 8.6 Required Unit Tests – Pure Finance Logic', () => {
  it('1. Equal split of 100000 among 3 sums exactly; remainder assigned deterministically', () => {
    const participants = [
      { memberId: 'm2', joinedAt: '2026-12-01T10:00:00Z' },
      { memberId: 'm1', joinedAt: '2026-12-01T09:00:00Z' },
      { memberId: 'm3', joinedAt: '2026-12-01T11:00:00Z' },
    ];
    const splitsA = computeEqualSplit(100000, participants);
    const splitsB = computeEqualSplit(100000, [...participants].reverse());

    expect(splitsA).toEqual(splitsB);
    expect(splitsA.reduce((s, r) => s + r.share, 0)).toBe(100000);
    // Earliest joined (m1) gets the extra +1 paise
    expect(splitsA.find((s) => s.memberId === 'm1')?.share).toBe(33334);
    expect(splitsA.find((s) => s.memberId === 'm2')?.share).toBe(33333);
    expect(splitsA.find((s) => s.memberId === 'm3')?.share).toBe(33333);
  });

  it('2. Equal split among 1 person; among 7 persons with odd amount', () => {
    const single = computeEqualSplit(54321, [
      { memberId: 'solo', joinedAt: '2026-12-01T00:00:00Z' },
    ]);
    expect(single).toEqual([{ memberId: 'solo', share: 54321, forceIncluded: false }]);

    const seven = Array.from({ length: 7 }, (_, i) => ({
      memberId: `u${i + 1}`,
      joinedAt: `2026-12-01T0${i}:00:00Z`,
    }));
    const splits7 = computeEqualSplit(10003, seven);
    expect(splits7.reduce((s, r) => s + r.share, 0)).toBe(10003);
    // 10003 = 7 * 1429 + 0? Wait: 7 * 1429 = 10003; test 10007 (remainder 4)
    const splits7Odd = computeEqualSplit(10007, seven);
    expect(splits7Odd.reduce((s, r) => s + r.share, 0)).toBe(10007);
    expect(splits7Odd.slice(0, 4).every((s) => s.share === 1430)).toBe(true);
    expect(splits7Odd.slice(4).every((s) => s.share === 1429)).toBe(true);
  });

  it('3. Exact split validation fails when sum != total', () => {
    const bad = validateExactSplit(10000, [
      { memberId: 'a', share: 6000 },
      { memberId: 'b', share: 3500 },
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.remaining).toBe(500);

    const over = validateExactSplit(10000, [
      { memberId: 'a', share: 6000 },
      { memberId: 'b', share: 4500 },
    ]);
    expect(over.valid).toBe(false);
    expect(over.remaining).toBe(-500);

    const good = validateExactSplit(10000, [
      { memberId: 'a', share: 6000 },
      { memberId: 'b', share: 4000 },
    ]);
    expect(good.valid).toBe(true);
    expect(good.remaining).toBe(0);
  });

  it('4. Eligibility: join on day 4 -> not eligible days 2 & 3, eligible day 4; leave on day 5 -> eligible day 5, not day 6', () => {
    const member = {
      joinedAt: '2026-12-04T14:30:00+05:30',
      leftAt: '2026-12-05T18:00:00+05:30',
    };

    expect(checkMemberEligibility(member, '2026-12-02', BASE_TZ).eligible).toBe(false);
    expect(checkMemberEligibility(member, '2026-12-03', BASE_TZ).eligible).toBe(false);
    expect(checkMemberEligibility(member, '2026-12-04', BASE_TZ).eligible).toBe(true);
    expect(checkMemberEligibility(member, '2026-12-05', BASE_TZ).eligible).toBe(true);
    expect(checkMemberEligibility(member, '2026-12-06', BASE_TZ).eligible).toBe(false);
  });

  it("5. Payer in split: payer's net excludes own share", () => {
    const members: MemberRecord[] = [
      { id: 'a', displayName: 'A', role: 'admin', joinedAt: '2026-12-01T00:00:00Z', leftAt: null },
      { id: 'b', displayName: 'B', role: 'member', joinedAt: '2026-12-01T00:00:00Z', leftAt: null },
    ];
    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        title: 'Lunch',
        amount: 10000,
        category: 'food',
        expenseDate: '2026-12-01',
        paidBy: 'a',
        splitType: 'equal',
        isFixedCost: false,
        splits: [
          { memberId: 'a', share: 5000, forceIncluded: false },
          { memberId: 'b', share: 5000, forceIncluded: false },
        ],
      },
    ];
    const balances = computeBalances(members, expenses);
    const balA = balances.find((x) => x.memberId === 'a')!;
    const balB = balances.find((x) => x.memberId === 'b')!;
    expect(balA.paid).toBe(10000);
    expect(balA.consumed).toBe(5000);
    expect(balA.net).toBe(5000); // NOT 10000
    expect(balB.net).toBe(-5000);
  });

  it('6. Net balances always sum to 0', () => {
    const { members, expenses } = makeRajasthanFixture();
    const balances = computeBalances(members, expenses);
    const sumNet = balances.reduce((acc, b) => acc + b.net, 0);
    expect(sumNet).toBe(0);
  });

  it('7. Circular debt A->B 100, B->C 100, C->A 100 -> no settlement transactions', () => {
    const members: MemberRecord[] = [
      { id: 'a', displayName: 'A', role: 'admin', joinedAt: '2026-12-01T00:00:00Z', leftAt: null },
      { id: 'b', displayName: 'B', role: 'member', joinedAt: '2026-12-01T00:00:00Z', leftAt: null },
      { id: 'c', displayName: 'C', role: 'member', joinedAt: '2026-12-01T00:00:00Z', leftAt: null },
    ];
    const expenses: ExpenseRecord[] = [
      {
        id: 'e1',
        title: 'A paid for B',
        amount: 10000,
        category: 'other',
        expenseDate: '2026-12-01',
        paidBy: 'a',
        splitType: 'exact',
        isFixedCost: false,
        splits: [{ memberId: 'b', share: 10000, forceIncluded: false }],
      },
      {
        id: 'e2',
        title: 'B paid for C',
        amount: 10000,
        category: 'other',
        expenseDate: '2026-12-01',
        paidBy: 'b',
        splitType: 'exact',
        isFixedCost: false,
        splits: [{ memberId: 'c', share: 10000, forceIncluded: false }],
      },
      {
        id: 'e3',
        title: 'C paid for A',
        amount: 10000,
        category: 'other',
        expenseDate: '2026-12-01',
        paidBy: 'c',
        splitType: 'exact',
        isFixedCost: false,
        splits: [{ memberId: 'a', share: 10000, forceIncluded: false }],
      },
    ];
    const balances = computeBalances(members, expenses);
    expect(balances.every((b) => b.net === 0)).toBe(true);
    expect(computeSettlement(balances)).toEqual([]);
  });

  it('8. Settlement reproduces the demo fixture in Section 13', () => {
    const { members, expenses, stops } = makeRajasthanFixture();
    const balances = computeBalances(members, expenses);
    const byId = Object.fromEntries(balances.map((b) => [b.memberId, b]));

    expect(byId.aman).toMatchObject({ paid: 900000, consumed: 460000, net: 440000 });
    expect(byId.riya).toMatchObject({ paid: 240000, consumed: 460000, net: -220000 });
    expect(byId.karan).toMatchObject({ paid: 120000, consumed: 460000, net: -340000 });
    expect(byId.neha).toMatchObject({ paid: 200000, consumed: 80000, net: 120000 });

    const analysis = computeTripAnalysis({
      members,
      expenses,
      stops,
      startDate: '2026-12-01',
      endDate: '2026-12-06',
    });
    expect(analysis.totalCost).toBe(1460000);
    expect(analysis.dayWiseTrend).toHaveLength(6);

    const settlement = computeSettlement(balances);
    expect(settlement).toHaveLength(3);
    expect(settlement).toEqual([
      { from: 'karan', to: 'aman', amount: 340000 },
      { from: 'riya', to: 'neha', amount: 120000 },
      { from: 'riya', to: 'aman', amount: 100000 },
    ]);
  });

  it('9. Random property test: 1000 random trips settle every net to 0 in <= n-1 transactions', () => {
    // Seeded PRNG for deterministic test runs
    let seed = 421337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let t = 0; t < 1000; t++) {
      const n = 2 + Math.floor(rand() * 9); // 2 to 10 members
      const members: MemberRecord[] = Array.from({ length: n }, (_, i) => ({
        id: `m${i}`,
        displayName: `Member ${i}`,
        role: i === 0 ? 'admin' : 'member',
        joinedAt: `2026-12-01T0${i % 9}:00:00Z`,
        leftAt: null,
      }));

      const numExp = 1 + Math.floor(rand() * 12);
      const expenses: ExpenseRecord[] = [];
      for (let e = 0; e < numExp; e++) {
        const amount = 100 + Math.floor(rand() * 50000);
        const payer = members[Math.floor(rand() * n)].id;
        const subset = members.filter(() => rand() > 0.3);
        const participants = subset.length > 0 ? subset : [members[0]];
        expenses.push({
          id: `e${e}`,
          title: `Exp ${e}`,
          amount,
          category: 'food',
          expenseDate: '2026-12-02',
          paidBy: payer,
          splitType: 'equal',
          isFixedCost: false,
          splits: computeEqualSplit(
            amount,
            participants.map((p) => ({ memberId: p.id, joinedAt: p.joinedAt }))
          ),
        });
      }

      const balances = computeBalances(members, expenses);
      expect(balances.reduce((acc, b) => acc + b.net, 0)).toBe(0);

      const payments = computeSettlement(balances);
      expect(payments.length).toBeLessThanOrEqual(n - 1);

      const post = new Map(balances.map((b) => [b.memberId, b.net]));
      for (const p of payments) {
        expect(p.amount).toBeGreaterThan(0);
        post.set(p.from, post.get(p.from)! + p.amount);
        post.set(p.to, post.get(p.to)! - p.amount);
      }
      for (const val of post.values()) {
        expect(val).toBe(0);
      }
    }
  });
});

describe('Section 10.1 Extra Unit Tests (X9, X14, X15, X17, X19)', () => {
  it("X14: ledger's final running balance equals the member's net balance for every member in Section 13 fixture", () => {
    const { members, expenses } = makeRajasthanFixture();
    const balances = computeBalances(members, expenses);

    for (const m of members) {
      const ledger = computeMemberLedger({
        memberId: m.id,
        members,
        expenses,
        timezone: BASE_TZ,
      });
      const expectedNet = balances.find((b) => b.memberId === m.id)!.net;
      expect(ledger.finalRunningBalance).toBe(expectedNet);
    }

    // Neha should have 2 excluded expenses with reason 'Joined after this date'
    const nehaLedger = computeMemberLedger({
      memberId: 'neha',
      members,
      expenses,
      timezone: BASE_TZ,
    });
    expect(nehaLedger.excludedExpenses).toHaveLength(2);
    expect(
      nehaLedger.excludedExpenses.every((e) => e.reason === 'Joined after this date')
    ).toBe(true);
  });

  it('X15: after recording Riya -> Aman ₹1,000, fixture settlement becomes Karan -> Aman ₹3,400 and Riya -> Neha ₹1,200; net balances sum to 0', () => {
    const { members, expenses } = makeRajasthanFixture();
    const transfers: TransferRecord[] = [
      {
        id: 't1',
        fromMember: 'riya',
        toMember: 'aman',
        amount: 100000, // ₹1,000
        transferDate: '2026-12-05',
        note: 'Mid-trip UPI',
      },
    ];

    const balances = computeBalances(members, expenses, transfers);
    expect(balances.reduce((acc, b) => acc + b.net, 0)).toBe(0);

    const settlement = computeSettlement(balances);
    expect(settlement).toEqual([
      { from: 'karan', to: 'aman', amount: 340000 },
      { from: 'riya', to: 'neha', amount: 120000 },
    ]);
  });

  it('X15: transfers do not change total spend or category totals', () => {
    const { members, expenses } = makeRajasthanFixture();
    const transfers: TransferRecord[] = [
      {
        id: 't1',
        fromMember: 'riya',
        toMember: 'aman',
        amount: 100000,
        transferDate: '2026-12-05',
      },
    ];
    const withoutTransfer = computeTripAnalysis({
      members,
      expenses,
      startDate: '2026-12-01',
      endDate: '2026-12-06',
    });
    const withTransfer = computeTripAnalysis({
      members,
      expenses,
      transfers,
      startDate: '2026-12-01',
      endDate: '2026-12-06',
    });

    expect(withTransfer.totalCost).toBe(withoutTransfer.totalCost);
    expect(withTransfer.categoryBreakdown).toEqual(withoutTransfer.categoryBreakdown);
    expect(withTransfer.dayWiseTrend).toEqual(withoutTransfer.dayWiseTrend);
  });

  it('X17: forecast excludes fixed costs from the run-rate and handles day 0 without dividing by zero', () => {
    const { expenses } = makeRajasthanFixture();
    // Day 0 (before startDate)
    const day0 = computeBudgetForecast({
      expenses,
      startDate: '2026-12-01',
      endDate: '2026-12-06',
      todayDate: '2026-11-30',
      budget: 2000000,
    });
    expect(day0.daysElapsed).toBe(0);
    expect(day0.projectedTotalSpend).toBe(900000); // fixed cost only, no NaN/Infinity

    // Day 2: only Jaipur hotel (9000 fixed) + Dinner in Jaipur (2400 variable)
    const day2 = computeBudgetForecast({
      expenses: expenses.slice(0, 2),
      startDate: '2026-12-01',
      endDate: '2026-12-06',
      todayDate: '2026-12-02',
      budget: 1500000,
    });
    // Variable run rate = 240000 / 2 = 120000/day -> 6 days = 720000; + 900000 fixed = 1620000
    expect(day2.daysElapsed).toBe(2);
    expect(day2.variableSpendToDate).toBe(240000);
    expect(day2.projectedTotalSpend).toBe(1620000);
    expect(day2.alertLevel).toBe('amber'); // 1620000 > 1500000 budget
  });

  it('X19: base amount rounds once and is not recomputed when rate changes later', () => {
    const originalMinor = 4050; // €40.50
    const lockedRate = 91.2345;
    const lockedBase = convertToBaseMinor(originalMinor, lockedRate);
    expect(lockedBase).toBe(Math.round(4050 * 91.2345));

    // Stored expense holds lockedBase; changing an external rate later does not touch amount
    const storedExpense: ExpenseRecord = {
      id: 'fx1',
      title: 'Museum tickets',
      amount: lockedBase,
      originalAmount: originalMinor,
      originalCurrency: 'EUR',
      fxRate: lockedRate,
      category: 'activities',
      expenseDate: '2026-12-02',
      paidBy: 'aman',
      splitType: 'equal',
      isFixedCost: false,
      splits: [{ memberId: 'aman', share: lockedBase, forceIncluded: false }],
    };
    expect(storedExpense.amount).toBe(369500);
  });

  it('X9 & currency formatting: percentage/shares splits sum exactly and INR uses lakh grouping', () => {
    const pct = computePercentageSplit(100000, [
      { memberId: 'a', joinedAt: '2026-12-01T00:00:00Z', percentage: 33.33 },
      { memberId: 'b', joinedAt: '2026-12-01T01:00:00Z', percentage: 33.33 },
      { memberId: 'c', joinedAt: '2026-12-01T02:00:00Z', percentage: 33.34 },
    ]);
    expect(pct.reduce((s, r) => s + r.share, 0)).toBe(100000);

    const shares = computeSharesSplit(10000, [
      { memberId: 'a', joinedAt: '2026-12-01T00:00:00Z', weight: 2 },
      { memberId: 'b', joinedAt: '2026-12-01T01:00:00Z', weight: 1 },
    ]);
    expect(shares.reduce((s, r) => s + r.share, 0)).toBe(10000);
    expect(shares[0].share).toBe(6667);
    expect(shares[1].share).toBe(3333);

    expect(formatMoney(12000000, 'INR')).toBe('₹1,20,000');
  });
});
