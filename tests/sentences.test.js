// A bank of everyday and unusual sentences for “Describe it in your own words.” How each one is read is
// saved in __snapshots__/sentences.txt, so any change to how a sentence is read shows up in review. The checks
// below are the ones that must never slip: nothing is quietly misread.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { firstPlan } from '../src/model/rollout.js';
import { periodFrom } from '../src/model/time.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { describe as words, isComplete } from '../src/model/planned.js';
import { readChanges } from '../src/model/readChanges.js';

const company = companyFor('february');
const plan = { ...STARTING_PLAN, span: [3, 5] }; // the sample's Q2 2027 forecast
const sentences = readFileSync(new URL('./sentences.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean);
const read = (text) => readChanges(text, company, plan);

/** One line for each sentence: what was added, any question, and any message. */
function summary(text) {
  const { items, problem, question, assumed } = read(text);
  const added = items.map((item) =>
    isComplete(company, plan, item) ? words(company, plan, item) : '(needs an answer)',
  );
  return [
    text,
    `  added: ${added.join(' | ') || 'nothing'}`,
    question &&
      `  asks: ${question.question} ${question.choices.map(({ label }) => `[${label}]`).join(' ')}`,
    assumed?.length && `  assumed: ${assumed.join(' ')}`,
    problem && `  says: ${problem}`,
  ]
    .filter(Boolean)
    .join('\n');
}

describe('the sentence bank', () => {
  it('reads every sentence the same way as before', async () => {
    await expect(sentences.map(summary).join('\n\n') + '\n').toMatchFileSnapshot(
      './__snapshots__/sentences.txt',
    );
  });
  it('never adds a change outside the forecast’s months', () => {
    for (const text of sentences)
      for (const item of read(text).items)
        if (item.from != null) expect(item.from, text).toBeGreaterThanOrEqual(plan.span[0]);
  });
  it('never leaves a change half read without a question or a message', () => {
    for (const text of sentences) {
      const { items, problem, question } = read(text);
      const isHalf = items.some((item) => !isComplete(company, plan, item));
      if (isHalf) expect(Boolean(problem || question), text).toBe(true);
    }
  });
  it.each([
    ['double engineering headcount in May', (r) => r.items[0].add > 0],
    ['add 3.5 people to Sales in May', (r) => !r.items.length && /whole number/.test(r.problem)],
    [
      'add 10 people to Sales in May 2030',
      (r) => !r.items.length && /after this forecast/.test(r.problem),
    ],
    ['temporary: 20 contractors join Engineering for May and June', (r) => r.items[0].from === 4],
    ['Sales usage drops by half in June', (r) => r.items[0].times === 0.5],
    [
      'add 10 people to Saels in May',
      (r) => r.items[0].about.name === 'Sales' && r.assumed.length === 1,
    ],
  ])('reads “%s” as meant', (text, check) => expect(check(read(text))).toBe(true));
});

describe('a forecast without the group someone names', () => {
  const company = NEW_CUSTOMER;
  const plan = firstPlan(periodFrom(0, 3), { Developers: 10, 'Everyone else': 20 });
  const read = (text) => readChanges(text, company, plan);
  it('says there’s no Sales group, and offers Everyone else, Developers, or a new Sales group', () => {
    const { question } = read('add 10 people to Sales in February');
    expect(question.question).toBe(
      'This forecast doesn’t have a Sales group. Where should these 10 people go?',
    );
    expect(question.choices.map(({ label }) => label)).toEqual([
      'Everyone else',
      'Developers',
      'New group: Sales',
    ]);
    expect(question.choices[2].items[0].newGroup.name).toBe('Sales');
  });
  it('counts Developers as the engineering group', () => {
    expect(read('hire some engineers').problem).not.toMatch(/doesn’t have/);
  });
  it('gives examples that work in this forecast', () => {
    for (const text of ['what happens if we hire?', 'make it cheaper', 'Developers +10']) {
      const examples = read(text).problem.match(/(?<=(such as|or) )“[^”]*”/g);
      for (const example of examples) {
        const back = read(example.slice(1, -1).replace(/[.,]$/, ''));
        expect(back.items.length, example).toBeGreaterThan(0);
        expect(back.problem, example).toBeNull();
      }
    }
  });
});
