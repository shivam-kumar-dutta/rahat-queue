// Auditor agent v1 (code part). Re-checks the finished queue; any failure sends the card to a human.
import { containsPhrase } from './text.js';

export const VERSION = 'auditor.v1';

export function audit(incident) {
  const problems = [];
  const inSomeMessage = (phrase) => incident.members.some((m) => containsPhrase(m.text, phrase));
  if (!incident.operatorEdited) {
    if (incident.location && !inSomeMessage(incident.location)) problems.push('location_not_in_message');
    if (incident.signals.some((s) => !inSomeMessage(s.evidence))) problems.push('evidence_not_in_message');
  }
  if (incident.members.length > 1 && incident.members.some((m) => !m.location)) problems.push('merged_without_location');
  if (incident.suggestions?.some((s) => s.state === 'dispatched')) problems.push('auto_dispatch');
  return problems;
}
