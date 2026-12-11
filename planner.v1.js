// Planner agent v1. Produces SUGGESTIONS only. Nothing here can dispatch anything.
export const VERSION = 'planner.v1';

export const INVENTORY = {
  rescue_boat: 3, ambulance: 2, medical_team: 2, rescue_team: 3,
  fire_brigade: 1, relief_supply: 4, utility_crew: 2,
};

const FROM_SIGNAL = {
  drowning: 'rescue_boat', rising_water: 'rescue_boat', stranded: 'rescue_boat',
  unconscious: 'ambulance', severe_bleeding: 'ambulance', breathing_difficulty: 'ambulance',
  childbirth: 'ambulance', injured: 'ambulance', medical_need: 'medical_team',
  trapped: 'rescue_team', collapse: 'rescue_team', missing_person: 'rescue_team', fire: 'fire_brigade',
  no_food_water: 'relief_supply', shelter_needed: 'relief_supply',
  electrocution: 'utility_crew', power_outage: 'utility_crew', road_blocked: 'utility_crew',
};
const FROM_RESOURCE = {
  boat: 'rescue_boat', ambulance: 'ambulance', medical_team: 'medical_team', rescue_team: 'rescue_team',
  fire_brigade: 'fire_brigade', food: 'relief_supply', water: 'relief_supply', medicine: 'medical_team',
  shelter: 'relief_supply', power_repair: 'utility_crew',
};

/** Walks the queue in priority order and reserves units from a limited pool. */
export function plan(incidents, inventory = INVENTORY) {
  const used = {};
  return incidents.map((incident) => {
    const types = new Set([
      ...incident.resources.map((r) => FROM_RESOURCE[r.type]),
      ...incident.signals.map((s) => FROM_SIGNAL[s.type]),
    ]);
    types.delete(undefined);
    const suggestions = [...types].map((type) => {
      if (!incident.location) return { type, state: 'needs_location' };
      if (incident.needsVerification) return { type, state: 'after_verification' };
      used[type] = (used[type] ?? 0) + 1;
      return used[type] <= inventory[type]
        ? { type, state: 'suggested', unit: used[type], of: inventory[type] }
        : { type, state: 'none_free' };
    });
    return { ...incident, suggestions };
  });
}
