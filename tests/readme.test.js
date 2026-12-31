// The About dialog shows parts of README.md. If a heading it looks for is renamed, these fail, not the dialog.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlinePieces, readmeSections } from '../src/lib/readme.js';

const sections = readmeSections(readFileSync(new URL('../README.md', import.meta.url), 'utf8'));

describe('the README in the About dialog', () => {
  it('has every section the dialog shows', () => {
    for (const title of [
      'See it in five minutes',
      'What’s real, and what isn’t',
      'What I’d build next',
      'If I had more time',
    ])
      expect(sections[title]?.length, title).toBeGreaterThan(0);
  });

  it('keeps the README’s closing note out of its last section', () => {
    const last = Object.values(sections).at(-1);
    expect(last.at(-1).type).not.toBe('p');
  });

  it('leaves out code', () => {
    const text = JSON.stringify(sections['Run it yourself']);
    expect(text).not.toContain('npm install');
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
