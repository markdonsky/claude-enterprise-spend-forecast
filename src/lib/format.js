export const dollars = (value) =>
  (Math.round(value) < 0 ? '-' : '') + '$' + Math.abs(Math.round(value)).toLocaleString('en-US');

const withCents = (value) =>
  '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cents matter only for small amounts: $1.40, but $45. */
export const dollarsAndCents = (value) =>
  Math.abs(value) < 9.995 ? withCents(value) : dollars(value);

/** The same amount inside a sum, which won't multiply out exactly without its cents. */
export const aboutDollars = (value) =>
  Math.abs(value) < 9.995 ? withCents(value) : `about ${dollars(value)}`;

/** Exactly what someone entered, for a field they can edit. */
export const exactDollars = (value) =>
  Number.isInteger(value) ? dollars(value) : withCents(value);

/** A change in dollars, always with its sign. */
export const signedDollars = (value) =>
  Math.abs(value) < 0.5 ? '$0' : (value < 0 ? '-' : '+') + dollars(Math.abs(value));

/** Long amounts as millions, so totals fit side by side. */
export const shortDollars = (value) =>
  Math.abs(value) >= 1e7 ? `$${(value / 1e6).toFixed(1)}M` : dollars(value);

/**
 * Rounds an estimate to a readable step. A range rounds outward, its low end down and its high end up, so the
 * amount shown never understates a ceiling or overstates a floor.
 */
export function roundEstimate(value, way = 'nearest') {
  const size = Math.abs(value);
  const step = size >= 1e7 ? 1e5 : size >= 2e4 ? 1e3 : 100;
  const round = { nearest: Math.round, down: Math.floor, up: Math.ceil }[way];
  return round(value / step - (way === 'up' ? 1e-9 : way === 'down' ? -1e-9 : 0)) * step;
}

export const curlyQuotes = (text) =>
  text
    .replace(/(^|[\s([])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([])'/g, '$1‘')
    .replace(/'/g, '’');

export const count = (value) => (Math.round(value * 10) / 10).toLocaleString('en-US');

/**
 * How far spend was from a past forecast, in whole percents, so it reads the same everywhere and doesn't look more
 * certain than it is: "29%", or "less than 1%".
 */
export const missPercent = (share) => {
  const whole = Math.round(Math.abs(share) * 100);
  return whole < 1 ? 'less than 1%' : `${whole}%`;
};

export const plural = (value, one, many = one + 's') =>
  `${count(value)} ${value === 1 ? one : many}`;

export const axisDollars = (value) =>
  value >= 1e6 ? `$${value / 1e6}M` : value >= 1e3 ? `$${value / 1e3}K` : `$${value}`;

/**
 * Short labels for amounts shown together, such as the bars in one chart. Small amounts are exact. Larger ones are
 * rounded, with a decimal only if two different amounts would otherwise look the same.
 */
export function dollarLabels(values) {
  if (Math.max(...values) < 1e4) return dollars;
  // A high estimate passes way 'up', so its short label never shows less than the amount.
  const short = (extra) => (value, way) => {
    const [size, unit, digits] = value >= 9.995e5 ? [1e6, 'M', 2] : [1e3, 'K', 0];
    const places = 10 ** (digits + extra);
    const scaled = way === 'up' ? Math.ceil((value / size) * places - 1e-9) / places : value / size;
    return value < 1e3 ? dollars(value) : `$${scaled.toFixed(digits + extra)}${unit}`;
  };
  const amounts = [...new Set(values.map(Math.round))];
  const isClear = (label) => new Set(amounts.map(label)).size === amounts.length;
  return isClear(short(0)) ? short(0) : short(1);
}

export const parseNumber = (text) => parseFloat(String(text).replace(/[^0-9.]/g, ''));

/** More than one of something: "replies", "batches", "leads". */
export const manyOf = (one) =>
  /[^aeiou]y$/.test(one)
    ? `${one.slice(0, -1)}ies`
    : /(s|x|ch|sh)$/.test(one)
      ? `${one}es`
      : `${one}s`;
