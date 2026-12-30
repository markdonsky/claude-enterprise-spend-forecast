// A named forecast keeps its name from draft, to approved budget, to spend limits.
//   scope:   the groups it covers, or null for the whole organization
//   status:  'draft' or 'approved'. Once months are complete, stageOf says how far along it is.
//   isNews:  whether to say that its budget was just approved
//   activity: [{ date, event, notes }], newest first
//   owners:  { [agent]: group }, for agents someone moved to a different group's budget
//   draft:   { amount, split, monthly } once someone edits the budget. Until then, it follows the
//            forecast. `split` and `monthly` are null until someone edits a part or a month.
//   confidence: how likely the budget should be to be enough, from the slider. Without one, 80%
//   budget:  the approved budget (see budgets.js), with approval: { date, notes }
//            once approved
//   carries: true once someone takes the difference so far out of the months left
//   limitsSetOn: when its budget was last used to set spend limits
//   limitsCarried: whether those limits had the difference so far taken out of the months left
import { budgetParts, draftBudget, sampleBudget } from './budgets.js';
import { listChanges } from './changes.js';
import { forecast } from './forecast.js';
import { forecastRange } from './range.js';
import { plural } from '../lib/format.js';
import { NEW_AGENTS } from '../data/agents.js';
import { TRIED } from '../data/companies.js';
import { withLastMonth } from './lengthen.js';
import { EMPTY_PLAN, fitToSpan } from './plan.js';
import { addNewAgent, ownCostReady, removeNewAgent, setSwitched } from './agentPlan.js';
import { addUsers } from './people.js';
import {
  DEFAULT_PERIOD,
  periodFrom,
  periodLabel,
  periodMonths,
  periodName,
  periodWeights,
} from './time.js';

export const STATUS_LABELS = { draft: 'Draft', approved: 'Approved' };

/** A new forecast assumes usage keeps changing at its recent pace. It adds no users until someone does. */
export const STARTING_PLAN = { ...EMPTY_PLAN, trending: true };

export const newForecast = (
  id,
  { name, scope = null, plan = STARTING_PLAN, period = DEFAULT_PERIOD },
) => ({
  id,
  name: name ?? periodName(period),
  scope,
  plan: { ...plan, span: periodMonths(period) },
  period,
  status: 'draft',
  owners: {},
  draft: null,
  confidence: undefined,
  budget: null,
  carries: false,
  limitsSetOn: null,
  limitsCarried: false,
  isNews: false,
  activity: [],
  isPast: false,
});

/** A forecast made today starts from every agent's actual cost, including ones that ran for only a month. */
export const withActualCosts = (company, plan) =>
  Object.keys(company.agents).reduce(
    (next, name) => (ownCostReady(company, next, name) ? setSwitched(next, name, true) : next),
    plan,
  );

/** Next quarter's draft in the sample data: 100 people joining Sales, and an agent that isn't running yet. */
export function nextQuarter(company, id) {
  const period = periodFrom(3, 3);
  const { plan, ...rest } = newForecast(id, { period });
  const name = 'Customer outreach';
  const withAgent = addNewAgent(company, withActualCosts(company, plan), {
    name,
    benchmark: name,
    tasks: 5000,
    start: 3,
  });
  return { ...rest, plan: addUsers(company, withAgent, 'Sales', 100) };
}

/** The first quarter that hasn't started, which is what someone usually plans next. */
export const nextPeriod = ({ lastActual }) => periodFrom(Math.ceil((lastActual + 1) / 3) * 3, 3);

/** The dates' name, such as "2027", or "2027 (2)" if that's taken. */
export function freeName(forecasts, period) {
  const base = periodName(period);
  const taken = forecasts.map(({ name }) => name);
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base} (${i})`;
  return name;
}

/**
 * Part of the sample data for February 2027: the first quarter's forecast and budget, as this page would
 * have made them in December, and approved then.
 */
export function approvedForecast(before, id) {
  // It includes the one agent the company had planned, with an example cost.
  const { name, planned: tasks } = TRIED;
  const planned = { name, benchmark: name, tasks, start: 0, department: 'Finance' };
  const made = newForecast(id, { plan: addNewAgent(before, STARTING_PLAN, planned) });
  const weights = periodWeights(made.period);
  const result = forecast(before, made.plan);
  const budget = draftBudget(made, {
    parts: budgetParts({ company: before, plan: made.plan, result, weights }),
    range: forecastRange(before, result, weights, made.plan),
    changes: listChanges(before, made.plan, weights),
  });
  const date = 'December 31, 2026';
  return {
    ...made,
    plan: removeNewAgent(made.plan, name), // it has its own data now
    status: 'approved',
    budget: {
      ...budget,
      madeAfter: before.past.length - 1,
      planned: {
        agents: { [name]: { tasks, costPerTask: TRIED.example, cost: tasks * TRIED.example } },
        others: Object.fromEntries(
          result.agents[NEW_AGENTS].total.slice(0, 3).map((cost, month) => [month + 12, cost]),
        ),
      },
      approval: { date, notes: 'Approved by Finance.' },
    },
    activity: [{ date, event: 'Approved', notes: 'Approved by Finance.' }],
  };
}

/**
 * What changes in a forecast when its dates do. At a new organization, people and agents that started with the old
 * dates start with the new ones. If it ends later, `continues` is whether changes that ran to the old last month
 * keep going.
 */
export function withPeriod(company, active, period, continues = true) {
  const [before, after] = [active.period, period].map((some) => periodMonths(some)[0]);
  const months = periodMonths(period);
  const plan = withLastMonth(
    company,
    { ...active.plan, span: periodMonths(active.period) },
    months[1],
    continues,
  );
  if (company.isNew) {
    const move = (changes) =>
      Object.fromEntries(
        Object.entries(changes).map(([name, change]) => [
          name,
          change.start === before ? { ...change, start: after } : change,
        ]),
      );
    plan.users = move(plan.users);
    plan.agents = move(plan.agents);
  }
  return {
    period,
    plan: fitToSpan(plan, months),
    // The name follows the dates, unless someone chose their own.
    name: active.name === periodName(active.period) ? periodName(period) : active.name,
    draft: null,
  };
}

/** Where a forecast is in its life: { id, label }, and { done, total } months if it's partway through. */
export function stageOf({ lastActual }, { isPast, period, status }) {
  const [first, last] = periodMonths(period);
  if (isPast || lastActual >= last) return { id: 'complete', label: 'Complete' };
  if (lastActual >= first && status === 'approved')
    return {
      id: 'progress',
      label: 'In progress',
      done: lastActual - first + 1,
      total: last - first + 1,
    };
  return { id: status, label: STATUS_LABELS[status] };
}

export function scopeLabel(scope) {
  if (!scope) return 'Entire organization';
  return scope.length === 1 ? scope[0] : plural(scope.length, 'group');
}

/** 2026 as a time frame, like any forecast's. */
export const PAST_PERIOD = { type: 'custom', from: -12, to: -1 };
/** The sample 2026 budget: finished, approved, and only there to look at. */
export const pastForecast = (company) => ({
  ...newForecast(0, { name: '2026' }),
  isPast: true,
  status: 'approved',
  budget: sampleBudget(company),
  activity: [{ date: 'March 31, 2026', event: 'Approved', notes: 'Approved by Finance.' }],
});

/** The dates a forecast covers, in words. */
export const datesOf = ({ isPast, period }) => periodLabel(isPast ? PAST_PERIOD : period);
