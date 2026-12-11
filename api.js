// Calls the server; if it cannot be reached, runs the offline rules right here in the browser.
import { extractWithRules } from '../shared/rules-extractor.js';
import { ground } from '../shared/grounding.js';

export const BATCH = 10;

function offline(messages) {
  return messages.map((message) => {
    const { extraction, removed } = ground(extractWithRules(message), message.text);
    return { id: message.id, extraction, removed, engine: 'rules', issues: [] };
  });
}

export async function triage(messages, { audit = true } = {}) {
  const payload = messages.map(({ id, text }) => ({ id, text }));
  try {
    const response = await fetch('/api/triage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: payload, audit }),
      signal: AbortSignal.timeout(55000),
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
    const data = await response.json();
    if (data.results?.length !== messages.length) throw new Error('incomplete');
    return { results: data.results, warnings: data.warnings ?? [] };
  } catch (error) {
    return { results: offline(payload), warnings: [error.message || 'network'] };
  }
}
