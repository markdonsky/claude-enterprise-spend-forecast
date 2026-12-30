// What happens to planned changes when a forecast gets a later last month. Some of them ran to the old one, so
// someone chooses whether those keep going or end where they did. The months already planned stay the same.
import { listEdits } from './edits.js';
import { without } from './plan.js';

const runsOn = ({ to, days }, last) => to >= last && !days; // a week in June is over in July
const hasOwnTerms = (plan, name) => plan.agentCosts[name] != null || plan.agentModels[name] != null;
const mapValues = (object, change) =>
  Object.fromEntries(Object.entries(object).map(([name, value]) => [name, change(value, name)]));

/** The changes that run to the last month of the forecast, in the page's words. */
export function lastingChanges(company, plan) {
  const [, last] = plan.span;
  const lasts = ({ id, item }) => {
    if (item) return runsOn(item, last);
    const [kind, ...rest] = id.split(' ');
    const name = rest.join(' ');
    if (kind === 'models') {
      const groups = name === 'everyone' ? Object.values(plan.groups) : [plan.groups[name]];
      return groups.some((group) => group?.models && group.models.end == null);
    }
    if (kind === 'cost' || kind === 'model') return plan.agentDates?.[name]?.end == null;
    return kind === 'new' && plan.agents[name].end == null;
  };
  return listEdits(company, plan).filter(lasts);
}

/** Moves the last month of a forecast. `continues` is whether changes that ran to the old one keep going. */
export function withLastMonth(company, plan, last, continues) {
  const before = plan.span[1];
  if (last <= before) return forgetBefore(plan, last);
  const ending = (dates) => (dates?.end == null ? { ...dates, end: before } : dates);
  const next = {
    ...plan,
    // Amounts set for the old dates still describe those dates.
    users: mapValues(plan.users, (change) =>
      change.start == null ? { ...change, by: change.by ?? before } : change,
    ),
    startsBy: plan.starts == null ? null : (plan.startsBy ?? before),
    workOver: mapValues(plan.work, (_, name) => plan.workOver?.[name] ?? plan.span),
    groups: mapValues(plan.groups, (group) =>
      mapValues(group, (change) =>
        change.value && change.start == null
          ? { ...change, over: change.over ?? plan.span }
          : change,
      ),
    ),
  };
  if (continues)
    return {
      ...next,
      expected: plan.expected.map((item) =>
        runsOn(item, before) ? { ...item, to: Math.max(item.to, last) } : item,
      ),
    };
  // A new organization's agents from setup are where its forecast starts, so they always continue.
  const added = Object.keys(plan.agents).filter(
    (name) => !(company.isNew && plan.firstAgents?.includes(name)),
  );
  const changed = Object.keys({ ...plan.agentCosts, ...plan.agentModels }).filter(
    (name) => !plan.agents[name] && hasOwnTerms(plan, name),
  );
  return {
    ...next,
    groups: mapValues(next.groups, (group) =>
      group.models ? { ...group, models: ending(group.models) } : group,
    ),
    agents: mapValues(plan.agents, (agent, name) => (added.includes(name) ? ending(agent) : agent)),
    agentDates: {
      ...plan.agentDates,
      ...Object.fromEntries(changed.map((name) => [name, ending(plan.agentDates?.[name])])),
    },
  };
}

/** Back at or before the dates an amount was set for, it covers the whole forecast again. */
function forgetBefore(plan, last) {
  const isPast = (month) => month != null && month >= last;
  return {
    ...plan,
    users: mapValues(plan.users, (change) => (isPast(change.by) ? without(change, 'by') : change)),
    startsBy: isPast(plan.startsBy) ? null : plan.startsBy,
    workOver: Object.fromEntries(
      Object.entries(plan.workOver ?? {}).filter(([, over]) => !isPast(over[1])),
    ),
    groups: mapValues(plan.groups, (group) =>
      mapValues(group, (change) => (isPast(change.over?.[1]) ? without(change, 'over') : change)),
    ),
  };
}
