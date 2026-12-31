// Reads the parts of README.md that the About dialog shows, so the two always say the same thing. It knows only
// what the README uses: "## " headings, paragraphs, numbered and bulleted lists, bold, links, and code.

/**
 * The README's sections, by heading: { [title]: [block] }. A block is { type: 'p' | 'ol' | 'ul', items }, where a
 * paragraph has one item. The README ends with a closing note after its last section, which isn't part of it, so
 * the last section ends with its last list.
 */
export function readmeSections(markdown) {
  const sections = {};
  let blocks = null;
  let inCode = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) inCode = !inCode;
    if (inCode || line.startsWith('```')) {
      if (blocks) blocks.push(null);
      continue;
    }
    const heading = line.match(/^## (.+)/);
    if (heading) {
      blocks = sections[heading[1].trim()] = [];
      continue;
    }
    if (!blocks || line.startsWith('# ')) continue;
    const subheading = line.match(/^### (.+)/);
    if (subheading) {
      blocks.push({ type: 'h4', items: [subheading[1].trim()] });
      continue;
    }
    // A table: its first row is the heading, and the row of dashes under it is skipped.
    if (line.trim().startsWith('|')) {
      const cells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => cell.trim());
      const last = blocks.at(-1);
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
      if (last?.type === 'table') last.rows.push(cells);
      else blocks.push({ type: 'table', items: [], rows: [cells] });
      continue;
    }
    const item = line.match(/^(\d+\.|-) (.*)/);
    const type = item ? (item[1] === '-' ? 'ul' : 'ol') : 'p';
    const last = blocks.at(-1);
    // A list with a blank line between its items is still one list.
    const loose = last === null && blocks.at(-2);
    if (!line.trim()) blocks.push(null);
    else if (item && loose?.type === type) {
      blocks.pop();
      loose.items.push(item[2]);
    } else if (item && last?.type === type) last.items.push(item[2]);
    else if (!item && last?.type === 'p') last.items[0] += ` ${line.trim()}`;
    else
      blocks.push({
        type,
        items: [item ? item[2] : line.trim()],
        // A numbered list can pick up where an earlier one stopped, such as at 3.
        ...(type === 'ol' && { start: parseInt(item[1], 10) }),
      });
  }
  const titles = Object.keys(sections);
  for (const title of titles) sections[title] = sections[title].filter(Boolean);
  const final = sections[titles.at(-1)];
  if (final) {
    const end = final.findLastIndex(({ type }) => type !== 'p');
    if (end >= 0) final.splice(end + 1);
  }
  return sections;
}

/** Splits a line into pieces: { text }, { bold }, { code }, or { link, href }. Bold may hold a link. */
export function inlinePieces(text) {
  const pieces = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`/g;
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > at) pieces.push({ text: text.slice(at, match.index) });
    if (match[1] != null) pieces.push({ bold: inlinePieces(match[1]) });
    else if (match[2] != null) pieces.push({ link: match[2], href: match[3] });
    else pieces.push({ code: match[4] });
    at = match.index + match[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });
  return pieces;
}
