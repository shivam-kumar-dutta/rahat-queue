// Turns extractions + operator decisions into the ranked queue. Pure functions, no network.
import { looksLikeInjection, looksLikePrank } from './safety.js';
import { tokens } from './text.js';
import { prioritize, compareIncidents } from './prioritizer.v1.js';
import { dedupe } from './deduper.v1.js';
import { plan } from './planner.v1.js';
import { audit } from './auditor.v1.js';

export const MIN_CONFIDENCE = 0.7;

/** One message + one grounded extraction = one record. */
export function buildRecord(message, result) {
  const e = result.extraction;
  const injection = looksLikeInjection(message.text);
  const prank = looksLikePrank(message.text);
  const issues = new Set(result.issues ?? []);
  if (e.confidence < MIN_CONFIDENCE) issues.add('low_confidence');
  if (!e.location) issues.add('location_missing');
  if (result.removed?.length) issues.add('unsupported_values_removed');
  if (e.suspicious) issues.add('suspicious');
  if (prank) issues.add('possible_prank');
  if (injection) issues.add('prompt_injection');
  if (result.engine !== 'gemini') issues.add('fallback_rules');
  if (!e.is_report) issues.add('not_a_report');
  if ((e.people_count ?? 0) > 200) issues.add('implausible_count');
  if (tokens(message.text).length < 4) issues.add('too_short');

  return {
    ...e,
    id: message.id,
    text: message.text,
    receivedAt: message.receivedAt,
    engine: result.engine,
    removed: result.removed ?? [],
    injection,
    suspect: injection || prank || e.suspicious,
    issues: [...issues],
  };
}

const union = (members, key) => {
  const seen = new Map();
  for (const m of members) for (const item of m[key]) if (!seen.has(item.type)) seen.set(item.type, item);
  return [...seen.values()];
};
const first = (members, key) => members.find((m) => m[key] !== null && m[key] !== undefined)?.[key] ?? null;
const maxOf = (members, key) => {
  const nums = members.map((m) => m[key]).filter((n) => n !== null);
  return nums.length ? Math.max(...nums) : null;
};

/** A decision is { status: 'confirmed'|'rejected', edit?: {location, people_count, urgency}, pin? } */
function applyEdit(record, decision) {
  const edit = decision?.edit;
  if (!edit) return record;
  return {
    ...record,
    location: edit.location,
    location_latin: edit.location,
    people_count: edit.people_count,
    operatorUrgency: edit.urgency,
    operatorEdited: true,
  };
}

function toIncident(members, decisions) {
  const counts = new Set(members.map((m) => m.people_count).filter((n) => n !== null));
  const incident = {
    id: members[0].id,
    members,
    receivedAt: members[0].receivedAt,
    language: first(members, 'language'),
    location: first(members, 'location'),
    location_latin: first(members, 'location_latin'),
    people_count: maxOf(members, 'people_count'),
    injured_count: maxOf(members, 'injured_count'),
    injury_evidence: first(members, 'injury_evidence'),
    signals: union(members, 'signals'),
    resources: union(members, 'resources'),
    confidence: Math.min(...members.map((m) => m.confidence)),
    reason: members.map((m) => m.reason).find(Boolean) ?? '',
    engine: members.every((m) => m.engine === 'gemini') ? 'gemini' : 'rules',
    operatorEdited: members.some((m) => m.operatorEdited),
    pin: members.map((m) => decisions[m.id]?.pin).find(Boolean) ?? null,
    removed: members.flatMap((m) => m.removed),
    mergedCounts: counts.size > 1 ? [...counts] : null,
  };
  const modelUrgency = members.map((m) => m.urgency);
  const urgency = ['critical', 'high', 'medium', 'low'].find((l) => modelUrgency.includes(l));
  const result = prioritize({ ...incident, urgency, injection: members.some((m) => m.injection) });
  Object.assign(incident, { level: result.level, score: result.score, factors: result.factors });

  const override = members.map((m) => m.operatorUrgency).find(Boolean);
  if (override) {
    incident.level = override;
    incident.factors = [{ code: 'operator', level: override, evidence: null }, ...incident.factors];
  }

  const confirmed = members.every((m) => decisions[m.id]?.status === 'confirmed');
  const issues = new Set(members.filter((m) => decisions[m.id]?.status !== 'confirmed').flatMap((m) => m.issues));
  if (!confirmed && result.unsupported) issues.add('urgency_not_supported');
  if (!confirmed && counts.size > 1) issues.add('count_conflict');
  incident.confirmed = confirmed;
  incident.issues = [...issues];
  incident.needsVerification = !confirmed && issues.size > 0;
  return incident;
}

export function assemble(records, { decisions = {}, splits = new Set() } = {}) {
  const isRejected = (r) => decisions[r.id]?.status === 'rejected';
  const active = records.filter((r) => !isRejected(r)).map((r) => applyEdit(r, decisions[r.id]));
  const queue = plan(
    dedupe(active, { splits }).map((m) => toIncident(m, decisions)).sort(compareIncidents),
  ).map((incident) => {
    const problems = audit(incident);
    return problems.length
      ? { ...incident, needsVerification: true, issues: [...incident.issues, ...problems] }
      : incident;
  });
  return { queue, rejected: records.filter(isRejected) };
}
