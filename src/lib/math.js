export const sum = (values) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export const average = (values) => sum(values) / values.length;

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export const roundCents = (value) => Math.round(value * 100) / 100;

/** Adds lists of the same length, position by position. */
export const addLists = (lists, length) => {
  const total = Array(length).fill(0);
  for (const list of lists) for (let i = 0; i < length; i++) total[i] += list[i];
  return total;
};

/** Splits a whole number by weight, so the parts always add up to it exactly. */
export function splitByWeight(weights, total) {
  // With nothing to weigh, such as a budget for a forecast of $0, each gets an even share, so none of it is lost.
  const even = !(sum(weights) > 0);
  const shares = even ? weights.map(() => 1) : weights;
  const weightTotal = sum(shares);
  const exact = shares.map((weight) => (total * weight) / weightTotal);
  const parts = exact.map(Math.floor);
  let left = Math.round(total - sum(parts));
  exact
    .map((value, index) => ({ index, remainder: value - parts[index] }))
    .sort((a, b) => b.remainder - a.remainder)
    .forEach(({ index }) => {
      if (left-- > 0) parts[index]++;
    });
  return parts;
}

/** A repeatable number from 0 to 1 for a piece of text, so the sample data and ranges never flicker. */
export function seededRandom(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 4294967296;
}
