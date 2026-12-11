// npm run eval            -> uses GEMINI_API_KEY if set, otherwise offline rules
import { readFileSync, existsSync } from 'node:fs';
import { extractAll } from '../lib/extractor.js';
import { evaluate } from '../public/shared/metrics.js';
import { maskPII } from '../public/shared/pii.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const testset = JSON.parse(readFileSync('public/data/testset.json', 'utf8')).map((c) => ({ ...c, text: maskPII(c.text) }));
const results = [];
for (let i = 0; i < testset.length; i += 10) {
  results.push(...(await extractAll(testset.slice(i, i + 10))).results);
}
const { misses, ...summary } = evaluate(testset, results);
console.log({ answeredByAI: results.filter((r) => r.engine === 'gemini').length, ...summary });
console.log(misses.map((m) => `${m.id}:${m.field}`).join(' '));
