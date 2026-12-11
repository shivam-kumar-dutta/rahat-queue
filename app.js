import { h } from './dom.js';
import { t, setLanguage, getLanguage } from './i18n.js';
import { triage, BATCH } from './api.js';
import { renderMap } from './map.js';
import { renderTrust } from './trust.js';
import { buildRecord, assemble } from '../shared/pipeline.js';
import { maskPII } from '../shared/pii.js';
import { LEVELS } from '../shared/schema.js';

const $ = (id) => document.getElementById(id);
const STORE = 'rahat-queue-v1';

const state = {
  records: [], decisions: {}, splits: [], view: 'queue',
  originals: new Map(), revealed: new Set(), // unmasked text stays in memory only
  editing: null, placing: null, places: [],
  announced: new Set(), replay: null, generation: 0,
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (Array.isArray(saved?.records)) Object.assign(state, { records: saved.records, decisions: saved.decisions ?? {}, splits: saved.splits ?? [] });
  } catch { /* storage unavailable or corrupt: start empty */ }
}
function save() {
  try {
    const { records, decisions, splits } = state;
    localStorage.setItem(STORE, JSON.stringify({ records, decisions, splits }));
  } catch { /* private window or full storage */ }
}

const current = () => assemble(state.records, { decisions: state.decisions, splits: new Set(state.splits) });
const setStatus = (key) => { $('status').textContent = key ? t(key) : ''; };

async function addMessages(texts, { receivedAt = Date.now(), audit = true } = {}) {
  const generation = state.generation;
  const messages = texts.map((raw) => {
    const id = `m${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const masked = maskPII(raw.trim());
    if (masked !== raw.trim()) state.originals.set(id, raw.trim());
    return { id, text: masked.slice(0, 1000), receivedAt, truncated: masked.length > 1000 };
  });
  let usedRules = false;
  const problems = new Set();
  setStatus('working');
  for (let i = 0; i < messages.length; i += BATCH) {
    const batch = messages.slice(i, i + BATCH);
    const { results, warnings } = await triage(batch, { audit });
    warnings.forEach((w) => problems.add(w));
    if (generation !== state.generation) return; // board was cleared while waiting
    const byId = new Map(results.map((r) => [r.id, r]));
    for (const message of batch) {
      const result = byId.get(message.id);
      if (message.truncated) result.issues = [...(result.issues ?? []), 'truncated'];
      if (result.engine !== 'gemini') usedRules = true;
      state.records.push(buildRecord(message, result));
    }
    save();
    render();
  }
  setStatus(usedRules ? 'offline' : 'done');
  // The error code (never the key) tells you what to fix, e.g. http_404 = wrong model name.
  if (usedRules && problems.size) $('status').textContent += ` [${[...problems].join(', ')}]`;
}

function decide(incident, change) {
  for (const m of incident.members) state.decisions[m.id] = { ...state.decisions[m.id], ...change };
  save();
  render();
}

function editForm(incident) {
  const draft = state.editing.draft;
  const bind = (key) => ({ onInput: (e) => { draft[key] = e.target.value; }, 'data-key': `${incident.id}-${key}` });
  return h('form', {
    class: 'edit',
    onSubmit: (e) => {
      e.preventDefault();
      state.editing = null;
      const people = draft.people === '' ? null : Math.max(0, Math.trunc(Number(draft.people)));
      decide(incident, {
        status: 'confirmed',
        edit: { location: maskPII(draft.location.trim()) || null, people_count: people, urgency: draft.urgency },
      });
    },
  },
  h('label', {}, t('location'), h('input', { value: draft.location, maxlength: 200, ...bind('location') })),
  h('label', {}, t('people'), h('input', { type: 'number', min: 0, max: 100000, value: draft.people, ...bind('people') })),
  h('label', {}, t('urgency'), (() => {
    const select = h('select', bind('urgency'), LEVELS.map((l) => h('option', { value: l }, t(l))));
    select.value = draft.urgency;
    return select;
  })()),
  h('button', { type: 'submit', class: 'primary' }, t('save')),
  h('button', { type: 'button', onClick: () => { state.editing = null; render(); } }, t('cancel')));
}

function messageBlock(m) {
  const original = state.originals.get(m.id);
  const open = state.revealed.has(m.id);
  return h('blockquote', {}, open && original ? original : m.text,
    original ? h('button', {
      type: 'button', 'data-key': `${m.id}-pii`,
      onClick: () => { if (open) state.revealed.delete(m.id); else state.revealed.add(m.id); render(); },
    }, t(open ? 'hideOriginal' : 'showOriginal')) : null);
}

function card(incident) {
  const factorName = (code) => t(code === 'injured' ? 'injured_s' : code);
  const why = incident.factors.map((f) => (f.evidence ? `${factorName(f.code)} (“${f.evidence}”)` : factorName(f.code))).join(' · ');
  const fact = (label, value) => h('div', {}, h('dt', {}, t(label)), h('dd', {}, value ?? t('unknown')));
  const people = incident.mergedCounts ? incident.mergedCounts.join(' / ') : incident.people_count;
  const injured = incident.injured_count ?? incident.injury_evidence;
  const button = (key, label, onClick, extra = {}) =>
    h('button', { type: 'button', 'data-key': `${incident.id}-${key}`, onClick, ...extra }, t(label));

  return h('article', { class: `card ${incident.level}${incident.needsVerification ? ' verify' : ''}`, 'aria-labelledby': `h-${incident.id}` },
    h('div', { class: 'head' },
      h('span', { class: 'badge' }, t(incident.level)),
      h('h3', { id: `h-${incident.id}` }, incident.location ?? t('locationUnknown')),
      incident.needsVerification ? h('span', { class: 'badge warn' }, `⚠ ${t('verify')}`) : null,
      incident.confirmed ? h('span', { class: 'badge ok' }, `✓ ${t('verified')}`) : null,
      incident.members.length > 1 ? h('span', { class: 'badge ok' }, `${incident.members.length} ${t('merged')}`) : null,
      h('span', { class: 'badge engine' }, incident.engine === 'gemini' ? 'Gemini' : 'Rules')),
    h('p', { class: 'why' }, `${t('why')}: ${why || t('noFactors')}`),
    h('dl', {},
      fact('people', people),
      fact('injured', injured),
      fact('needs', incident.resources.map((r) => t(r.type)).join(', ') || null),
      fact('messageLanguage', { en: 'English', hi: 'हिन्दी', bn: 'বাংলা', mixed: 'Mixed' }[incident.language]),
      fact('confidence', `${Math.round(incident.confidence * 100)}%`),
      fact('received', new Date(incident.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))),
    incident.members.map(messageBlock),
    incident.needsVerification ? h('div', { class: 'checks' }, h('strong', {}, t('checks')),
      h('ul', {}, incident.issues.map((i) => h('li', {}, t(i))))) : null,
    incident.removed.length ? h('p', { class: 'muted' }, `${t('removedNote')}: ${incident.removed.map((r) => `${r.field} = ${maskPII(r.value)}`).join('; ')}`) : null,
    incident.suggestions.length ? h('div', {}, h('p', { class: 'muted' }, t('suggestions')),
      h('ul', { class: 'chips' }, incident.suggestions.map((s) =>
        h('li', {}, `${t(s.type)}: ${t(s.state)}${s.unit ? ` (${s.unit}/${s.of})` : ''}`)))) : null,
    incident.reason ? h('p', { class: 'muted' }, `${t('aiNote')}: ${incident.reason}`) : null,
    state.editing?.id === incident.id ? editForm(incident) : h('div', { class: 'row' },
      incident.confirmed
        ? button('pin', 'placePin', () => { state.placing = incident.id; show('map'); })
        : button('confirm', 'confirm', () => decide(incident, { status: 'confirmed' }), { class: 'primary' }),
      button('edit', 'edit', () => {
        state.editing = { id: incident.id, draft: { location: incident.location ?? '', people: incident.people_count ?? '', urgency: incident.level } };
        render();
      }),
      button('reject', 'reject', () => decide(incident, { status: 'rejected' })),
      incident.members.length > 1
        ? button('split', 'unmerge', () => { state.splits.push(...incident.members.map((m) => m.id)); save(); render(); })
        : null));
}

function renderQueue(queue, rejected) {
  const focusKey = document.activeElement?.dataset?.key;
  const groups = LEVELS.map((level) => {
    const items = queue.filter((i) => i.level === level);
    return items.length ? h('section', { class: 'group' }, h('h2', {}, `${t(level)} (${items.length})`), items.map(card)) : null;
  });
  const bin = rejected.length ? h('details', {}, h('summary', {}, `${t('rejected')} (${rejected.length})`),
    rejected.map((r) => h('blockquote', {}, r.text, h('button', {
      type: 'button',
      onClick: () => { delete state.decisions[r.id].status; save(); render(); },
    }, t('restore'))))) : null;
  $('view-queue').replaceChildren(...[queue.length ? null : h('p', {}, t('empty')), ...groups, bin].filter(Boolean));
  if (focusKey) document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();
}

function renderStats(queue, rejected) {
  const stat = (label, value, level = '') => h('div', { class: `stat ${level}` }, h('b', {}, String(value)), t(label));
  $('stats').replaceChildren(
    ...LEVELS.map((l) => stat(l, queue.filter((i) => i.level === l).length, l)),
    stat('verify', queue.filter((i) => i.needsVerification).length),
    stat('merged', queue.reduce((n, i) => n + i.members.length - 1, 0)),
    stat('rejected', rejected.length));
}

function render() {
  const { queue, rejected } = current();
  renderStats(queue, rejected);
  renderQueue(queue, rejected);
  const fresh = queue.filter((i) => i.level === 'critical' && !state.announced.has(i.id));
  if (fresh.length) {
    fresh.forEach((i) => state.announced.add(i.id));
    $('announce').textContent = `${t('critical')}: ${fresh.map((i) => i.location ?? t('locationUnknown')).join(', ')}`;
  }
  if (state.view === 'map') {
    $('map-help').textContent = state.placing ? t('mapClick') : t('mapHelp');
    renderMap(queue, state.places, (point) => {
      const target = current().queue.find((i) => i.id === state.placing);
      if (!target) return;
      state.placing = null;
      decide(target, { pin: point });
    });
  }
}

function show(view) {
  state.view = view;
  for (const name of ['queue', 'map', 'trust']) $(`view-${name}`).hidden = name !== view;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  if (view === 'trust') renderTrust($('view-trust'));
  render();
}

function reset() {
  state.generation++;
  stopReplay();
  Object.assign(state, { records: [], decisions: {}, splits: [], editing: null, placing: null });
  state.originals.clear();
  state.revealed.clear();
  state.announced.clear();
  $('announce').textContent = '';
  $('clock').textContent = '';
  setStatus('');
  save();
  render();
}

function stopReplay() {
  if (!state.replay) return;
  state.replay.stopped = true;
  state.replay = null;
  $('night').dataset.i18n = 'simulate';
  $('night').textContent = t('simulate');
}

async function simulateNight() {
  if (state.replay) return stopReplay();
  if (state.records.length && !window.confirm(t('confirmClear'))) return undefined;
  reset();
  const run = { stopped: false };
  state.replay = run;
  $('night').dataset.i18n = 'stop';
  $('night').textContent = t('stop');
  const night = await (await fetch('data/night.json')).json();
  const start = new Date();
  start.setHours(22, 0, 0, 0);
  for (let i = 0; i < night.length && !run.stopped; i += 4) {
    const wave = night.slice(i, i + 4);
    const at = start.getTime() + wave[0].minute * 60000;
    $('clock').textContent = `${t('simClock')}: ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    // The second AI audit is skipped in replay to stay inside free-tier limits.
    await addMessages(wave.map((n) => n.text), { receivedAt: at, audit: false });
    if (i + 4 < night.length) await new Promise((resolve) => setTimeout(resolve, 7000));
  }
  if (state.replay === run) stopReplay();
  return undefined;
}

function setupVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const button = $('voice');
  let active = null;
  button.addEventListener('click', () => {
    if (!Recognition) return setStatus('noVoice');
    if (active) return active.stop();
    active = new Recognition();
    active.lang = $('voice-lang').value;
    active.onresult = (e) => {
      const said = e.results[0][0].transcript;
      $('input').value = `${$('input').value.trim()}\n${said}`.trim();
    };
    active.onerror = () => setStatus('noVoice');
    active.onend = () => { active = null; button.setAttribute('aria-pressed', 'false'); };
    button.setAttribute('aria-pressed', 'true');
    return active.start();
  });
}

async function start() {
  load();
  try {
    setLanguage(localStorage.getItem(`${STORE}-lang`) ?? 'en');
  } catch { setLanguage('en'); }
  $('ui-lang').value = getLanguage();
  $('ui-lang').addEventListener('change', (e) => {
    setLanguage(e.target.value);
    try { localStorage.setItem(`${STORE}-lang`, e.target.value); } catch { /* optional */ }
    if (state.view === 'trust') renderTrust($('view-trust'));
    setStatus('');
    render();
  });
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => show(b.dataset.view));
  $('submit').addEventListener('click', async () => {
    const lines = $('input').value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 100);
    if (!lines.length) return;
    $('input').value = '';
    $('submit').disabled = true;
    try { await addMessages(lines); } finally { $('submit').disabled = false; }
  });
  $('sample').addEventListener('click', async () => {
    const night = await (await fetch('data/night.json')).json();
    $('input').value = night.slice(0, 6).map((n) => n.text).join('\n');
  });
  $('clear').addEventListener('click', () => { if (window.confirm(t('confirmClear'))) reset(); });
  $('night').addEventListener('click', simulateNight);
  setupVoice();
  render();
  try {
    state.places = await (await fetch('data/places.json')).json();
    render();
  } catch { /* town coordinates unavailable; operator can still place pins */ }
}

start();
