// Trust panel: measures the live system against the labelled test set.
import { h } from './dom.js';
import { t } from './i18n.js';
import { triage, BATCH } from './api.js';
import { evaluate } from '../shared/metrics.js';
import { maskPII } from '../shared/pii.js';

let report = null;
let running = false;

export function renderTrust(root) {
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}% (${a}/${b})` : '—');
  const m = report?.metrics;
  const rows = m && [
    ['mTested', String(m.total)],
    ['mEngine', pct(report.ai, m.total)],
    ['mLanguage', pct(m.language, m.total)],
    ['mLocation', pct(m.location, m.total)],
    ['mPeople', pct(m.people, m.total)],
    ['mPriority', pct(m.priority, m.total)],
    ['mCritical', pct(m.criticalFound, m.criticalTotal)],
    ['mFlag', pct(m.flagFound, m.flagTotal)],
    ['mInvented', pct(m.invented, m.shown)],
    ['mRemoved', String(m.removed)],
  ];
  root.replaceChildren(
    h('h2', {}, t('tabTrust')),
    h('p', {}, t('trustIntro')),
    h('button', { type: 'button', class: 'primary', disabled: running, onClick: () => run(root) },
      running ? t('working') : t('runEval')),
    m ? h('div', { class: 'scroll' },
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('metric')), h('th', { scope: 'col' }, t('result')))),
        h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, t(k)), h('td', {}, v))))),
      h('h3', {}, t('misses')),
      h('ul', {}, m.misses.map((x) => h('li', {}, `${x.id} (${x.field}): ${report.texts.get(x.id)}`)))) : null,
  );
}

async function run(root) {
  running = true;
  renderTrust(root);
  try {
    const testset = await (await fetch('data/testset.json')).json();
    const results = [];
    for (let i = 0; i < testset.length; i += BATCH) {
      const batch = testset.slice(i, i + BATCH).map((c) => ({ id: c.id, text: maskPII(c.text) }));
      results.push(...(await triage(batch)).results);
    }
    report = {
      metrics: evaluate(testset.map((c) => ({ ...c, text: maskPII(c.text) })), results),
      ai: results.filter((r) => r.engine === 'gemini').length,
      texts: new Map(testset.map((c) => [c.id, maskPII(c.text)])),
    };
  } finally {
    running = false;
    renderTrust(root);
  }
}
