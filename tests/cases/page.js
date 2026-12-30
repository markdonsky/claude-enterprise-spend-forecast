// Enters a case's events the way the page's own forms do.
import { STARTING_PLAN, withActualCosts } from '../../src/model/forecasts.js';
import { setGrowth } from '../../src/model/growth.js';
import {
  addNewAgent,
  setAgentCost,
  setMaxWork,
  setNewAgent,
  setPace,
  setStarts,
  setWork,
} from '../../src/model/agentPlan.js';
import { addNewGroup } from '../../src/model/people.js';
import { addChanges } from '../../src/model/planned.js';
import { mixAfterMove } from '../../src/model/readChanges.js';

export const startingPlan = (company, span) => withActualCosts(company, { ...STARTING_PLAN, span });

const FIRST = ['trend', 'starts', 'newGroup', 'newAgent']; // other changes can be about these
export function byPage(company, events, span) {
  const isEarly = ({ t }) => FIRST.includes(t);
  return [...events.filter(isEarly), ...events.filter((event) => !isEarly(event))].reduce(
    (plan, event) => enter(company, plan, event),
    startingPlan(company, span),
  );
}

function enter(company, plan, event) {
  const { t, who, n, from, to } = event;
  const kind = company.agents[who] || plan.newAgents[who] ? 'agent' : 'group';
  const about = who === '*' ? { kind: 'everything', name: null } : { kind, name: who };
  const change = (item) =>
    addChanges(company, plan, [{ times: null, work: null, add: null, about, from, to, ...item }]);
  switch (t) {
    case 'trend': {
      const next = event.people == null ? plan : setGrowth(plan, 'people', event.people);
      return event.agents == null ? next : setGrowth(next, 'agents', event.agents);
    }
    case 'starts':
      return setStarts(plan, n);
    case 'newGroup': {
      const { name, per } = event;
      return addNewGroup(company, plan, { name, users: n, source: { perUser: per }, start: from })
        .plan;
    }
    case 'newAgent': {
      const { name, c, steps } = event;
      const agent = { name, benchmark: 'Other agent', tasks: n, start: from, department: null };
      const next = setAgentCost(addNewAgent(company, plan, agent), name, c);
      return steps ? setNewAgent(next, name, { buildUp: steps }) : next;
    }
    case 'heads':
      return change({ add: n });
    case 'every':
      return change({ add: n, every: true });
    case 'times':
      return change({ times: event.x, days: event.days ?? null });
    case 'runs':
      return change({ work: n });
    case 'volume':
      return setWork(plan, who, n);
    case 'pace':
      return setPace(plan, who, event.p / 100);
    case 'max':
      return setMaxWork(plan, who, n);
    case 'cost':
      return change({ cost: event.c });
    case 'model':
      return change({ model: event.i });
    case 'limit':
      return change({ access: event.access });
    case 'move': {
      const { to_, off, percent } = event;
      return change({
        mix: mixAfterMove(company, plan, about, {
          to: to_,
          from: off,
          percent,
          months: [from, to],
        }),
      });
    }
    default:
      throw new Error(`Unknown event: ${t}`);
  }
}
