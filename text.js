// Text helpers shared by browser and server. Handles Latin, Devanagari and Bengali.

export function asciiDigits(s) {
  return String(s ?? '').replace(/[०-९০-৯]/g, (d) => {
    const c = d.charCodeAt(0);
    return String(c >= 0x09e6 ? c - 0x09e6 : c - 0x0966);
  });
}

/** Lowercase words only. "5log" becomes "5 log". Punctuation and emoji are dropped. */
export function tokens(s) {
  return (
    asciiDigits(s)
      .normalize('NFC')
      .toLowerCase()
      .replace(/(\d)(?=\p{L})/gu, '$1 ')
      .replace(/(\p{L}\p{M}*)(?=\d)/gu, '$1 ')
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

export const normalize = (s) => tokens(s).join(' ');

/** True only if the phrase appears word-for-word in the message. */
export function containsPhrase(message, phrase) {
  const p = normalize(phrase);
  if (!p) return false;
  return ` ${normalize(message)} `.includes(` ${p} `);
}

const WORDS = {
  1: 'one ek एक এক akjon ekjon',
  2: 'two do dono दो दोनों dui du duto দুই দু',
  3: 'three teen tin तीन তিন',
  4: 'four char chaar chaar चार চার',
  5: 'five paanch panch pach पांच पाँच পাঁচ',
  6: 'six chhe che chah chhoy छह छः ছয়',
  7: 'seven saat sat सात সাত',
  8: 'eight aath aat आठ আট',
  9: 'nine nau noy नौ নয়',
  10: 'ten das dus dosh दस দশ',
  11: 'eleven gyarah ग्यारह',
  12: 'twelve barah baro बारह বারো',
  15: 'fifteen pandrah ponero पंद्रह পনেরো',
  20: 'twenty bees bis kuri बीस বিশ কুড়ি',
  30: 'thirty tees tirish तीस',
  40: 'forty chalis chollish चालीस',
  50: 'fifty pachas ponchash पचास পঞ্চাশ',
  100: 'hundred sau eksho सौ একশো',
};

const NUMBER_WORDS = new Map();
for (const [n, list] of Object.entries(WORDS)) {
  for (const w of list.split(' ')) NUMBER_WORDS.set(w.normalize('NFC'), Number(n));
}

/** All numbers written in a phrase, as digits or words ("paanch", "tinjon"). */
export function numbersIn(phrase) {
  const out = [];
  for (const t of tokens(phrase)) {
    if (/^\d+$/.test(t)) out.push(Number(t));
    else {
      const stem = t.replace(/(jon|jan|জন|ta|টা|to|টে)$/u, '');
      const n = NUMBER_WORDS.get(t) ?? NUMBER_WORDS.get(stem);
      if (n !== undefined) out.push(n);
    }
  }
  return out;
}

/** A count is supported if the phrase states it, or states parts that add up to it. */
export function countSupported(count, phrase) {
  const nums = numbersIn(phrase);
  if (nums.includes(count)) return true;
  return nums.length > 1 && nums.reduce((a, b) => a + b, 0) === count;
}
