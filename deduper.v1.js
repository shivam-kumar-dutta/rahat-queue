// Deduper agent v1. Conservative: a wrong merge can hide a family, a missed merge only costs seconds.
import { tokens } from './text.js';

export const VERSION = 'deduper.v1';
const WINDOW_MS = 90 * 60 * 1000;

const FILLER = new Set('near at in on the ke paas pass mein me pe par er kache e opposite beside side के पास में पर কাছে এর'.split(' '));
const SYNONYMS = { mandir: 'temple', skool: 'school', vidyalaya: 'school', pul: 'bridge', bazaar: 'market', bazar: 'market', vill: 'village', gaon: 'village', gram: 'village' };
// Words that describe a kind of place but do not say WHICH place.
const GENERIC = new Set('school temple bridge market station road house home ghar bari ward block sector village para area colony hospital college mosque masjid club field more my our hamara mera amader amar स्कूल मंदिर घर गांव বাড়ি স্কুল গ্রাম'.split(' '));

// A name followed only by one of these is still a whole area.
const AREA = new Set('town city township district thana area village block para गांव গ্রাম'.split(' '));

export function placeKey(place) {
  const words = tokens(place).filter((w) => !FILLER.has(w)).map((w) => SYNONYMS[w] ?? w);
  const specific = words.filter((w) => !GENERIC.has(w) && !AREA.has(w) && !/^\d+$/.test(w));
  const numbers = words.filter((w) => /^\d+$/.test(w));
  // "my house", "school" or "Ward 5" do not say which place. "Haldia" or "Sutahata block" are
  // whole areas. None of these is enough evidence to merge two reports.
  if (!specific.length) return null;
  if (specific.length === 1 && !numbers.length && words.every((w) => w === specific[0] || AREA.has(w))) return null;
  return [...new Set(words)].sort();
}

function oneEditApart(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 7 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

export function samePlace(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return a.every((w) => (/^\d+$/.test(w) ? b.includes(w) : b.some((x) => oneEditApart(w, x))));
}

const HAZARDS = { fire: 'fire', collapse: 'collapse', rising_water: 'water', drowning: 'water', electrocution: 'electric' };
const hazards = (r) => new Set(r.signals.map((s) => HAZARDS[s.type]).filter(Boolean));

function compatible(a, b) {
  if (a.suspect !== b.suspect) return false;
  if (Math.abs(a.receivedAt - b.receivedAt) > WINDOW_MS) return false;
  const x = hazards(a);
  const y = hazards(b);
  return !x.size || !y.size || [...x].some((h) => y.has(h));
}

/** Groups records that describe one incident. Never groups a record without location evidence. */
export function dedupe(records, { splits = new Set() } = {}) {
  const groups = [];
  for (const r of [...records].sort((a, b) => a.receivedAt - b.receivedAt)) {
    const key = r.location && !splits.has(r.id) ? placeKey(r.location_latin || r.location) : null;
    const group = key && groups.find((g) => g.key && samePlace(g.key, key) && g.members.every((m) => compatible(m, r)));
    if (group) group.members.push(r);
    else groups.push({ key, members: [r] });
  }
  return groups.map((g) => g.members);
}
