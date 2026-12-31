// The About dialog shows parts of README.md. If a heading it looks for is renamed, these fail, not the dialog.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlinePieces, readmeSections } from '../src/lib/readme.js';

const sections = readmeSections(readFileSync(new URL('../README.md', import.meta.url), 'utf8'));

describe('the README in the About dialog', () => {
  it('has every section the dialog shows', () => {
    for (const title of [
      'See it in five minutes',
      'What’s real, and what’s simulated',
      'What I’d build next',
      'What I’d validate further',
    ])
      expect(sections[title]?.length, title).toBeGreaterThan(0);
  });

  it('ends the last section the dialog shows with its list', () => {
    expect(sections['What I’d validate further'].at(-1).type).toBe('ul');
  });

  it('leaves out code', () => {
    const text = JSON.stringify(sections['Run it yourself']);
    expect(text).not.toContain('git clone');
  });

  it('reads tables and subheadings', () => {
    const real = sections['What’s real, and what’s simulated'];
    const table = real.find(({ type }) => type === 'table');
    expect(table.rows[0]).toEqual(['Component', 'Implementation']);
    expect(table.rows.length).toBeGreaterThan(2);
    expect(
      real.some(({ type, items }) => type === 'h4' && items[0] === 'Forecast uncertainty'),
    ).toBe(true);
    expect(JSON.stringify(real)).not.toContain('---');
  });

  it('reads bold, links, and code', () => {
    expect(inlinePieces('**[Open](https://a.b)**. Run `npm start`, see [M](M.md)')).toEqual([
      { bold: [{ link: 'Open', href: 'https://a.b' }] },
      { text: '. Run ' },
      { code: 'npm start' },
      { text: ', see ' },
      { link: 'M', href: 'M.md' },
    ]);
  });
});

it('keeps the numbering of a list that continues an earlier one', () => {
  const lists = sections['What I’d build next'].filter(({ type }) => type === 'ol');
  expect(lists.map(({ start }) => start)).toEqual([1, 3]);
});
