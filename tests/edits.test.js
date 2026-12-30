import { expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { listEdits } from '../src/model/edits.js';
import { addExpected } from '../src/model/expected.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { setGrowth } from '../src/model/growth.js';
import {
  addNewAgent,
  setAgentCost,
  setAgentModel,
  setMaxWork,
  setPace,
  setStarts,
  setWork,
} from '../src/model/agentPlan.js';
import { addNewGroup, addUsers } from '../src/model/people.js';
import { setModelAccess, setShares } from '../src/model/mix.js';

const company = companyFor('small');
const plan = { ...STARTING_PLAN, span: [0, 2] };
const same = (a, b) => {
  const tidy = ({ expected, pace, work, users, groups, ...rest }) =>
    JSON.stringify([
      expected,
      pace ?? {},
      work,
      users,
      groups,
      rest.growth,
      rest.starts,
      rest.most,
      rest.agentCosts,
      rest.agentModels,
      rest.newAgents,
      rest.agents,
      rest.newGroups,
    ]);
  expect(tidy(a)).toBe(tidy(b));
};

it('lists every kind of change once, and undoing it goes back', () => {
  expect(listEdits(company, plan)).toEqual([]);
  const item = {
    text: 'x',
    about: { kind: 'group', name: 'Sales' },
    times: null,
    work: null,
    add: 5,
    from: 0,
    to: 2,
  };
  const changes = [
    addExpected(plan, [item]),
    addUsers(company, plan, 'Sales', 10),
    addNewGroup(company, plan, { name: 'Legal', source: { perUser: 50 }, users: 10, start: 0 })
      .plan,
    setGrowth(plan, 'people', 0),
    setGrowth(plan, 'agents', 0.5),
    setShares(company, plan, 'Sales', 'split', [50, 30, 20]),
    setShares(company, plan, 'Sales', 'models', [0, 0, 50, 50]),
    setModelAccess(plan, ['Sales'], 2),
    setStarts(plan, 3),
    addNewAgent(company, plan, {
      name: 'Contract review',
      benchmark: 'Contract review',
      tasks: 10,
      start: 0,
    }),
    setWork(plan, 'Lead research', 10),
    setPace(plan, 'Lead research', 0.1),
    setMaxWork(plan, 'Lead research', 10),
    setAgentCost(plan, 'Lead research', 1),
    setAgentModel(company, plan, 'Lead research', 3),
  ];
  for (const changed of changes) {
    const edits = listEdits(company, changed);
    expect(edits).toHaveLength(1);
    expect(edits[0].title).not.toMatch(/undefined|NaN/);
    same(edits[0].undo, plan);
  }
});

it('shows the example forecast’s two changes', () => {
  expect(
    listEdits(
      company,
      setWork(addUsers(company, plan, 'Sales', 100), 'Issue resolution', 20000),
    ).map(({ title }) => title),
  ).toEqual(['Sales: 100 people added by March', 'Issue resolution: 20,000 issues per month']);
});
