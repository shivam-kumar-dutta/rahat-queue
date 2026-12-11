// Masks personal data BEFORE text leaves the browser, and again on the server.

const D = '[0-9०-९০-৯]';

const RULES = [
  ['[EMAIL]', /[\p{L}0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/giu],
  ['[AADHAAR]', new RegExp(`(?<!${D})${D}{4}[ -]?${D}{4}[ -]?${D}{4}(?!${D})`, 'g')],
  ['[PHONE]', new RegExp(`(?<!${D})(?:\\+?91[ -]?|0)?[6-9६-९৬-৯](?:[ -]?${D}){9}(?!${D})`, 'g')],
  ['[PAN]', /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g],
];

// "my name is X", "mera naam X", "amar naam X" — only the name itself is replaced.
const NAME_INTRO =
  /((?:\bmy name is|\bmera na+m|\bamar na+m|\bami holam|मेरा नाम|আমার নাম)\s*(?:is\s+|:\s*)?)([\p{L}\p{M}]+)/giu;

export function maskPII(text) {
  let out = String(text ?? '');
  for (const [label, re] of RULES) out = out.replace(re, label);
  return out.replace(NAME_INTRO, '$1[NAME]');
}
