// Months are numbered from January 2027, which is 0. December 2026 is -1.
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const FORECAST_MONTHS = 24;
export const DAYS_IN_MONTH = 30; // for limits, which don't need the exact month
/** 31 for January 2027, and 28 for February. */
export const daysIn = (month) => new Date(2027, month + 1, 0).getDate();
/** The sample companies' date, as shown, and as a date field needs it. */
export const todayFor = ({ lastActual }) =>
  lastActual < 0
    ? { label: 'December 31, 2026', iso: '2026-12-31' }
    : { label: 'February 1, 2027', iso: '2027-02-01' };

export const DEFAULT_PERIOD = { type: 'quarter' };

export const monthName = (month) => MONTH_NAMES[(month + 12) % 12];
export const yearOf = (month) => 2027 + Math.floor(month / 12);
export const monthLabel = (month) => `${monthName(month)} ${yearOf(month)}`;
export const allMonths = Array.from({ length: FORECAST_MONTHS }, (_, month) => month);

export const monthsBetween = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const rangeLabel = (first, last) => {
  if (first === last) return monthLabel(first);
  if (yearOf(first) === yearOf(last)) return `${monthName(first)} to ${monthLabel(last)}`;
  return `${monthLabel(first)} to ${monthLabel(last)}`;
};

/** The past months a forecast starts from, such as "June to November 2026". */
export const historyLabel = ({ history, lastActual }) =>
  rangeLabel(lastActual - history + 1, lastActual);
/** The first and last month a time frame covers. */
const SPANS = { quarter: [0, 2], year: [0, 11] };
export const periodMonths = ({ type, from, to }) => SPANS[type] ?? [from, to];

export const periodLabel = (period) => rangeLabel(...periodMonths(period));

/** The period that starts in a month and lasts a number of months. */
export function periodFrom(from, months) {
  if (from === 0 && months === 3) return { type: 'quarter' };
  if (from === 0 && months === 12) return { type: 'year' };
  return { type: 'custom', from, to: from + months - 1 };
}
export const monthsIn = (period) => {
  const [first, last] = periodMonths(period);
  return last - first + 1;
};

/** A forecast's default name. */
export function periodName(period) {
  return shortName(period) ?? periodLabel(period);
}
/** "Q2 2027" or "2028", for dates that have a short name. */
function shortName(period) {
  const [first, last] = periodMonths(period);
  const [length, year] = [last - first + 1, yearOf(first)];
  if (length === 12 && first % 12 === 0) return `${year}`;
  if (length === 3 && first % 3 === 0) return `Q${(first % 12) / 3 + 1} ${year}`;
  return null;
}
/** Which months count toward the time frame: 1 if they do, and 0 if not. */
export function periodWeights(period) {
  const [first, last] = periodMonths(period);
  return allMonths.map((month) => (month >= first && month <= last ? 1 : 0));
}

export const totalFor = (monthly, weights) =>
  monthly.reduce((total, value, month) => total + value * weights[month], 0);
