// LedgerBook accounting core: pure functions, no DOM. Amounts are handled in cents to avoid float errors.
export const LEDGERS = {
  personal: { name: 'Personal', members: ['Me'] },
  me_evrahim: { name: 'Me & Evrahim', members: ['Me', 'Evrahim'] },
  me_evrahim_shakil: { name: 'Me, Evrahim & Shakil', members: ['Me', 'Evrahim', 'Shakil'] },
};
export const CATS = ['Grocery', 'Shopping', 'Food', 'Phone Bill', 'Family Support', 'Entertainment', 'Rent'];
export const RENT_TAGS = ['Bed Space', 'Water', 'Gas', 'Electricity', 'Other'];
const cents = n => Math.round(Number(n) * 100);
export const r2 = n => cents(n) / 100;
export const fmtSerial = n => '#' + String(n).padStart(4, '0');
export const emptyData = () => ({ v: 1, cur: '', customCats: [],
  ledgers: Object.fromEntries(Object.keys(LEDGERS).map(k => [k, { seq: 1, entries: [] }])) });

export function computeShares(mode, amount, members, member, custom) {
  const c = cents(amount);
  if (mode === 'equal_split') {
    const b = Math.floor(c / members.length), s = {};
    members.forEach(m => s[m] = b / 100);
    s[members[0]] = (b + c - b * members.length) / 100; // remainder cents go to the first member
    return s;
  }
  if (mode === 'custom_split') {
    const s = {}; let t = 0;
    members.forEach(m => { const v = cents(custom?.[m] || 0); if (v < 0) throw new Error('Shares cannot be negative'); s[m] = v / 100; t += v; });
    if (t !== c) throw new Error('Custom split must add up to the amount');
    return s;
  }
  return { [member]: c / 100 };
}

export function validateFields(key, f) {
  const L = LEDGERS[key]; if (!L) throw new Error('Unknown ledger');
  const amount = r2(f.amount);
  if (!(amount > 0)) throw new Error('Amount must be greater than 0');
  if (!['IN', 'OUT'].includes(f.direction)) throw new Error('Choose IN or OUT');
  if (!L.members.includes(f.member)) throw new Error('Member is not part of this ledger');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) throw new Error('Enter a valid date');
  if (!f.category || f.category === '__c') throw new Error('Choose a category');
  const splitMode = L.members.length > 1 ? (f.splitMode || 'single_member') : 'single_member';
  return { date: f.date, direction: f.direction, category: f.category,
    subTag: f.category === 'Rent' ? (f.subTag || '') : '', amount, member: f.member, splitMode,
    shares: computeShares(splitMode, amount, L.members, f.member, f.custom), notes: (f.notes || '').trim() };
}

export function addEntry(data, key, f) {
  const l = data.ledgers[key];
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), serialNo: l.seq, ...validateFields(key, f) };
  l.entries.push(e); l.seq++; return e; // serials are never reused, even after delete
}
export function updateEntry(data, key, id, f, newSerial) {
  const l = data.ledgers[key], e = l.entries.find(x => x.id === id), u = validateFields(key, f);
  if (newSerial != null && newSerial !== e.serialNo) {
    if (!Number.isInteger(newSerial) || newSerial < 1) throw new Error('Invalid serial number');
    if (l.entries.some(x => x.id !== id && x.serialNo === newSerial)) throw new Error('That serial is already used in this ledger');
    e.serialNo = newSerial; l.seq = Math.max(l.seq, newSerial + 1);
  }
  return Object.assign(e, u);
}
export const removeEntry = (data, key, id) => { const l = data.ledgers[key]; l.entries = l.entries.filter(x => x.id !== id); };

export function filterEntries(E, f = {}) {
  const q = (f.q || '').toLowerCase();
  return E.filter(e => (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) && (!f.dir || e.direction === f.dir) &&
    (!f.cat || e.category === f.cat) && (!f.member || e.member === f.member) &&
    (!q || [e.category, e.subTag, e.notes, e.member, e.serialNo].join(' ').toLowerCase().includes(q)));
}
export function totals(E) {
  let i = 0, o = 0; E.forEach(e => e.direction === 'IN' ? i += cents(e.amount) : o += cents(e.amount));
  return { in: i / 100, out: o / 100, net: (i - o) / 100 };
}
export const byMember = (E, members) => Object.fromEntries(members.map(m => [m, totals(E.filter(e => e.member === m))]));

// Positive = the group owes this member; negative = this member owes the group.
// OUT: paid - share. IN: share - received. Sums to zero across members.
export function settlement(E, members) {
  const s = Object.fromEntries(members.map(m => [m, 0]));
  E.forEach(e => members.forEach(m => {
    const held = e.member === m ? cents(e.amount) : 0, share = cents(e.shares?.[m] || 0);
    s[m] += e.direction === 'OUT' ? held - share : share - held;
  }));
  members.forEach(m => s[m] /= 100); return s;
}
export function transfers(s) {
  const d = [], c = [];
  Object.entries(s).forEach(([m, v]) => { const x = Math.round(v * 100); if (x < 0) d.push([m, -x]); else if (x > 0) c.push([m, x]); });
  const out = []; let i = 0, j = 0;
  while (i < d.length && j < c.length) {
    const a = Math.min(d[i][1], c[j][1]); out.push({ from: d[i][0], to: c[j][0], amount: a / 100 });
    d[i][1] -= a; c[j][1] -= a; if (!d[i][1]) i++; if (!c[j][1]) j++;
  }
  return out;
}

// Merge a backup into `data` (call on a clone). Skips duplicates; re-numbers a serial only if it collides with different content.
export function mergeBackup(data, inc) {
  if (!inc || typeof inc !== 'object' || !inc.ledgers) throw new Error('This is not a LedgerBook backup');
  let added = 0, skipped = 0;
  for (const k of Object.keys(LEDGERS)) {
    const src = inc.ledgers[k]; if (!src) continue;
    if (!Array.isArray(src.entries)) throw new Error('Damaged ledger in backup: ' + k);
    const l = data.ledgers[k];
    for (const e of src.entries) {
      const f = validateFields(k, { ...e, custom: e.shares });
      if (l.entries.some(x => x.id === e.id || (x.serialNo === e.serialNo && x.date === f.date && x.amount === f.amount && x.direction === f.direction))) { skipped++; continue; }
      const free = Number.isInteger(e.serialNo) && e.serialNo > 0 && !l.entries.some(x => x.serialNo === e.serialNo);
      const sn = free ? e.serialNo : l.seq;
      l.entries.push({ id: String(e.id || Date.now() + Math.random()), serialNo: sn, ...f });
      l.seq = Math.max(l.seq, sn + 1); added++;
    }
  }
  data.customCats = [...new Set([...(data.customCats || []), ...(Array.isArray(inc.customCats) ? inc.customCats : [])])];
  return { added, skipped };
}
