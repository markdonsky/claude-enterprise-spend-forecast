// Every kind of change has the same dates, whether someone uses a form or describes it.
import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/claude/readWithClaude.js';
import { companyAsOf, companyFor } from '../src/data/companies.js';
import { WORK } from '../src/data/levels.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { trackedAmounts } from '../src/model/breakdown.js';
import { listEdits } from '../src/model/edits.js';
import { withLinks } from '../src/lib/richText.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN, approvedForecast } from '../src/model/forecasts.js';
import { agentCost, setAgentCost, setAgentDates, setAgentModel } from '../src/model/agentPlan.js';
import { firstPlan } from '../src/model/rollout.js';
import { addNewGroup } from '../src/model/people.js';
import { fitToSpan } from '../src/model/plan.js';
import { setModelDates, setModelAccess, sharesInMonth } from '../src/model/mix.js';
import {
  NOTHING,
  addChanges,
  describe as inWords,
  isComplete,
  newGroupOf,
} from '../src/model/planned.js';
import { readChanges } from '../src/model/readChanges.js';

const company = companyFor('february');
const plan = { ...STARTING_PLAN, span: [3, 5] }; // April to June 2027
const [APRIL, MAY, JUNE] = [3, 4, 5];
const usual = forecast(company, plan);
const read = (text) => {
  const { items, problem } = readChanges(text, company, plan);
  return { words: items.map((item) => inWords(company, plan, item)), problem, items };
};

describe('dates', () => {
  it('limits models only in the months chosen', () => {
    const limited = setModelAccess(plan, ['Sales'], 2);
    const dated = setModelDates(company, limited, ['Sales'], [MAY, MAY]);
    const [all, some] = [limited, dated].map(
      (some) => forecast(company, some).groups.Sales.userSpend,
    );
    const before = usual.groups.Sales.userSpend;
    expect(some[APRIL]).toBe(before[APRIL]);
    expect(some[MAY]).toBeCloseTo(all[MAY], 6);
    expect(some[MAY]).toBeLessThan(before[MAY]);
    expect(some[JUNE]).toBe(before[JUNE]);
    expect(sharesInMonth(company, dated, 'Sales', 'models', MAY).slice(0, 2)).toEqual([0, 0]);
  });
  it('charges an agent’s new cost only in the months chosen', () => {
    const name = 'Issue resolution';
    const dated = setAgentDates(company, setAgentCost(plan, name, 3), name, [MAY, JUNE]);
    const { tasks, total } = forecast(company, dated).agents[name];
    expect(total[APRIL]).toBeCloseTo(usual.agents[name].total[APRIL], 6);
    expect(total[MAY]).toBeCloseTo(tasks[MAY] * 3, 6);
    expect(total[JUNE]).toBeCloseTo(tasks[JUNE] * 3, 6);
  });
  it('keeps the dates when the model changes, and drops them with the change', () => {
    const name = 'Issue resolution';
    const moved = setAgentDates(company, setAgentModel(company, plan, name, 3), name, [MAY, MAY]);
    expect(setAgentModel(company, moved, name, 1).agentDates[name]).toEqual({
      start: MAY,
      end: MAY,
    });
    expect(setAgentCost(moved, name, 2).agentDates[name]).toEqual({ start: MAY, end: MAY });
    expect(setAgentModel(company, moved, name, 2)).toEqual(plan);
  });
  it('lasts through the forecast unless someone ends it sooner', () => {
    const name = 'Issue resolution';
    const from = setAgentDates(company, setAgentCost(plan, name, 3), name, [MAY, JUNE]);
    const longer = fitToSpan(from, [3, 8]);
    expect(agentCost(company, longer, name, 8)).toBe(3);
    expect(agentCost(company, longer, name, APRIL)).not.toBe(3);
    expect(setAgentDates(company, from, name, [APRIL, JUNE]).agentDates).toEqual({});
  });
  it('lists each change with its dates, and undoes it', () => {
    const items = readChanges(
      'Sales moves to Haiku in May, Issue resolution costs $1.10 per issue from May',
      company,
      plan,
    ).items;
    const edits = listEdits(company, addChanges(company, plan, items));
    expect(edits.map(({ title }) => title)).toEqual([
      'Sales: all usage on Haiku, May to June 2027',
      'Issue resolution: $1.10 per issue, May to June 2027',
    ]);
    const undone = listEdits(company, edits[0].undo);
    expect(undone).toHaveLength(1);
  });
});

describe('describing changes', () => {
  it.each([
    [
      '10 engineers join in April, and Issue resolution moves to Haiku in May',
      [
        'Engineering: 10 people added, April to June 2027',
        'Issue resolution: Haiku instead of Sonnet, May to June 2027',
      ],
    ],
    [
      'Sales and Finance double in May',
      ['Sales: usage up 100%, May 2027', 'Finance: usage up 100%, May 2027'],
    ],
    [
      'Finance usage doubles in April, and halves in June',
      ['Finance: usage up 100%, April 2027', 'Finance: usage down 50%, June 2027'],
    ],
    [
      'Sales doubles and Finance triples in May',
      ['Sales: usage up 100%, May 2027', 'Finance: usage up 200%, May 2027'],
    ],
    [
      '5 engineers leave in May and 10 join Sales in June',
      ['Engineering: 5 people removed, May to June 2027', 'Sales: 10 people added, June 2027'],
    ],
    ['Sales can’t use Opus from May', ['Sales: Sonnet and below, May to June 2027']],
    ['Everyone only uses Haiku', ['All groups: Haiku only, April to June 2027']],
    [
      'A new data agent starts in May with 2,000 questions a month',
      ['Data analysis starts in May 2027: 2,000 questions per month'],
    ],
    [
      'Customer outreach starts in June. Issue resolution costs $1.10 per issue. 20 people join Marketing in May.',
      [
        'Customer outreach starts in June 2027: 1,000 customers per month',
        'Issue resolution: $1.10 per issue, April to June 2027',
        'Marketing: 20 people added, May to June 2027',
      ],
    ],
    [
      'Engineering doubles in April and June',
      ['Engineering: usage up 100%, April 2027', 'Engineering: usage up 100%, June 2027'],
    ],
  ])('reads “%s”', (text, words) => {
    expect(read(text)).toMatchObject({ words, problem: null });
  });
  it('moves part of a group’s usage', () => {
    const [item] = read('Half of Sales’ Opus usage moves to Haiku in May').items;
    const before = sharesInMonth(company, plan, 'Sales', 'models', MAY);
    expect(item.mix[1]).toBeCloseTo(before[1] / 2, 0);
    expect(item.mix.reduce((a, b) => a + b)).toBeCloseTo(100, 6);
  });
  it('adds what it can, and says what it left out', () => {
    const { words, problem } = read(
      'Sales doubles in May, and there’s a chance that 20 people join Finance in June',
    );
    expect(words).toEqual(['Sales: usage up 100%, May 2027']);
    expect(problem).toMatch(/isn’t included\. This might not happen/);
  });
});

describe('Claude’s answers', () => {
  const check = (item) => inWords(company, plan, checkItem(item, 'x', company, plan));
  const agent = { kind: 'agent', name: 'Issue resolution' };
  it.each([
    [
      { about: agent, moveTo: { to: 'Haiku' }, from: '2027-05' },
      'Issue resolution: Haiku instead of Sonnet, May to June 2027',
    ],
    [{ about: agent, cost: 1.1 }, 'Issue resolution: $1.10 per issue, April to June 2027'],
    [
      {
        about: { kind: 'group', name: 'Sales' },
        limitTo: 'Sonnet',
        from: '2027-05',
        to: '2027-05',
      },
      'Sales: Sonnet and below, May 2027',
    ],
    [
      { about: { kind: 'everything' }, moveTo: { to: 'Haiku', from: null, percent: 100 } },
      'All groups: all usage on Haiku, April to June 2027',
    ],
    [
      { about: null, newAgent: { type: 'Data analysis', tasks: 500 }, from: '2027-05' },
      'Data analysis starts in May 2027: 500 questions per month',
    ],
    [
      { about: { kind: 'group', name: 'Engineering' }, add: 10, from: '2027-04', to: null },
      'Engineering: 10 people added, April to June 2027',
    ],
  ])('checks %j', (item, words) => expect(check(item)).toBe(words));
});

describe('a new group', () => {
  const item = (own) => ({
    ...NOTHING,
    about: null,
    add: 10,
    from: MAY,
    to: JUNE,
    newGroup: { name: 'Legal', perUser: own },
  });
  it('costs its people times usage and a seat, from its first month', () => {
    const { total, groups } = forecast(company, addChanges(company, plan, [item(80)]));
    expect(groups.Legal.users[APRIL]).toBe(0);
    expect(total[APRIL]).toBeCloseTo(usual.total[APRIL], 6);
    for (const month of [MAY, JUNE])
      expect(total[month] - usual.total[month]).toBeCloseTo(10 * (80 + 20), 6);
  });
  it('uses the benchmarks for what the group will do, or matches another group', () => {
    const cost = (newGroup) => {
      const next = addChanges(company, plan, [{ ...item(80), newGroup }]);
      return forecast(company, next).groups.Legal.perUser[JUNE];
    };
    const [everyday, coding, both] = WORK.map((work) =>
      cost({ ...newGroupOf(work), name: 'Legal' }),
    );
    expect(both).toBeCloseTo(everyday + coding, 6);
    expect(cost({ name: 'Legal', like: 'Sales' })).toBeCloseTo(usual.groups.Sales.perUser[JUNE], 6);
  });
  it('needs a name and an amount', () => {
    expect(isComplete(company, plan, item(80))).toBe(true);
    expect(isComplete(company, plan, item(0))).toBe(false);
    const unnamed = { ...item(80), newGroup: { name: ' ', perUser: 80 } };
    expect(isComplete(company, plan, unnamed)).toBe(false);
  });
  it('is described in words', () => {
    expect(inWords(company, plan, item(80))).toBe('Legal starts in May 2027: 10 people');
  });
});

describe('a new organization', () => {
  const started = firstPlan({ type: 'quarter', quarter: 1 });
  const setup = { ...started, firstAgents: Object.keys(started.newAgents) };
  const titles = (some) => listEdits(NEW_CUSTOMER, some).map(({ title }) => title);
  it('lists what was added after setup, and not what it started with', () => {
    expect(titles(setup)).toEqual([]);
    const legal = { name: 'Legal', perUser: 80 };
    const item = { ...NOTHING, add: 10, from: setup.span[0], to: null, newGroup: legal };
    const added = addChanges(NEW_CUSTOMER, setup, [item]);
    expect(titles(added)).toHaveLength(1);
    expect(titles(added)[0]).toMatch(/^Legal: 10 people added in/);
    const [{ undo }] = listEdits(NEW_CUSTOMER, added);
    expect(forecast(NEW_CUSTOMER, undo).total).toEqual(forecast(NEW_CUSTOMER, setup).total);
  });
});

describe('notes on an approval', () => {
  it('make web addresses links, and nothing else', () => {
    expect(withLinks('Approved by Dana. See https://example.com/a?b=1&c=2.')).toBe(
      'Approved by Dana. See <a href="https://example.com/a?b=1&amp;c=2">https://example.com/a?b=1&amp;c=2</a>.',
    );
    expect(withLinks('<img src=x onerror=alert(1)>\njavascript:alert(1)')).toBe(
      '&lt;img src=x onerror=alert(1)&gt;<br>javascript:alert(1)',
    );
  });
});

describe('tracking a budget', () => {
  it('has no actual spend for a group that joins after a month has ended', () => {
    const { budget, plan: approved } = approvedForecast(companyAsOf(company, 11), 1);
    const { plan: next } = addNewGroup(company, approved, {
      name: 'Legal',
      source: 'Sales',
      users: 10,
      start: 1,
    });
    const tracked = trackedAmounts({ company, plan: next, budget, isApproved: true });
    expect(tracked.of('Legal')).toEqual({ budget: 0, actual: 0 });
    expect(tracked.of('Sales').actual).toBeGreaterThan(0);
  });
});

describe('short group names', () => {
  it('reads “eng” as Engineering', () => {
    expect(read('10 people joining eng in april').words).toEqual([
      'Engineering: 10 people added, April to June 2027',
    ]);
  });
  it('reads “mktg” as Marketing', () => {
    expect(read('5 people join mktg in May').words).toEqual([
      'Marketing: 5 people added, May to June 2027',
    ]);
  });
});

describe('sentences it can’t read say why, and what to try', () => {
  const sample = companyFor('february');
  const plan = { ...STARTING_PLAN, span: [0, 5] };
  const problem = (text) => readChanges(text, sample, plan).problem;
  it('doesn’t call an instruction a question', () => {
    expect(
      problem(
        'double the engineers but make those ones only use opus and do this in feb and march, split between the two',
      ),
    ).not.toMatch(/question/);
    expect(problem('does Sales grow?')).toMatch(/question/);
  });
  it('gives one short message when nothing can be read', () => {
    expect(problem('make those ones only use opus, do this in feb, split between the two')).toMatch(
      /^This couldn’t be read.*A model can only be set for a whole group/,
    );
  });
  it('asks whether “double the engineers” means more people or more usage', () => {
    const { question } = readChanges('double the engineers in May', sample, plan);
    expect(question.question).toMatch(/more people in Engineering, or more usage/);
    expect(question.choices.map(({ items }) => items[0].add ?? `×${items[0].times}`)).toEqual([
      expect.any(Number),
      '×2',
    ]);
    expect(readChanges('Engineering doubles in May', sample, plan).question).toBeNull();
    expect(
      readChanges('double engineering headcount in May', sample, plan).items[0].add,
    ).toBeGreaterThan(0);
  });
  it('names each part it skipped once for each reason', () => {
    expect(problem('add 10 engineers, half in february and half in march')).toMatch(
      /^“half in february” and “half in march” aren’t included\./,
    );
  });
  it('reads a polite request, and the example it suggests', () => {
    expect(
      readChanges('can you add 10 people to Engineering in May, please', sample, plan).items[0].add,
    ).toBe(10);
    const { items, problem: none } = readChanges(
      '5 people join Engineering in February, and 5 join in March',
      sample,
      plan,
    );
    expect(none).toBeNull();
    expect(items.map(({ add, from }) => [add, from])).toEqual([
      [5, 1],
      [5, 2],
    ]);
  });
});
