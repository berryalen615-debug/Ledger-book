import { describe, it, expect } from 'vitest';
import { emptyData, addEntry, updateEntry, removeEntry, totals, byMember, settlement, transfers, computeShares, filterEntries, mergeBackup, LEDGERS } from './ledger.js';
const f = o => ({ date: '2026-12-01', direction: 'OUT', category: 'Food', amount: 10, member: 'Me', ...o });

describe('ledger separation', () => {
  it('keeps serials and totals independent per ledger', () => {
    const d = emptyData();
    addEntry(d, 'personal', f()); addEntry(d, 'personal', f({ direction: 'IN', amount: 50 }));
    const e = addEntry(d, 'me_evrahim', f({ amount: 7 }));
    expect(e.serialNo).toBe(1);
    expect(d.ledgers.personal.seq).toBe(3);
    expect(totals(d.ledgers.personal.entries)).toEqual({ in: 50, out: 10, net: 40 });
    expect(totals(d.ledgers.me_evrahim.entries)).toEqual({ in: 0, out: 7, net: -7 });
  });
  it('never reuses a serial after delete', () => {
    const d = emptyData(); const a = addEntry(d, 'personal', f()); removeEntry(d, 'personal', a.id);
    expect(addEntry(d, 'personal', f()).serialNo).toBe(2);
  });
  it('rejects members outside the ledger and bad amounts', () => {
    const d = emptyData();
    expect(() => addEntry(d, 'personal', f({ member: 'Shakil' }))).toThrow();
    expect(() => addEntry(d, 'personal', f({ amount: 0 }))).toThrow();
  });
  it('blocks duplicate serial override', () => {
    const d = emptyData(); addEntry(d, 'personal', f()); const b = addEntry(d, 'personal', f());
    expect(() => updateEntry(d, 'personal', b.id, f(), 1)).toThrow();
    expect(updateEntry(d, 'personal', b.id, f(), 9).serialNo).toBe(9);
    expect(d.ledgers.personal.seq).toBe(10);
  });
});

describe('splits and settlement', () => {
  it('equal split keeps every cent', () => {
    const s = computeShares('equal_split', 100, LEDGERS.me_evrahim_shakil.members, 'Me');
    expect(Object.values(s).reduce((a, b) => a + Math.round(b * 100), 0)).toBe(10000);
    expect(s).toEqual({ Me: 33.34, Evrahim: 33.33, Shakil: 33.33 });
  });
  it('custom split must equal the amount', () => {
    const m = LEDGERS.me_evrahim.members;
    expect(() => computeShares('custom_split', 100, m, 'Me', { Me: 30, Evrahim: 60 })).toThrow();
    expect(computeShares('custom_split', 100, m, 'Me', { Me: 30, Evrahim: 70 })).toEqual({ Me: 30, Evrahim: 70 });
  });
  it('Me pays 100 split equally: Evrahim owes Me 50', () => {
    const d = emptyData(); addEntry(d, 'me_evrahim', f({ amount: 100, splitMode: 'equal_split' }));
    const E = d.ledgers.me_evrahim.entries, m = LEDGERS.me_evrahim.members, s = settlement(E, m);
    expect(s).toEqual({ Me: 50, Evrahim: -50 });
    expect(transfers(s)).toEqual([{ from: 'Evrahim', to: 'Me', amount: 50 }]);
    expect(byMember(E, m).Me.out).toBe(100);
  });
  it('settlement always sums to zero', () => {
    const d = emptyData(), m = LEDGERS.me_evrahim_shakil.members;
    addEntry(d, 'me_evrahim_shakil', f({ amount: 100, splitMode: 'equal_split' }));
    addEntry(d, 'me_evrahim_shakil', f({ amount: 90, member: 'Shakil', direction: 'IN', splitMode: 'equal_split' }));
    const s = settlement(d.ledgers.me_evrahim_shakil.entries, m);
    expect(Math.round(Object.values(s).reduce((a, b) => a + b, 0) * 100)).toBe(0);
  });
});

describe('filters and backup', () => {
  it('filters by direction, member and text', () => {
    const d = emptyData(); addEntry(d, 'me_evrahim', f({ notes: 'electric bill' })); addEntry(d, 'me_evrahim', f({ member: 'Evrahim', direction: 'IN' }));
    const E = d.ledgers.me_evrahim.entries;
    expect(filterEntries(E, { dir: 'IN' })).toHaveLength(1);
    expect(filterEntries(E, { member: 'Me' })).toHaveLength(1);
    expect(filterEntries(E, { q: 'ELECTRIC' })).toHaveLength(1);
  });
  it('import skips duplicates and does not double count', () => {
    const a = emptyData(); addEntry(a, 'personal', f({ amount: 12 }));
    const b = structuredClone(a);
    expect(mergeBackup(b, a)).toEqual({ added: 0, skipped: 1 });
    const c = emptyData(); addEntry(c, 'personal', f({ amount: 99 }));
    expect(mergeBackup(c, a)).toEqual({ added: 1, skipped: 0 });
    expect(new Set(c.ledgers.personal.entries.map(e => e.serialNo)).size).toBe(2);
  });
  it('rejects non-backup files', () => { expect(() => mergeBackup(emptyData(), { hello: 1 })).toThrow(); });
});
