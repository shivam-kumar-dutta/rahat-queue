// The zero-hallucination gate: a value survives only if the message itself supports it.
import { containsPhrase, countSupported } from './text.js';
import { maskPII } from './pii.js';

export function ground(extraction, message) {
  const e = { ...extraction };
  const removed = [];
  const drop = (field, value) => removed.push({ field, value: String(value) });

  if (e.location && !containsPhrase(message, e.location)) {
    drop('location', e.location);
    e.location = null;
  }
  if (!e.location) e.location_latin = null;

  if (e.injury_evidence && !containsPhrase(message, e.injury_evidence)) {
    drop('injury', e.injury_evidence);
    e.injury_evidence = null;
  }

  for (const [countKey, evidenceKey] of [['people_count', 'people_evidence'], ['injured_count', 'injury_evidence']]) {
    if (e[countKey] === null) continue;
    const ev = e[evidenceKey];
    if (!ev || !containsPhrase(message, ev) || !countSupported(e[countKey], ev)) {
      drop(countKey, e[countKey]);
      e[countKey] = null;
    }
  }
  if (e.people_count === null) e.people_evidence = null;

  for (const key of ['signals', 'resources']) {
    e[key] = e[key].filter((item) => {
      const ok = containsPhrase(message, item.evidence);
      if (!ok) drop(key, `${item.type}: ${item.evidence}`);
      return ok;
    });
  }

  e.reason = maskPII(e.reason);
  return { extraction: e, removed };
}
