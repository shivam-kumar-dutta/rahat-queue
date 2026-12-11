// Prioritizer agent v1. Plain code on purpose: same input, same answer, every step explainable.
import { LEVELS } from './schema.js';

export const VERSION = 'prioritizer.v1';
const RANK = { critical: 3, high: 2, medium: 1, low: 0 };

const ALWAYS_CRITICAL = ['drowning', 'unconscious', 'severe_bleeding', 'breathing_difficulty', 'childbirth', 'electrocution'];
const HIGH = ['trapped', 'injured', 'medical_need', 'fire', 'collapse', 'missing_person', 'rising_water', 'distress_call'];
const MEDIUM = ['stranded', 'no_food_water', 'shelter_needed', 'vulnerable'];

export function prioritize({ signals, people_count, urgency, injection }) {
  const has = (t) => signals.some((s) => s.type === t);
  const factors = [];
  const add = (code, level) => {
    const s = signals.find((x) => x.type === code);
    factors.push({ code, level, evidence: s?.evidence ?? null });
  };

  for (const t of ALWAYS_CRITICAL) if (has(t)) add(t, 'critical');
  const dangerous = ['rising_water', 'collapse', 'fire'].filter(has);
  if (has('trapped') && dangerous.length) {
    add('trapped', 'critical');
    add(dangerous[0], 'critical');
  }
  if (has('collapse') && has('injured')) add('injured', 'critical');
  if (has('rising_water') && has('vulnerable') && has('stranded')) add('vulnerable', 'critical');

  const used = new Set(factors.map((f) => f.code));
  for (const t of HIGH) if (has(t) && !used.has(t)) add(t, 'high');
  for (const t of MEDIUM) if (has(t) && !used.has(t)) add(t, 'medium');
  for (const s of signals) {
    if (!factors.some((f) => f.code === s.type)) add(s.type, 'low');
  }

  let level = factors.reduce((best, f) => (RANK[f.level] > RANK[best] ? f.level : best), 'low');
  if (people_count >= 10 && RANK[level] < RANK.high && factors.length) {
    level = 'high';
    factors.push({ code: 'many_people', level: 'high', evidence: String(people_count) });
  }

  // Fail safe: the AI may raise the level, never lower it. Injection text gets no say.
  let unsupported = false;
  if (!injection && LEVELS.includes(urgency) && RANK[urgency] > RANK[level]) {
    unsupported = RANK[urgency] - RANK[level] >= 2;
    level = urgency;
    factors.push({ code: 'ai_urgency', level: urgency, evidence: null });
  }

  const score = RANK[level] * 100 + factors.length * 5 + Math.min(people_count ?? 0, 50) / 5;
  return { level, score, factors, unsupported };
}

export const compareIncidents = (a, b) =>
  RANK[b.level] - RANK[a.level] || b.score - a.score || a.receivedAt - b.receivedAt;
