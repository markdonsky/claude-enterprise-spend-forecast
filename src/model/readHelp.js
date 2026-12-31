// Help for the change reader: everyday wording it should understand, months it can't use, and one quick
// question when a sentence could mean two things or leaves one piece out. The reader itself is readChanges.js.
import { forecast } from './forecast.js';
import { groupNames, openSpan } from './plan.js';
import { isComplete, newGroupOf } from './planned.js';
import { usersToday } from './people.js';
import { MONTH_NAMES, monthLabel, monthName, rangeLabel, totalFor } from './time.js';

const NUMBERS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100,
};

/** How far apart two words are, counting a swap of two letters as one step. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/**
 * Everyday wording, rewritten into what the reader understands: { text, assumed }. `assumed` lists anything it
 * had to guess, such as a misspelled group, so the page can say so.
 */
export function everyday(text, company, plan) {
  const assumed = [];
  const today = company.lastActual ?? openSpan(company, plan)[0] - 1;
  let said = text
    .replace(/\ba dozen\b/gi, '12')
    .replace(/\ba hundred\b/gi, '100')
    .replace(
      new RegExp(`\\b(${Object.keys(NUMBERS).join('|')})\\b(?= (more |new |extra )?[a-z])`, 'gi'),
      (word) => String(NUMBERS[word.toLowerCase()]),
    )
    .replace(/\bppl\b|\bfolks\b/gi, 'people')
    .replace(/\bnext month\b/gi, () => `in ${monthLabel(today + 1)}`)
    .replace(/\bin (\d+) months\b/gi, (_, n) => `in ${monthLabel(today + Number(n))}`)
    .replace(
      /\b(?:by )?(?:the )?end of (?:the )?year\b/gi,
      () => `in ${monthLabel(11 + 12 * Math.floor(Math.max(today + 1, 0) / 12))}`,
    )
    // "for May and June" is a stretch of time, not two separate months.
    .replace(/\bfor ([A-Z][a-z]+) and ([A-Z][a-z]+)\b/gi, (all, a, b) =>
      [a, b].every((m) =>
        MONTH_NAMES.some((full) => full.toLowerCase().startsWith(m.toLowerCase().slice(0, 3))),
      )
        ? `from ${a} to ${b}`
        : all,
    );
  // A misspelled group name, one letter off: "Saels" is Sales.
  const names = groupNames(company, plan);
  said = said.replace(/\b[A-Za-z]{5,}\b/g, (word) => {
    const lower = word.toLowerCase();
    if (names.some((name) => name.toLowerCase().split(' ').includes(lower))) return word;
    const match = names.find(
      (name) =>
        name.toLowerCase()[0] === lower[0] &&
        distance(name.toLowerCase().split(' ')[0], lower) === 1,
    );
    if (!match) return word;
    assumed.push(`Read “${word}” as ${match}.`);
    return match;
  });
  return { text: said, assumed };
}

/** Departments people name, and what they call the people in them. */
const DEPARTMENTS = [
  ['Sales', /\bsales\b|salespeople|sellers|sales reps/],
  ['Engineering', /\bengineer(ing|s)?\b|developers?|\bdevs?\b/],
  ['Marketing', /\bmarketing\b|marketers|\bmktg\b/],
  ['Finance', /\bfinance\b|accountants|accounting/],
  ['Legal', /\blegal\b|lawyers|attorneys/],
  ['Customer Support', /\bsupport\b/],
  ['Operations', /\boperations\b|\bops\b/],
  ['HR', /\bhr\b|human resources|recruit(ing|ers)/],
  ['Product', /\bproduct (team|managers?)\b|\bpms\b/],
  ['Design', /\bdesign(ers?)?\b/],
];

/** “a” or “an,” for a group's name. */
export const article = (name) => (/^[AEIOU]/i.test(name) ? 'an' : 'a');

/** A department the sentence names that this forecast doesn't have as a group, such as Sales. */
export function missingGroup(text, company, plan) {
  const words = text.toLowerCase();
  const names = groupNames(company, plan).map((name) => name.toLowerCase());
  // A group counts if its name is the department's or one of its words for people, as Developers is.
  const found = DEPARTMENTS.find(
    ([name, pattern]) =>
      pattern.test(words) &&
      !names.some((have) => have.startsWith(name.toLowerCase().slice(0, 5)) || pattern.test(have)),
  );
  return found?.[0] ?? null;
}

/**
 * The examples in a message, such as “10 people join Sales in May,” with this forecast's own groups and months,
 * so every example works here.
 */
export function fitExamples(message, company, plan) {
  if (!message) return message;
  const groups = groupNames(company, plan);
  const [first, last] = openSpan(company, plan);
  const months = Array.from({ length: last - first + 1 }, (_, i) => monthName(first + i));
  const known = DEPARTMENTS.map(([name]) => name).filter((name) => !groups.includes(name));
  // Only the examples, after “such as” or “or,” never a quote of what someone typed.
  return message.replace(/(?<=\b(?:such as|or|For example,) )“[^”]*”/g, (example) => {
    let g = 0;
    let m = 0;
    return example
      .replace(new RegExp(`\\b(${known.join('|')})(’s|’)?`, 'g'), (_, name, owns) => {
        const group = groups[g++ % groups.length];
        return owns ? `${group}${group.endsWith('s') ? '’' : '’s'}` : group;
      })
      .replace(new RegExp(`\\b(${MONTH_NAMES.join('|')})\\b`, 'g'), (month) =>
        months.includes(month) ? month : months[Math.min(m++, months.length - 1)],
      );
  });
}

/** A new group named in the sentence, such as “a new team called Data Science.” */
export function newGroupName(text) {
  const found =
    /\bnew (?:group|team|department)(?: called| named)? ([A-Z][\w&]*(?: [A-Z][\w&]*)*)/.exec(
      text,
    ) ??
    /\b(?:a |an )?new ([A-Z][\w&]*(?: [A-Z][\w&]*)*) (?:group|team|department)\b/.exec(text) ??
    /\bcreate (?:a |an )?([A-Z][\w&]*(?: [A-Z][\w&]*)*) (?:group|team|department)\b/i.exec(text);
  return found?.[1] ?? null;
}

/** Gives people who join a new, named group that group, instead of leaving it to be chosen. */
export const withNewGroup = (items, name) =>
  name
    ? items.map((item) =>
        item.add > 0 && !item.about ? { ...item, newGroup: { ...newGroupOf(), name } } : item,
      )
    : items;

/** Changes in months this forecast can't use, which it says rather than adding: { items, problems }. */
export function outsideForecast(items, company, plan) {
  const [first, last] = openSpan(company, plan);
  const span = rangeLabel(first, last);
  const problems = [];
  // A change that starts earlier but runs into the forecast counts from the forecast's first month, such as
  // tickets for Q1 in a forecast that starts in February. People who joined earlier are already counted.
  const trimmed = items.map((item) =>
    item.from != null &&
    item.from < first &&
    (item.to ?? item.from) >= first &&
    (item.add == null || item.to < last)
      ? { ...item, from: first }
      : item,
  );
  const kept = trimmed.filter((item) => {
    if (item.from == null) return true;
    if (item.from > last) {
      problems.push(
        `${monthLabel(item.from)} is after this forecast ends. It covers ${span}, so “${item.text}” isn’t included.`,
      );
      return false;
    }
    if (item.from < first) {
      problems.push(
        `${monthLabel(item.from)} ${item.from <= (company.lastActual ?? first - 1) ? 'has already happened' : 'is before this forecast starts'}. This forecast covers ${span}, so “${item.text}” isn’t included.`,
      );
      return false;
    }
    return true;
  });
  return { items: kept, problems };
}

/** People's names for a group, such as "engineers" for Engineering. */
const EVERYONE_ELSE = 'Everyone else';
const PEOPLE_OF =
  /\b(engineers|developers|devs|salespeople|sellers|marketers|accountants|lawyers|people|staff|employees|headcount|head count)\b/;
const HEADCOUNT = /\b(headcount|head count|team size|number of people|staff|employees)\b/;

/**
 * One quick question, when a change could mean two things or leaves out one piece:
 * { question, choices: [{ label, items }] }, or null. Every choice is complete, so picking one goes straight to
 * the review card.
 */
export function questionFor(text, items, company, plan) {
  const words = text.toLowerCase();
  const [first, last] = openSpan(company, plan);
  const months = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  if (items.length !== 1) return null;
  const [item] = items;
  const group = item.about?.kind === 'group' ? item.about.name : null;

  // "Double the engineers": more people, or more usage?
  if (group && item.times != null && item.times > 1 && item.add == null && PEOPLE_OF.test(words)) {
    const users = usersToday(company, plan, group);
    const extra = Math.round(users * (item.times - 1));
    const people = { ...item, times: null, add: extra, to: Math.max(item.to ?? last, last) };
    if (HEADCOUNT.test(words)) return { reading: [people] };
    return {
      question: `Did you mean more people in ${group}, or more usage?`,
      choices: [
        { label: `${extra} more people`, items: [people] },
        { label: `${Math.round((item.times - 1) * 100)}% more usage`, items: [item] },
      ].map((choice) => ({
        ...choice,
        items: choice.items.map((one) => withMonth(one, first, last)),
      })),
    };
  }
  // "Sales grows by 10": 10 people, or 10% more usage?
  const [, bare] =
    /\b(?:grows?|increases?|goes up|rises?) by (\d+)\b(?!\s*(?:%|percent|people|person))/.exec(
      words,
    ) ?? [];
  if (group && bare) {
    const n = Number(bare);
    const base = { ...item, work: null };
    return {
      question: `Does ${group} grow by ${n} people, or by ${n}%?`,
      choices: [
        { label: `${n} people join`, items: [{ ...base, times: null, add: n, to: last }] },
        { label: `${n}% more usage`, items: [{ ...base, add: null, times: 1 + n / 100 }] },
      ].map((choice) => ({
        ...choice,
        items: choice.items.map((one) => withMonth(one, first, last)),
      })),
    };
  }
  // People with no group: which one? If they named one this forecast doesn't have, say so, and offer it.
  if (item.add != null && !item.about && !item.newGroup) {
    const names = groupNames(company, plan).slice(0, 8);
    const missing = missingGroup(text, company, plan);
    const who = Math.abs(item.add) === 1 ? 'this person' : `these ${Math.abs(item.add)} people`;
    const placed = withMonth(item, first, last);
    return {
      question: missing
        ? `This forecast doesn’t have ${article(missing)} ${missing} group. Where should ${who} go?`
        : `Which group ${Math.abs(item.add) === 1 ? 'is this person' : `are these ${Math.abs(item.add)} people`} ${item.add < 0 ? 'leaving' : 'joining'}?`,
      choices: [
        ...names
          .toSorted((a, b) => (b === EVERYONE_ELSE) - (a === EVERYONE_ELSE))
          .map((name) => ({ label: name, items: [{ ...placed, about: { kind: 'group', name } }] })),
        ...(missing && item.add > 0
          ? [
              {
                label: `New group: ${missing}`,
                items: [{ ...placed, newGroup: { ...newGroupOf(), name: missing } }],
              },
            ]
          : []),
      ],
    };
  }
  // Everything but the month: which one?
  if (item.from == null && (item.add != null || item.times != null)) {
    const isLasting = item.add != null;
    return {
      question: isLasting ? 'Which month does this start?' : 'Which month is this for?',
      choices: [
        ...(isLasting
          ? []
          : [{ label: 'Every month', items: [{ ...item, from: first, to: last }] }]),
        ...months.map((month) => ({
          label: monthName(month),
          items: [{ ...item, from: month, to: isLasting ? last : month }],
        })),
      ],
    };
  }
  return null;
}
const withMonth = (item, first, last) =>
  item.from != null ? item : { ...item, from: first, to: item.add != null ? last : first };

/** Only the choices that make a complete change. */
export const completeChoices = (question, company, plan) =>
  question?.choices
    ? {
        ...question,
        choices: question.choices.filter(({ items }) =>
          items.every((item) => isComplete(company, plan, item)),
        ),
      }
    : question;

/** What some changes would add to the forecast's months: { before, after, change }. */
export function effectOf(company, plan, items) {
  const [first, last] = plan.span;
  const weights = (list) => list.map((_, month) => (month >= first && month <= last ? 1 : 0));
  const total = (p) => {
    const monthly = forecast(company, p).total;
    return totalFor(monthly, weights(monthly));
  };
  const before = total(plan);
  const after = total({ ...plan, expected: [...(plan.expected ?? []), ...items] });
  return { before, after, change: after - before };
}
