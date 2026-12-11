// Plots ONLY operator-confirmed incidents. Coordinates come from a fixed place list or the
// operator's own click, never from the AI.
import { h } from './dom.js';
import { t } from './i18n.js';
import { containsPhrase } from '../shared/text.js';

const COLORS = { critical: '#b3101f', high: '#c65500', medium: '#8a6d00', low: '#3f5f7f' };
let map;
let layer;

export function findCoordinates(incident, places) {
  if (incident.pin) return incident.pin;
  const written = [incident.location, incident.location_latin].filter(Boolean);
  const hits = places.filter((p) =>
    [p.name, ...p.aliases].some((name) => written.some((w) => containsPhrase(w, name))));
  return hits.length === 1 ? [hits[0].lat, hits[0].lon] : null;
}

export function renderMap(queue, places, onPin) {
  const L = window.L;
  if (!L) return;
  if (!map) {
    map = L.map('map').setView([22.3, 88.0], 8);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors · Places: GeoNames (CC BY 4.0)',
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on('click', (e) => onPin([e.latlng.lat, e.latlng.lng]));
  }
  map.invalidateSize();
  layer.clearLayers();
  const missing = [];
  for (const incident of queue.filter((i) => i.confirmed)) {
    const at = findCoordinates(incident, places);
    if (!at) { missing.push(incident); continue; }
    // Leaflet treats popup strings as HTML, so always pass an element.
    L.circleMarker(at, {
      radius: 11, color: COLORS[incident.level],
      fillOpacity: incident.pin ? 0.8 : 0.2, dashArray: incident.pin ? null : '4 4',
    })
      .bindPopup(h('div', {}, h('strong', {}, `${t(incident.level)}: ${incident.location ?? t('locationUnknown')}`),
        incident.pin ? null : h('p', {}, h('em', {}, t('approx'))),
        h('p', {}, incident.members[0].text)))
      .addTo(layer);
  }
  document.getElementById('unplotted').replaceChildren(...missing.map((i) =>
    h('li', {}, `${t(i.level)}: ${i.location ?? t('locationUnknown')} (${t('notPlotted')})`)));
}
