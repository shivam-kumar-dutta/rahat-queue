// Fallback used when Gemini is unavailable. Deliberately cautious: when unsure it returns null,
// and everything it produces is marked for human verification.
import { numbersIn } from './text.js';
import { looksLikeInjection, looksLikePrank } from './safety.js';

const SIGNAL_PATTERNS = {
  trapped: /(trapped|stuck|phas+e?\s?h[ua]?[ei]?n?|phans+e?|fanse|fasa|atke?|atak|फंस\S*|फँस\S*|आटक\S*|aatke|atke ach[ei]\S*|আটকে\S*)/iu,
  drowning: /(drowning|doob\s?rah\S*|dub\s?rah\S*|dube? jac+h\S*|डूब रह\S*|ডুবে যাচ\S*)/iu,
  rising_water: /(water (is )?(rising|entered)|flood\S*|pani (badh|bhar|ghus|aa)\S*( (rah[ae]|gaya|geche) ?(h[ae]i?)?)?|paani (badh|bhar|ghus)\S*|jol (barch|dhuk|uth)\S*|पानी (बढ़|भर|घुस)\S*|बाढ़|জল (বাড়|ঢুক)\S*|বন্যা)/iu,
  stranded: /(stranded|(on|upar|chhat pe|chhat par|chade) (the )?(roof|terrace)|chhat (pe|par)|chade (upore|opore|boshe)\S*|छत (पर|पे)|ছাদে\S*)/iu,
  unconscious: /(unconscious|behosh|hosh nahi|gyan nei|ogyan|बेहोश|অজ্ঞান)/iu,
  severe_bleeding: /((heavy|severe)? ?bleeding|khoon (beh|nikal)\S*|rokto (porch|ber)\S*|खून बह\S*|রক্ত পড়\S*)/iu,
  breathing_difficulty: /(can'?t breathe|breathing (problem|difficulty)|saans (nahi|lene)\S*|shash koshto|सांस\S*|শ্বাস\S*)/iu,
  childbirth: /(labou?r pain|delivery|prasav|प्रसव|প্রসব)/iu,
  injured: /(injured|injury|hurt|fracture|ghayal|chot( lag\S*)?|ahoto|घायल|चोट|আহত)/iu,
  medical_need: /(insulin|dialysis|oxygen|medicine|dawai|dawa|osudh|ओषधि|दवा\S*|ওষুধ)/iu,
  vulnerable: /(child|children|baby|infant|pregnant|elderly|old (man|woman)|bach+[ae]\S*|bachcha\S*|budh[ai]\S*|boyosko|बच्च\S*|बूढ़\S*|गर्भवती|বাচ্চা\S*|শিশু|বৃদ্ধ\S*)/iu,
  collapse: /(collapsed?|(wall|building|house|roof) (fell|has fallen)|gir (gaya|gayi|gye)|bhenge (poreche|geche)|गिर ग\S*|ভেঙে প\S*)/iu,
  fire: /(\bfire\b|\baag\b|agun|आग|আগুন)/iu,
  electrocution: /(electric shock|electrocut\S*|current (lag|laga)\S*|live wire|करंट|বিদ্যুৎস্পৃষ্ট)/iu,
  missing_person: /(missing|lapata|nikhoj|लापता|নিখোঁজ)/iu,
  no_food_water: /(no (food|drinking water)|khana nahi|pani nahi (hai )?peene|khabar nei|jol nei|खाना नहीं|খাবার নেই)/iu,
  shelter_needed: /(shelter|ashray|आश्रय|আশ্রয়)/iu,
  power_outage: /(no (electricity|power)|power cut|bijli (nahi|gul|gayi)|current nei|बिजली (नहीं|गुल)|বিদ্যুৎ নেই)/iu,
  road_blocked: /(road (is )?(blocked|closed)|rasta (band|bondho)|tree (fell|has fallen)|ped gir\S*|gach (poreche|pore)|रास्ता बंद|রাস্তা বন্ধ)/iu,
};

SIGNAL_PATTERNS.distress_call = /(bacha+o|banchan|banchao|\bsos\b|\bhelp\b|\bmadad\b|बचाओ|मदद|বাঁচান|বাঁচাও)/iu;

const RESOURCE_PATTERNS = {
  boat: /(boat|nauka|nouka|नाव|নৌকা)/iu,
  ambulance: /(ambulance|एम्बुलेंस|অ্যাম্বুলেন্স)/iu,
  medical_team: /(doctor|medical (team|help)|डॉक्टर|ডাক্তার)/iu,
  rescue_team: /(rescue|bachao|bachan|बचाओ|বাঁচান)/iu,
  fire_brigade: /(fire brigade|damkal|दमकल|দমকল)/iu,
  food: /(food|khana|khabar|खाना|খাবার)/iu,
  water: /(drinking water|peene ka pani|khabar jol|पीने का पानी|খাবার জল)/iu,
  medicine: /(medicine|insulin|dawai|dawa|osudh|दवा|ওষুধ)/iu,
  shelter: /(shelter|आश्रय|আশ্রয়)/iu,
  power_repair: /(power repair|line ?man|bijli (thik|theek))/iu,
};

const NEGATION = /^\s*(nahi|nahin|nei|नहीं|নেই)(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])(no|not|koi|kono)\s+(one\s+(is\s+)?)?$/iu;

function find(patterns, message) {
  const out = [];
  for (const [type, re] of Object.entries(patterns)) {
    const m = re.exec(message);
    if (!m) continue;
    if (['injured', 'missing_person'].includes(type)) {
      const before = message.slice(Math.max(0, m.index - 14), m.index);
      const after = message.slice(m.index + m[0].length, m.index + m[0].length + 8);
      if (NEGATION.test(before) || NEGATION.test(after)) continue;
    }
    out.push({ type, evidence: wholeWords(message, m.index, m.index + m[0].length) });
  }
  return out;
}

function wholeWords(s, start, end) {
  const isWord = (c) => /[\p{L}\p{M}\p{N}]/u.test(c ?? '');
  while (start > 0 && isWord(s[start - 1])) start--;
  while (end < s.length && isWord(s[end])) end++;
  return s.slice(start, end).replace(/[\s.,!?;:।]+$/u, '').trim();
}

const PEOPLE =
  /([\p{L}\p{M}\p{N}]+)\s*(people|persons?|members|log|lok|jon|jan|aadmi|adults|children|लोग|आदमी|লোক|জন)(?![\p{L}\p{M}])/iu;

// A location is taken only from clear patterns. Otherwise it stays null.
const NAME = String.raw`(?!(?:The|Our|My|An?|Near|At|In|On|One|Amader|Amar|Mera|Hamara)\b)[A-Z][\p{L}\p{M}]+`;
const LANDMARK = '(?:primary|high|ferry|sea|beach|school|college|hospital|bridge|market|bazar|mandir|temple|station|road|more|ghat|jetty|office|block)';
const LOCATION = [
  new RegExp(String.raw`\b((?:${NAME}\s+)?(?:[Ww]ard|[Bb]lock|[Ss]ector)\s*(?:[Nn]o\.?\s*)?\d+)`, 'u'),
  new RegExp(String.raw`\b(${NAME}(?:\s+${NAME}){0,2}(?:\s+${LANDMARK})+)\b`, 'u'),
  new RegExp(String.raw`\b(?:at|near|in)\s+(${NAME}(?:\s+${NAME}){0,2})`, 'u'),
  new RegExp(String.raw`\b(${NAME})\s+(?:mein|me|ke paas|ke pass|er kache)\b`, 'u'),
];

export function extractWithRules({ id, text }) {
  const signals = find(SIGNAL_PATTERNS, text);
  const resources = find(RESOURCE_PATTERNS, text);
  const people = PEOPLE.exec(text);
  const count = people ? numbersIn(people[1])[0] : undefined;
  let location = null;
  for (const re of LOCATION) {
    const m = re.exec(text);
    if (m) { location = m[1]; break; }
  }
  const has = (re) => re.test(text);
  const hindi = has(/[ऀ-ॿ]|\b(hai|hain|nahi|mein|paani|pani|madad|ghar|log)\b/iu);
  const bengali = has(/[ঀ-৿]|\b(ache|achi|amra|amader|jol|bari|nei|hobe|korun|geche)\b/iu);
  const english = has(/\b(the|is|are|help|please|water|house|people|need)\b/i);
  const injured = signals.find((s) => s.type === 'injured');
  const suspicious = looksLikePrank(text) || looksLikeInjection(text);

  return {
    id,
    language: [hindi, bengali, english].filter(Boolean).length > 1 ? 'mixed'
      : hindi ? 'hi' : bengali ? 'bn' : english ? 'en' : 'unknown',
    is_report: signals.length > 0 || resources.length > 0,
    location,
    location_latin: location && /^[\x20-\x7e]+$/.test(location) ? location : null,
    people_count: count ?? null,
    people_evidence: count !== undefined ? people[0] : null,
    injured_count: null,
    injury_evidence: injured?.evidence ?? null,
    signals,
    resources,
    urgency: 'low', // the rules never claim urgency themselves; the prioritizer decides from signals
    confidence: signals.length ? 0.45 : 0.2,
    reason: 'Keyword match only (AI unavailable).',
    suspicious,
    suspicion_reason: suspicious ? 'Matches a prank or injection pattern' : null,
  };
}
