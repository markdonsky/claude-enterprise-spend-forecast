// A customer with no past usage, for a forecast on day one. Its costs come from two places:
//   people: benchmarks for light, typical, and heavy use (see levels.js)
//   agents: examples, sized from the sample company
import { sum } from '../lib/math.js';
import { AGENT_TYPES } from './agentCatalog.js';
import { AGENTS, AGENT_BENCHMARKS } from './agents.js';
import { getCompany } from './companies.js';
import { PEOPLE_LEVELS, PULL_REQUESTS, TYPICAL } from './levels.js';

export const NEW_CUSTOMER = {
  isNew: true,
  groups: {},
  groupNames: [],
  agents: {},
  past: [],
  history: 0,
  most: {},
  launches: { agents: [], recent: 0, months: 1, curve: [], spread: 0 },
  monthsToJanuary: 1,
  lastActual: -2,
};

/** What each person's usage starts at, per month. */
export const TYPICAL_USE = {
  Developers: PEOPLE_LEVELS.Developers[TYPICAL][0],
  'Everyone else': PEOPLE_LEVELS['Everyone else'][TYPICAL][0],
};

/**
 * The agents someone can add on day one. A suggested volume is what the sample company's agent does for each
 * person, or for each developer, times the number of people. The sample company doesn't have all of them.
 */
const NO_SAMPLE = ['outreach', 'contracts', 'data', 'other'];
const PLACEHOLDER = 1000; // the "Medium" volume a new agent starts with anywhere else
export const STARTER_AGENTS = AGENT_TYPES.map((type) => {
  const { items, item } = AGENTS[type.name] ?? AGENT_BENCHMARKS[type.name];
  return {
    ...type,
    unit: items,
    one: item,
    sampled: !NO_SAMPLE.includes(type.id),
    forDevelopers: type.id === 'code',
  };
});
const LEAST = 4; // so that every level of a slider is different
/** Two or three figures, because it's an estimate. */
export const tidy = (tasks) => {
  const step = tasks >= 1000 ? 100 : tasks >= 100 ? 10 : 1;
  return Math.round(tasks / step) * step;
};
export function starterTasks({ name, forDevelopers, sampled }, users, developers) {
  if (!sampled) return PLACEHOLDER;
  if (forDevelopers) return tidy(developers * PULL_REQUESTS[TYPICAL]);
  const { agents, groups } = getCompany('small');
  const everyone = sum(Object.values(groups).map((group) => group.users));
  const tasks = (agents[name].tasks / everyone) * users;
  return tasks && Math.max(LEAST, tidy(tasks));
}
