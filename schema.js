// One schema, used both to instruct Gemini and to validate what it returns.

export const LANGUAGES = ['en', 'hi', 'bn', 'mixed', 'unknown'];
export const LEVELS = ['critical', 'high', 'medium', 'low'];
export const SIGNALS = [
  'trapped', 'drowning', 'rising_water', 'stranded', 'unconscious', 'severe_bleeding',
  'breathing_difficulty', 'childbirth', 'injured', 'medical_need', 'vulnerable', 'collapse',
  'fire', 'electrocution', 'missing_person', 'no_food_water', 'shelter_needed',
  'power_outage', 'road_blocked', 'distress_call',
];
export const RESOURCES = [
  'boat', 'ambulance', 'medical_team', 'rescue_team', 'fire_brigade',
  'food', 'water', 'medicine', 'shelter', 'power_repair',
];

const text = { type: 'string' };
const textOrNull = { type: ['string', 'null'] };
const intOrNull = { type: ['integer', 'null'] };
const quoted = (kinds) => ({
  type: 'array',
  items: {
    type: 'object',
    properties: { type: { type: 'string', enum: kinds }, evidence: text },
    required: ['type', 'evidence'],
  },
});

const ITEM_PROPERTIES = {
  id: text,
  language: { type: 'string', enum: LANGUAGES },
  is_report: { type: 'boolean' },
  location: textOrNull,
  location_latin: textOrNull,
  people_count: intOrNull,
  people_evidence: textOrNull,
  injured_count: intOrNull,
  injury_evidence: textOrNull,
  signals: quoted(SIGNALS),
  resources: quoted(RESOURCES),
  urgency: { type: 'string', enum: LEVELS },
  confidence: { type: 'number' },
  reason: text,
  suspicious: { type: 'boolean' },
  suspicion_reason: textOrNull,
};

export const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: { type: 'object', properties: ITEM_PROPERTIES, required: Object.keys(ITEM_PROPERTIES) },
    },
  },
  required: ['results'],
};

const str = (v, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1_000_000 ? v : null);
const list = (v, allowed) =>
  (Array.isArray(v) ? v : [])
    .filter((x) => x && allowed.includes(x.type) && str(x.evidence))
    .slice(0, 12)
    .map((x) => ({ type: x.type, evidence: str(x.evidence) }));

/** Returns a clean extraction object, or null if the item is not usable. */
export function validateExtraction(raw) {
  if (!raw || typeof raw !== 'object' || !str(raw.id, 40)) return null;
  if (!LEVELS.includes(raw.urgency) || typeof raw.confidence !== 'number') return null;
  if (typeof raw.is_report !== 'boolean' || !Number.isFinite(raw.confidence)) return null;
  return {
    id: str(raw.id, 40),
    language: LANGUAGES.includes(raw.language) ? raw.language : 'unknown',
    is_report: raw.is_report,
    location: str(raw.location),
    location_latin: str(raw.location_latin),
    people_count: int(raw.people_count),
    people_evidence: str(raw.people_evidence),
    injured_count: int(raw.injured_count),
    injury_evidence: str(raw.injury_evidence),
    signals: list(raw.signals, SIGNALS),
    resources: list(raw.resources, RESOURCES),
    urgency: raw.urgency,
    confidence: Math.min(1, Math.max(0, raw.confidence)),
    reason: str(raw.reason, 300) ?? '',
    suspicious: raw.suspicious === true,
    suspicion_reason: str(raw.suspicion_reason),
  };
}
