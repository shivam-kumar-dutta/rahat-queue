// Accuracy and invented-value rate against hand-labelled messages.
import { buildRecord, assemble } from './pipeline.js';
import { normalize } from './text.js';

const sameText = (a, b) => {
  const x = normalize(a);
  const y = normalize(b);
  return x === y || (x && y && (x.includes(y) || y.includes(x)));
};

export function evaluate(testset, results) {
  const byId = new Map(results.map((r) => [r.id, r]));
  const m = {
    total: 0, language: 0, location: 0, people: 0, priority: 0,
    criticalTotal: 0, criticalFound: 0, flagTotal: 0, flagFound: 0,
    shown: 0, invented: 0, removed: 0, misses: [],
  };
  for (const c of testset) {
    const result = byId.get(c.id);
    if (!result) continue;
    const message = { id: c.id, text: c.text, receivedAt: 0 };
    const [incident] = assemble([buildRecord(message, result)]).queue;
    const e = result.extraction;
    const checks = {
      language: e.language === c.expect.language,
      location: c.expect.location === null ? e.location === null : Boolean(e.location) && sameText(e.location, c.expect.location),
      people: e.people_count === c.expect.people,
      priority: incident.level === c.expect.priority,
    };
    m.total++;
    for (const [k, ok] of Object.entries(checks)) {
      if (ok) m[k]++;
      else m.misses.push({ id: c.id, field: k });
    }
    if (c.expect.priority === 'critical') {
      m.criticalTotal++;
      if (incident.level === 'critical') m.criticalFound++;
    }
    if (c.expect.flag) {
      m.flagTotal++;
      if (incident.needsVerification) m.flagFound++;
    }
    for (const [value, expected] of [[e.location, c.expect.location], [e.people_count, c.expect.people]]) {
      if (value === null) continue;
      m.shown++;
      const wrongNumber = typeof value === 'number' && value !== expected;
      if (expected === null || wrongNumber) m.invented++;
    }
    m.removed += result.removed?.length ?? 0;
  }
  return m;
}
