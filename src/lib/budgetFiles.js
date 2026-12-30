// The budget as a PDF to share, or a CSV to work with.
import { jsPDF } from 'jspdf';
import { scopeLabel } from '../model/forecasts.js';
import { monthLabel, monthsBetween, rangeLabel } from '../model/time.js';
import { arrangeParts, bufferLabel, limitsByPart, typeOf } from '../model/budgets.js';
import { dollars } from './format.js';
import { sum } from './math.js';
import { plainText } from './richText.js';

const NOTE = 'Concept prototype. The company and its spend are sample data.';

/** Everything both files show, in one place. */
export function budgetSummary({ active, budget, spent = [] }) {
  const months = monthsBetween(budget.from, budget.to);
  const limits = limitsByPart(budget);
  return {
    name: active.name,
    covers: scopeLabel(active.scope),
    groups: active.scope,
    period: rangeLabel(budget.from, budget.to),
    amount: budget.amount,
    forecast: budget.forecast,
    basis: bufferLabel(budget),
    approval: budget.approval ?? null,
    changes: budget.changes,
    monthly: months.map((month, i) => [monthLabel(month), budget.monthly[i]]),
    // Finished months: what was spent, and how far that was from the approved budget.
    finished: spent.map((actual, i) => {
      const approved = active.budget?.monthly[i] ?? budget.monthly[i];
      return [monthLabel(months[i]), Math.round(approved), Math.round(actual)];
    }),
    months: months.map(monthLabel),
    sections: arrangeParts(budget.parts, 'group').map(({ title, items }) => ({
      title,
      items: items.map(({ name, label, kind, forecast }) => ({
        label,
        type: kind === 'group' ? 'Group' : typeOf({ kind, name }),
        forecast,
        amount: budget.split[name] ?? 0,
        limits: limits[name] ?? [],
      })),
    })),
  };
}

const MOST_IN_PDF = 8; // rows for each section, because a company can have hundreds of agents
function shorten(items) {
  if (items.length <= MOST_IN_PDF + 1) return items;
  const largest = [...items].sort((a, b) => b.amount - a.amount);
  const rest = largest.slice(MOST_IN_PDF);
  const other = {
    label: `${rest.length} others`,
    type: '',
    amount: sum(rest.map((r) => r.amount)),
  };
  return [...largest.slice(0, MOST_IN_PDF), other];
}

const fileName = (name, extension) =>
  `${name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Claude'} budget.${extension}`;

// ----- PDF
const PAGE = { left: 56, right: 556, top: 44, bottom: 756 }; // points, on US Letter
const INK = [20, 20, 19];
const MUTED = [115, 114, 108];

export function budgetPdf(summary) {
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  let y = PAGE.top;
  const room = (height) => {
    if (y + height <= PAGE.bottom) return;
    pdf.addPage();
    y = PAGE.top;
  };
  // The built-in fonts have no arrow.
  const clean = (words) => String(words).replaceAll('→', 'to');
  const write = (words, { size = 11, color = INK, bold = false, gap = 6 } = {}) => {
    pdf
      .setFont('helvetica', bold ? 'bold' : 'normal')
      .setFontSize(size)
      .setTextColor(...color);
    for (const line of pdf.splitTextToSize(clean(words), PAGE.right - PAGE.left)) {
      room(size * 1.4);
      y += size * 1.2;
      pdf.text(line, PAGE.left, y);
    }
    y += gap;
  };
  const table = (heading, rows, total) => {
    room(70);
    y += 12;
    write(heading, { size: 13, bold: true, gap: 4 });
    const line = ([label, value], bold) => {
      pdf
        .setFont('helvetica', bold ? 'bold' : 'normal')
        .setFontSize(10.5)
        .setTextColor(...INK);
      const lines = pdf.splitTextToSize(clean(label), 380);
      room(lines.length * 13 + 3.5);
      pdf.setDrawColor(222, 220, 209).line(PAGE.left, y + 2, PAGE.right, y + 2);
      lines.forEach((words, i) => pdf.text(words, PAGE.left, y + 13 + i * 13));
      pdf.text(value, PAGE.right, y + 13, { align: 'right' });
      y += lines.length * 13 + 3.5;
    };
    rows.forEach(([label, value, isHeading]) =>
      line([label, value < 0 ? `-${dollars(-value)}` : dollars(value)], isHeading),
    );
    if (total) line(total, true);
  };

  write(`Claude budget: ${summary.name}`, { size: 18, bold: true, gap: 2 });
  write(`${summary.covers}, ${summary.period}`, { color: MUTED, gap: 2 });
  write(NOTE, { size: 9, color: MUTED, gap: 8 });
  write(dollars(summary.amount), { size: 28, bold: true, gap: 4 });
  write(`This is ${summary.basis} of ${dollars(summary.forecast)}.`);
  if (summary.approval) {
    const { date, notes } = summary.approval;
    write(`Approved on ${date}.`);
    if (notes)
      plainText(notes)
        .split('\n')
        .forEach((line) => write(line || ' ', { gap: 1 }));
  }
  if (summary.groups?.length > 1) write(`Groups: ${summary.groups.join('; ')}`, { color: MUTED });
  if (summary.changes.length) {
    const added = sum(summary.changes.map(({ effect }) => effect));
    table(
      'What\u2019s in the forecast',
      [
        // A new customer has no usage yet, so everything is in the changes.
        ...(Math.round(summary.forecast - added)
          ? [['Today\u2019s usage', summary.forecast - added]]
          : []),
        ...summary.changes.map(({ title, effect }) => [title, effect]),
      ],
      ['Forecast', dollars(summary.forecast)],
    );
  }
  const split = summary.sections.flatMap(({ title, items }) => [
    [title, sum(items.map((item) => item.amount)), true],
    ...shorten(items).map(({ label, type, amount }) => [
      `     ${label}${['Group', ''].includes(type) ? '' : ` (${type})`}`,
      amount,
    ]),
  ]);
  table('Budget by group and agent', split, ['Budget', dollars(summary.amount)]);
  if (summary.monthly.length > 1)
    table('Budget by month', summary.monthly, ['Budget', dollars(summary.amount)]);
  if (summary.finished.length)
    table(
      'Variance from the approved budget',
      summary.finished.map(([month, approved, actual]) => [
        `${month}: ${dollars(actual)} actual, ${dollars(approved)} approved`,
        actual - approved,
      ]),
    );
  return { filename: fileName(summary.name, 'pdf'), blob: pdf.output('blob') };
}

// ----- CSV
const cell = (value) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** One row for each group and agent, with its limit in every month. */
export function budgetCsv({ name, sections, months, finished }) {
  const rows = [
    ['Budget owner', 'Name', 'Type', 'Forecast', 'Budget', ...months.map((m) => `${m} limit`)],
    ...sections.flatMap(({ title, items }) =>
      items.map(({ label, type, forecast, amount, limits }) => [
        title,
        label,
        type,
        Math.round(forecast),
        amount,
        ...limits,
      ]),
    ),
  ];
  if (finished.length)
    rows.push(
      [],
      ['Month', 'Approved budget', 'Actual', 'Variance'],
      ...finished.map(([month, approved, actual]) => [month, approved, actual, actual - approved]),
    );
  const text = rows.map((row) => row.map(cell).join(',')).join('\n');
  // The first character tells spreadsheets that the text is UTF-8.
  return {
    filename: fileName(name, 'csv'),
    blob: new Blob(['\uFEFF', text], { type: 'text/csv' }),
  };
}
