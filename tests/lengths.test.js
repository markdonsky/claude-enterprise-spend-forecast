// Changes that last less than a month, such as a one-week shutdown.
import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/claude/readWithClaude.js';
import { companyFor } from '../src/data/companies.js';
import { addExpected, averageTimes, daysEach } from '../src/model/expected.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { describe as inWords, isComplete } from '../src/model/planned.js';
import { examplesFor, readChanges } from '../src/model/readChanges.js';
import { readExpected } from '../src/model/readExpected.js';

const company = companyFor('february');
const plan = { ...STARTING_PLAN, span: [0, 11] };
const read = (text) => readExpected(text, company, plan);

describe('changes shorter than a month', () => {
  it.each([
    ['We have a week-long shutdown in February where all usage halts', 0.75],
    ['Company shutdown for a week in February', 0.75],
    ['The whole company shuts down for two weeks in February', 0.5],
    ['The office is closed for 2 days in February', 1 - 2 / 28],
    ['Everyone stops using Claude for one week in February', 0.75],
    ['Everyone doubles their usage for a week in February', 1.25],
    ['Finance usage drops 50% the last week of February', 0.875],
    ['Everyone stops using Claude in February', 0],
  ])('%s', (text, times) => {
    const [item, ...more] = read(text);
    expect(more).toEqual([]);
    expect(item.about).not.toBe(null);
    expect(averageTimes(item)).toBeCloseTo(times, 6);
    expect(item.from).toBe(1);
    if (item.days) expect(item.to).toBe(1);
  });

  it('counts a week in each month someone names', () => {
    const items = read('We have a company shutdown for a week in December and July');
    expect(items.map(({ from, to, times, days }) => [from, to, times, days])).toEqual([
      [6, 6, 0, 7],
      [11, 11, 0, 7],
    ]);
  });

  it('takes 7 of March’s 31 days off the forecast', () => {
    const total = (some) => forecast(company, some);
    const [before, after] = [
      plan,
      addExpected(plan, read('Company shutdown for a week in March')),
    ].map(total);
    expect(after.userSpend[2] / before.userSpend[2]).toBeCloseTo(24 / 31, 6);
    expect(after.userSpend[3]).toBeCloseTo(before.userSpend[3], 6);
  });

  it('does the same with Claude’s answer, whatever months it gives', () => {
    const answer = { about: { kind: 'everything' }, times: 0, lasts: { count: 1, unit: 'week' } };
    const check = (from, to) => checkItem({ ...answer, from, to }, 'x', company, plan);
    expect(check('2027-02', '2027-02')).toMatchObject({ times: 0, days: 7, from: 1 });
    expect(check('2027-12', '2027-12')).toMatchObject({ times: 0, days: 7, from: 11 });
    const long = { ...answer, lasts: { count: 6, unit: 'week' }, from: '2027-02', to: '2027-03' };
    expect(checkItem(long, 'x', company, plan).days).toBe(21);
    const odd = { ...answer, lasts: { count: 'a', unit: 'fortnight' }, from: '2027-02' };
    expect(checkItem(odd, 'x', company, plan)).toMatchObject({ times: 0 });
  });

  it('says how long in words', () => {
    expect(daysEach(40, 1, 1)).toBe(null); // all of February
    const [item] = read('Company shutdown for a week in February');
    expect(inWords(company, plan, item)).toBe('All usage: no usage for 7 days, February 2027');
  });

  it('still prefers a group someone names', () => {
    expect(read('Our company’s Finance team doubles its usage in February')[0].about.name).toBe(
      'Finance',
    );
  });

  it('leaves rates alone', () => {
    expect(read('Usage doubles every week in February')[0].days).toBeUndefined();
  });
});

describe('what the page can’t read by itself', () => {
  it.each([
    'There’s a 50% chance that 20 people join Sales in March',
    'A 10% layoff in Sales, Finance from March on',
    '30% of Engineering uses twice as much in March',
    'Usage gets 10% cheaper with a discount in March',
  ])('says so for “%s”', (text) => {
    const { items, problem } = readChanges(text, company, plan);
    expect(items).toEqual([]);
    expect(problem).toMatch(/\w/);
  });
  it('reads the rest', () => {
    for (const text of examplesFor(company, plan)) {
      const { items, problem } = readChanges(text, company, plan);
      expect(problem).toBe(null);
      expect(items.every((item) => isComplete(company, plan, item))).toBe(true);
    }
  });
  it('knows “from March on” doesn’t end', () => {
    expect(read('Engineering uses 15% more from March on')[0]).toMatchObject({ from: 2, to: 11 });
  });
});
