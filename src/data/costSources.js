// Where a number comes from. Every assumption on the page says whether it's actual usage, an estimate, or
// something someone entered, and why.
import { BENCHMARKS } from './benchmarks.js';
import { DEVELOPER_SOURCE, PEOPLE_LEVELS, PEOPLE_SOURCE, TYPICAL, levelsFor } from './levels.js';
import { MODELS } from '../model/constants.js';
import { count, dollars, dollarsAndCents } from '../lib/format.js';
import { agentInfo, ownCostReady } from '../model/agentPlan.js';
import { agentCostRecord, personRecord } from '../model/records.js';
import { monthLabel } from '../model/time.js';

/** Three answers to "where does this number come from?" */
export const SOURCES = {
  actual: 'Actual',
  estimate: 'Estimate',
  benchmark: 'Benchmark',
  entered: 'You entered',
};

/** Published numbers to check an example against. Each one says who published it. */
const PUBLISHED = {
  'Claude Ship': {
    kind: 'estimate',
    text: 'Code reviews average $15 to $25 each. This assumes two reviews plus fixes for each pull request.',
    source: 'Anthropic',
    link: 'https://claude.com/blog/code-review',
  },
  'Issue resolution': {
    kind: 'estimate',
    text: 'Support agents from other companies are priced at $0.99 to $2.00 per issue. Those are their prices, not what Claude costs.',
    source: 'Fin’s price comparison',
    link: 'https://fin.ai/learn/ai-customer-service-agent-pricing-comparison',
  },
};

/** A typical cost, for an agent that hasn't run yet. All of these are made up for the prototype (see METHOD.md). */
function typicalCost(name, { item, run }) {
  const published = PUBLISHED[name];
  const what = run ? `${run[0].toLowerCase()}${run.slice(1)}` : `one ${item}`;
  return {
    kind: 'estimate',
    text: `A typical cost for ${what}.${published ? ` ${published.text}` : ''}`,
    source: published?.source,
    link: published?.link,
  };
}

/** { kind, text, data } for what an agent's cost per run is based on. `data` is the actual usage behind it. */
export function costSource(company, plan, name) {
  const info = agentInfo(company, plan, name);
  const { isNew, changed, startedWith, items } = info;
  if (plan.agentCosts[name] != null) return { kind: 'entered', text: '' };
  const isExample = isNew || ownCostReady(company, plan, name);
  const record = isExample ? null : agentCostRecord(company, name);
  const data = record && { ...record, items };
  const base = isExample ? 'a typical cost' : `your average cost in ${record.range}`;
  if (plan.agentModels[name] != null)
    return {
      kind: 'estimate',
      text: `Based on ${base} and Anthropic’s list price for ${MODELS[plan.agentModels[name]].short}.`,
      data,
    };
  if (isNew) return typicalCost(plan.newAgents[name], info);
  if (ownCostReady(company, plan, name))
    return {
      kind: 'estimate',
      text: 'Set before this agent started.',
    };
  const why = startedWith
    ? ''
    : changed
      ? ` Earlier months are excluded because this agent changed on ${changed.date}.`
      : '';
  return {
    kind: 'actual',
    text: `Average of ${count(record.total.amount)} ${items} in ${record.range}.${why}`,
    data,
  };
}

/** The same, for what each person uses. */
export function personSource(company, plan, name) {
  const actual = (group) => {
    const data = { ...personRecord(company, group), items: 'people' };
    const { month, amount, cost } = data.rows.at(-1);
    const { people: share } = plan.growth ?? {};
    const trend = share ? ` The forecast continues the trend from ${data.range}.` : '';
    return {
      kind: 'actual',
      text: `${group} averaged ${dollarsAndCents(cost / amount)} of usage per person in ${monthLabel(month)}.${trend}`,
      data,
    };
  };
  if (company.groups[name]) return actual(name);
  const source = plan.newGroups[name];
  if (company.groups[source]) return actual(source);
  const benchmark = BENCHMARKS[source];
  if (benchmark)
    return {
      kind: 'benchmark',
      text: `${dollars(benchmark.perUser)} a month is typical for ${source[0].toLowerCase()}${source.slice(1)}, ${benchmark.basis}`,
      source: benchmark.source,
      link: benchmark.link,
    };
  const levels = levelsFor(name, source);
  if (levels === PEOPLE_LEVELS.Developers && source.perUser === levels[TYPICAL][0])
    return {
      kind: 'benchmark',
      text: 'The middle of the $150 to $250 a month for each developer in',
      ...DEVELOPER_SOURCE,
    };
  if (levels.some(([amount]) => amount === source.perUser))
    return {
      kind: 'benchmark',
      text: 'Based on July 2026 planning estimates. Reported by',
      ...PEOPLE_SOURCE,
    };
  return { kind: 'entered', text: '' };
}
