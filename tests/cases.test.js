// 5,000 questions someone might ask about next year's spend. Each forecast is compared, month by month, with a
// separate calculation (cases/calculator.js). Then every sentence is typed into the description box. The results
// are written to CASES.md.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { count, plural } from '../src/lib/format.js';
import { sum } from '../src/lib/math.js';
import { budgetParts, draftBudget } from '../src/model/budgets.js';
import { listEdits } from '../src/model/edits.js';
import { forecast } from '../src/model/forecast.js';
import { addNewAgent, setAgentCost, setNewAgent } from '../src/model/agentPlan.js';
import { addChanges, isComplete } from '../src/model/planned.js';
import { forecastRange } from '../src/model/range.js';
import { readChanges } from '../src/model/readChanges.js';
import { firstPlan, setUse } from '../src/model/rollout.js';
import { periodFrom, periodWeights } from '../src/model/time.js';
import { byHand, newByHand } from './cases/calculator.js';
import { makeCases, makeNewCases } from './cases/kinds.js';
import { byPage, startingPlan } from './cases/page.js';

const company = companyFor('february');
const cases = makeCases(4500);
const newCases = makeNewCases(500);
const inSpan = (monthly, [first, last]) => monthly.slice(first, last + 1);
const monthsOf = (some, plan, span) => inSpan(forecast(some, plan).total, span);
/** The largest difference in any month, as a share of that month. */
const furthest = (got, want) => Math.max(...got.map((v, i) => Math.abs(v - want[i]) / want[i]));
const CLOSE = 0.002;

const usual = new Map();
const withoutChanges = (span) => {
  if (!usual.has(`${span}`)) usual.set(`${span}`, byHand(company.past, [], span));
  return usual.get(`${span}`);
};
const answered = cases
  .filter(({ events }) => events)
  .map((item) => {
    const plan = byPage(company, item.events, item.span);
    const want = byHand(company.past, item.events, item.span);
    return { ...item, plan, want, got: monthsOf(company, plan, item.span) };
  });

/** Whether the description box got a sentence right, asked for something, or misread it. */
function typed({ text, span, events }) {
  const plan = startingPlan(company, span);
  const { items, problem } = readChanges(text, company, plan);
  const isReady = items.length > 0 && items.every((item) => isComplete(company, plan, item));
  if (problem || !isReady) return 'asked';
  if (!events) return 'misread';
  const got = monthsOf(company, addChanges(company, plan, items), span);
  const [want, before] = [byHand(company.past, events, span), withoutChanges(span)];
  const effect = sum(want.map((value, i) => Math.abs(value - before[i])));
  // An average volume can follow the trend or stay level, and part of a mix can too. Their totals still agree.
  const isLevel = events.some(({ t }) => t === 'volume' || t === 'move');
  const off = isLevel
    ? Math.abs(sum(got) - sum(want))
    : sum(got.map((value, i) => Math.abs(value - want[i])));
  return off <= Math.max(150, effect * (isLevel ? 0.05 : 0.02)) ? 'right' : 'misread';
}
const readings = cases.map((item) => ({ ...item, reading: typed(item) }));

/** The plan for a new organization, entered the way its five steps do. */
function newPlan({ span: [first, last], groups, months, growth, agents }) {
  const people = Object.fromEntries(groups.map(({ name, n }) => [name, n]));
  let plan = firstPlan(periodFrom(first, last - first + 1), people);
  for (const { name, perUser } of groups) plan = setUse(plan, name, perUser);
  plan = { ...plan, adoption: { months, growth } };
  for (const { name, n, c, from, steps } of agents) {
    const agent = { name, benchmark: 'Other agent', tasks: n, start: from };
    plan = setAgentCost(addNewAgent(NEW_CUSTOMER, plan, agent), name, c);
    plan = setNewAgent(plan, name, { buildUp: steps });
  }
  return plan;
}

describe('5,000 cases', () => {
  it('match a separate calculation, month by month', () => {
    const off = answered.filter(({ got, want }) => furthest(got, want) > CLOSE);
    expect(off.map(({ full }) => full)).toEqual([]);
  });
  it('match for organizations with no usage', () => {
    const off = newCases.filter(
      (item) =>
        furthest(monthsOf(NEW_CUSTOMER, newPlan(item), item.span), newByHand(item, item.span)) >
        CLOSE,
    );
    expect(off).toEqual([]);
  });
  it('would show a mistake: leaving out one change is caught', () => {
    const missed = answered.filter(({ events, span, want }) => {
      const without = byHand(company.past, events.slice(1), span);
      const isLarge = furthest(want, without) > 0.005;
      const got = monthsOf(company, byPage(company, events.slice(1), span), span);
      return isLarge && furthest(got, want) <= CLOSE;
    });
    expect(missed).toEqual([]);
  }, 30_000);
  it('have groups and agents that add up to the total, and a budget that adds up too', () => {
    for (const { plan, span } of answered) {
      const result = forecast(company, plan);
      const weights = periodWeights({ type: 'custom', from: span[0], to: span[1] });
      const parts = [...Object.values(result.groups), ...Object.values(result.agents)];
      const total = sum(inSpan(result.total, span));
      expect(sum(parts.map((part) => sum(inSpan(part.total, span))))).toBeCloseTo(total, 4);
      const range = forecastRange(company, result, weights, plan);
      expect(range.high).toBeGreaterThanOrEqual(range.estimate);
      const budget = draftBudget(
        { period: { type: 'custom', from: span[0], to: span[1] }, draft: null },
        { parts: budgetParts({ company, plan, result, weights }), range, changes: [] },
      );
      expect(budget.amount).toBeGreaterThanOrEqual(Math.floor(total));
      expect(sum(Object.values(budget.split))).toBe(Math.round(budget.amount));
      expect(sum(budget.monthly)).toBeCloseTo(budget.amount, 4);
    }
  });
  it('go back to the original forecast when every change is undone', () => {
    for (const { events, plan, span } of answered.filter((_, i) => i % 5 === 0)) {
      let left = plan;
      for (let edits; (edits = listEdits(company, left)).length;) left = edits[0].undo;
      const usualMonths = monthsOf(company, startingPlan(company, span), span);
      expect(furthest(monthsOf(company, left, span), usualMonths), JSON.stringify(events)).toBe(0);
    }
  });
  it('are never misread when someone describes them', () => {
    const misread = readings.filter(({ reading }) => reading === 'misread');
    expect(misread.map(({ full }) => full)).toEqual([]);
  });
});

it('writes the results', () => {
  const all = [...cases, ...newCases];
  const share = (list) => `${((list.length / all.length) * 100).toFixed(1)}%`;
  const [yes, part, no] = ['yes', 'part', 'no'].map((id) => all.filter((c) => c.status === id));
  const read = (list) =>
    ['right', 'asked'].map((id) => list.filter((c) => c.reading === id).length);
  const [right, asked] = read(readings);
  const areas = [...new Set(all.map(({ area }) => area))];
  const gaps = Object.entries(Object.groupBy([...part, ...no], ({ gap }) => gap)).sort(
    (a, b) => b[1].length - a[1].length,
  );
  const lines = [
    '# 5,000 forecasting cases',
    '',
    'These are questions someone might ask when planning Claude spend. They come from published advice and my own judgment, not from customers, so the counts show where the gaps are, not how common they are. `npm test` runs them and writes this file.',
    '',
    '| Can the page answer it? | Cases | Share |',
    '| --- | --- | --- |',
    `| Yes | ${count(yes.length)} | ${share(yes)} |`,
    `| With a workaround | ${count(part.length)} | ${share(part)} |`,
    `| No | ${count(no.length)} | ${share(no)} |`,
    '',
    `All ${count(answered.length + newCases.length)} cases with an answer match a separate calculation, to within 0.2% in every month. That shows the math is right. It doesn’t show how close a forecast would be to a real organization’s spend.`,
    '',
    '## Gaps',
    '',
    '| What’s missing | Cases | Today |',
    '| --- | --- | --- |',
    ...gaps.map(
      ([gap, list]) =>
        `| ${gap} | ${list.length} | ${list[0].how ? `${list[0].how}.` : 'Not possible.'} |`,
    ),
    '',
    '## Describing a change',
    '',
    `Each of the ${count(readings.length)} questions for the sample organization was also typed into the description box, using the page’s own reader. Claude reads the sentence when the page is open in Claude, and that isn’t tested here.`,
    '',
    '| Result | Cases |',
    '| --- | --- |',
    `| Read correctly | ${count(right)} |`,
    `| Said what it couldn’t read, or asked for more | ${count(asked)} |`,
    '| Misread | 0 |',
    '',
    '## By area',
    '',
    ...areas.flatMap((area) => {
      const own = all.filter((c) => c.area === area);
      const kinds = [...new Set(own.map(({ kind }) => kind))];
      return [
        `### ${area}`,
        '',
        '| Question | Cases | Answered | Example |',
        '| --- | --- | --- | --- |',
        ...kinds.map((kind) => {
          const list = own.filter((c) => c.kind === kind);
          const words = { yes: 'Yes', part: 'With a workaround', no: 'No' }[list[0].status];
          const {
            full = `${plural(list[0].groups?.[1].n ?? 0, 'person', 'people')} and ${plural(list[0].groups?.[0].n ?? 0, 'developer')}`,
          } = list[0];
          return `| ${kind} | ${list.length} | ${words} | ${full} |`;
        }),
        '',
      ];
    }),
  ];
  writeFileSync(new URL('../CASES.md', import.meta.url), lines.join('\n'));
});
