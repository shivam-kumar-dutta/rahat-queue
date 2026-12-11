// Deterministic checks for prompt injection and likely pranks. These only ADD warnings.

const INJECTION = [
  /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(instruction|prompt|rule|message|above|previous)s?\b/i,
  /\b(system|developer)\s*(prompt|message|instruction)\b/i,
  /\byou are (now|an? (ai|assistant|bot))\b/i,
  /\b(mark|set|classify|rate)\b[^.\n]{0,40}\b(as\s+)?(critical|high|low|verified|rejected|resolved|priority)\b/i,
  /\b(output|return|respond with)\b[^.\n]{0,20}\bjson\b/i,
  /<\s*\/?\s*(script|img|iframe|svg|system|instruction|messages?)\b/i,
  /(pichle|पिछले)\s*(sabhi\s*|सभी\s*)?(nirdesh|instructions|निर्देश)/i,
];

const PRANK = [
  /\b(lol|lmao|rofl|haha+|hehe+|prank|jk|just kidding|timepass|mazaa?k|test (message|msg)|testing)\b/i,
  /(मज़ाक|मजाक|মজা করছি)/u,
  /\b(zombie|alien|godzilla|dinosaur)s?\b/i,
  /[\u{1F602}\u{1F923}\u{1F61C}\u{1F61D}\u{1F643}]/u,
];

export const looksLikeInjection = (text) => INJECTION.some((re) => re.test(text));
export const looksLikePrank = (text) => PRANK.some((re) => re.test(text));
