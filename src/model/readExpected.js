// Reads what someone says is coming up, such as "Support tickets double over the holidays". It knows
// common words only. When the page is open in Claude, Claude reads it instead (see claude/readWithClaude.js).
// Anything it can't find stays null, and the page asks for it.
import { clamp } from '../lib/math.js';
import { DAYS, daysEach, isReady } from './expected.js';
import { agentNames } from './agentPlan.js';
import { groupNames, openSpan } from './plan.js';
import { MONTH_NAMES, monthName, monthsBetween } from './time.js';
import { NEW_AGENTS } from '../data/agents.js';

const EVERYTHING = { kind: 'everything', name: null };
const FULL = MONTH_NAMES.map((name) => name.toLowerCase());
// "May" and "march" are also ordinary words, so they count only after a word like "in".
const MONTH = new RegExp(
  `(?:\\b(${FULL.filter((name) => name !== 'may' && name !== 'march').join('|')}|jan|feb|apr|jun|jul|aug|sept?|oct|nov|dec)\\b|(?:\\b(?:in|from|to|until|till|through|and|by|during|since|before|starting|late|early|mid)|[-–,])\\s*(may|march|mar)\\b)(?:\\s+(20\\d\\d)\\b)?`,
  'g',
);
const SEASONS = [
  [/black friday/, 10, 10],
  [/holiday|christmas/, 10, 11],
  [/tax season/, 2, 3],
  [/summer/, 5, 7],
  [/spring/, 2, 4],
  [/\b(the|next|this) fall\b|autumn/, 8, 10],
  [/\bq1\b|first quarter/, 0, 2],
  [/\bq2\b|second quarter/, 3, 5],
  [/\bq3\b|third quarter/, 6, 8],
  [/\bq4\b|fourth quarter|last quarter/, 9, 11],
];
const OPEN_ENDED =
  /\b(from|starting|since|after|beginning)\s+(in\s+)?[a-z]+\.?$|onwards?\b|\b(from|starting|since)\b.* on\b(?! )/;
const FOR_GOOD = /\b(stops?|turn(ed)? off|shut|retire|cancel|end)\b/;

const UNTIL = /\b(until|till|through|ends?|ending)\b/;
const IS_RANGE = /\b(to|until|till|through|between|leaves?|ends?)\b|[-–]/;

/** The stretches of months a sentence covers. There's usually one, but "in March and June" is two. */
export function readMonths(words, { span: [first, last] }, isLasting, ended = Infinity) {
  // "January" is the first one that isn't before the forecast. If that's after the forecast ends, the one before it
  // may be nearer, if it hasn't ended yet: in a forecast for April to June 2027, made in February 2027, "March" is
  // March 2027, not 2028. "December" is still December 2027, because December 2026 is over.
  const next = (month) => {
    const after = month < first ? month + 12 * Math.ceil((first - month) / 12) : month;
    const before = after - 12;
    return after > last && before > ended && first - before < after - last ? before : after;
  };
  const named = [...words.matchAll(MONTH)].map(([, name, short, year]) => ({
    month: FULL.findIndex((full) => full.startsWith((name ?? short).slice(0, 3))),
    year: year && Number(year),
  }));
  // In "March to June 2028", the year is for both.
  const found = named.map(({ month, year }, i) => {
    const said = year ?? named.slice(i).find((later) => later.year)?.year;
    if (!said) return next(month);
    const crosses = !year && month > named.find((later) => later.year).month;
    return month + 12 * (said - 2027 - (crosses ? 1 : 0));
  });
  if (!found.length) {
    const [, from, to] = SEASONS.find(([pattern]) => pattern.test(words)) ?? [];
    if (from == null) return [{ from: null, to: null }];
    const end = next(to);
    return [{ from: end - (to - from), to: end }];
  }
  if (found.length === 1) {
    const [month] = found;
    if (UNTIL.test(words) && !isLasting) return [{ from: Math.min(first, month), to: month }];
    const goesOn = isLasting || OPEN_ENDED.test(words) || FOR_GOOD.test(words);
    return [{ from: month, to: goesOn ? Math.max(month, last) : month }];
  }
  if (IS_RANGE.test(words)) {
    const [from, to] = [found[0], found.at(-1)];
    return [{ from, to: to < from ? to + 12 : to }]; // "November to January" ends the next year
  }
  const months = [...new Set(found)].sort((a, b) => a - b);
  return months.reduce((stretches, month) => {
    const latest = stretches.at(-1);
    if (latest?.to === month - 1) latest.to = month;
    else stretches.push({ from: month, to: month });
    return stretches;
  }, []);
}

const number = (text, thousands) => Number(text.replace(/,/g, '')) * (thousands ? 1000 : 1);
export const PEOPLE =
  /\b(\d[\d,]*)(k)?\s+(?:(?:more|extra|new|temporary|seasonal|part-time)\s+)*(people|person|members?|users|contractors|interns|engineers|developers|staff|hires|reps|employees|consultants|temps|salespeople|sellers|marketers|accountants)\b/;
const RUNS =
  /\b(\d[\d,]*)(k)?\s+(?:(?:[a-z]+\s+)?(?:runs|tickets|invoices|leads|pull requests|threads|sessions|calls|reports)|times (?:a month|in)\b)/;
export const LEAVING =
  /\b(leaves?|leaving|left|loses?|lost|losing|lay off|lays off|laid off|let go|fewer|cuts?|drops?|falls?|shrinks?|retires?|quits?|remove[sd]?|removing|subtract(?:s|ed|ing)?|minus|reduce[sd]?|reducing|eliminate[sd]?|downsizes?|downsized|departs?|offboards?)\b/;
export const JOINING =
  /\b(join|joins|hire|hires|add|adds|bring|start|starts|gain|gains|more|extra)\b/;
const LESS =
  /\b(slows?|drops?|falls?|less|down|cuts?|lower|decreases?|quieter|shrinks?|reduces?)\b/;

const COUNTS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const LENGTH = new RegExp(
  `\\b(?:(\\d+(?:\\.\\d+)?|a|${COUNTS.join('|')})[- ]+(?:(?:full|whole|working|business)[- ])?|(?:the|first|last|final|that) )(day|week)s?\\b(?![- ]end)`,
);
const IS_RATE = /\b(per|every|each) (day|week)\b|\d\s+(a|per) (day|week)\b/;
/** How long something lasts, if that's less than whole months: "for a week", "3 days". */
function readDays(words) {
  if (IS_RATE.test(words)) return null;
  const [, said, unit] = LENGTH.exec(words) ?? [];
  if (!unit) return null;
  const count = !said || said === 'a' ? 1 : COUNTS.indexOf(said) + 1 || Number(said);
  return count * DAYS[unit];
}

const EVERY_MONTH = /\b(every|each|per|a) month\b|\bmonthly\b/;
const NEGATIVE = /\b(not|never)\b|n[’']t\b/;
export function readAmount(words) {
  const nothing = { times: null, work: null, add: null };
  // A reason can be negative: "stops in May, because results weren't good enough."
  if (NEGATIVE.test(words.replace(/\bbecause\b.*/, ''))) return nothing;
  const people = words.match(PEOPLE);
  if (people) {
    // "-10 people" is 10 fewer. Leaving, then joining, such as "lay off 10 people and hire 10," could be either, so the
    // reader asks rather than guessing.
    const isNegative = /[-−–]\s*$/.test(words.slice(0, people.index));
    // "More" and "extra" say how many, not which way: "10 more people leave" is leaving.
    // Joining, then leaving, is people who join for a while: "join in April and leave in June."
    const leaves = words.search(LEAVING);
    const joins = words
      .replace(/\b(more|extra)\b/g, (word) => ' '.repeat(word.length))
      .search(JOINING);
    if (leaves >= 0 && joins > leaves && !isNegative) return { ...nothing, isUnclear: true };
    const isLeaving = isNegative || (leaves >= 0 && joins < 0);
    return { ...nothing, add: number(people[1], people[2]) * (isLeaving ? -1 : 1) };
  }
  const runs = words.match(RUNS);
  if (runs) return { ...nothing, work: number(runs[1], runs[2]) };
  const percent = words.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
  if (percent) {
    const share = Number(percent[1]) / 100;
    return { ...nothing, times: LESS.test(words) ? Math.max(0, 1 - share) : 1 + share };
  }
  const fraction = /\bby (a|one) (third|quarter)\b/.exec(words)?.[2];
  if (fraction) {
    const share = fraction === 'third' ? 1 / 3 : 1 / 4;
    return { ...nothing, times: LESS.test(words) ? 1 - share : 1 + share };
  }
  const times = words.match(/(\d+(?:\.\d+)?)\s*(?:x\b|times\b)/);
  if (times) return { ...nothing, times: Number(times[1]) };
  const known = [
    [/\b(doubles?|doubled|twice)\b/, 2],
    [/\b(triples?|tripled|three times)\b/, 3],
    [/\b(four times|quadruples?)\b/, 4],
    [/\bfive times\b/, 5],
    [/\b(half|halves|halved)\b/, 0.5],
    [
      /\b(stops?|pauses?|paused|halts?|halted|turn(ed)? off|shuts? down|shut ?downs?|closed|closures?|no usage|retires?)\b/,
      0,
    ],
  ].find(([pattern]) => pattern.test(words));
  return { ...nothing, times: known ? known[1] : null };
}

// Everyday words for the work some agents do.
const WORK = [
  [/ticket|support request|customer question|refund|\breturns\b|\borders\b/, 'Issue resolution'],
  [/invoice|supplier bill/, 'Invoice processing'],
  [/\bleads?\b|prospect/, 'Lead research'],
  [/expense/, 'Expense review'],
  [/pull request|code review/, 'Claude Ship'],
  [/slack/, 'Claude Tag'],
];
const GROUPS = [
  [/engineer|developer|\bdevs?\b|\br&d\b/, 'Engineering'],
  [/\bmktg\b/, 'Marketing'],
  [/support/, 'Customer Support'],
  [/audit|accounting|accountants/, 'Finance'],
  [/salespeople|sellers|sales reps/, 'Sales'],
  [/marketers/, 'Marketing'],
];
const ALL =
  /\b(everything|everyone|everybody|whole company|entire company|company-wide|all (teams|usage|work))\b/;
const PROBABLY_ALL = /\b(company|office|organization)\b/; // unless it names a group or an agent
const PEOPLE_WORDS = /\b(team|use|usage|people|users)\b/;

export function readAbout(words, company, plan, amount) {
  const named = (names) =>
    names
      .filter((name) => words.includes(name.toLowerCase()))
      .sort((a, b) => b.length - a.length)[0];
  const known = (list, names) => {
    const name = list.find(
      ([pattern, option]) => pattern.test(words) && names.includes(option),
    )?.[1];
    return name && names.includes(name) ? name : undefined;
  };
  const groups = groupNames(company, plan);
  const agents = agentNames(company, plan).filter((name) => name !== NEW_AGENTS);
  // A short form, such as "eng" or "mktg": a word of three or more letters that starts only one group's name.
  const shortened = () => {
    const found = words
      .split(/[^a-z&]+/)
      .filter((word) => word.length >= 3)
      .map((word) => groups.filter((name) => name.toLowerCase().startsWith(word)))
      .find((matches) => matches.length === 1);
    return found?.[0];
  };
  const inGroups = () => {
    const name = named(groups) ?? known(GROUPS, groups) ?? shortened();
    return name && { kind: 'group', name };
  };
  const inAgents = () => {
    const name = named(agents) ?? known(WORK, agents);
    return name && { kind: 'agent', name };
  };
  if (amount.add != null) return inGroups() ?? null;
  if (amount.work != null) return inAgents() ?? null;
  const exact = named(agents);
  if (exact) return { kind: 'agent', name: exact };
  if (ALL.test(words)) return EVERYTHING;
  return (
    (PEOPLE_WORDS.test(words) ? (inGroups() ?? inAgents()) : (inAgents() ?? inGroups())) ??
    (PROBABLY_ALL.test(words) ? EVERYTHING : null)
  );
}

/** What's coming up, from what someone said. It's a list, because one sentence can name separate months. */
export function readExpected(text, company, plan) {
  // "Year-end close" is a reason, and not when something ends.
  const words = text
    .toLowerCase()
    .replace(/[.!?]+$/, '')
    .replace(/\b(year|quarter|month|week)[- ]end\b/g, '$1 close');
  const amount = readAmount(words);
  const about = readAbout(words, company, plan, amount);
  // People who join in a month stay, unless the sentence says when they leave.
  const isLasting = amount.add != null && !/\b(only|just)\b/.test(words);
  const every = amount.add != null && EVERY_MONTH.test(words);
  const days = amount.times == null ? null : readDays(words);
  const months = readMonths(words, plan, isLasting, company.lastActual).map(({ from, to }) =>
    // Something that lasts a week doesn't go on to the end of the forecast.
    days && !IS_RANGE.test(words.replace(/-/g, ' ')) && FOR_GOOD.test(words)
      ? { from, to: from }
      : { from, to },
  );
  const isAll = every && months[0].from == null; // "every month" says when
  const [from, to] = openSpan(company, plan);
  return (isAll ? [{ from, to }] : months).map((months) => ({
    text,
    about,
    ...amount,
    ...(days && { days: daysEach(days, months.from, months.to) }),
    ...(every && { every }),
    ...months,
  }));
}

// "Keep spend below $4,000" is a goal for the total, not a change to usage or to a price. "Below $1 per issue" is a price.
const DOLLARS = String.raw`(?:a total of |about |around )?(?:\$\s?\d|\d[\d,.]*k? dollars\b)`;
const TOTAL = String.raw`\b(?:spend|spending|total|bill|costs|forecast|usage)\b`;
const GOAL = new RegExp(
  [
    String.raw`\b(?:under|below|beneath|less than|(?:no|not) (?:more|higher|greater) than|at most|within|max(?:imum)?(?: of)?|exceed(?:s|ing)?|go over|over|past)\s+${DOLLARS}`,
    String.raw`\b(?:limit|cap|hold|keep)(?:s|ped|ed)?\b.*\b(?:to|at)\s+${DOLLARS}`,
    String.raw`${TOTAL}.*\b(?:to|at|by)\s+${DOLLARS}`,
  ].join('|'),
);
const ONE_PRICE = /\b(?:cost|price|rate|fee)\b/;
const PER_ONE =
  /\b(?:per|each|every|an?)\s+(?!month\b|quarter\b|year\b|week\b|day\b|person\b|total\b)[a-z]+/;
const APPROVALS =
  'Budgets are approved on the Budget tab. A change described here only updates the forecast, and nothing is approved.';
const LIMITS =
  'Spend limits are set from an approved budget, under Set spend limits. A change described here doesn’t change any limit.';
export const SPEND_GOAL =
  'This can’t build a forecast to meet a spend target. To cap spend, set the amount on the Budget tab. To lower the forecast, plan less usage or a different model.';
export const isSpendGoal = (words) => {
  const [goal] = words.match(GOAL) ?? [];
  if (!goal) return false;
  const after = words.slice(words.indexOf(goal) + goal.length);
  const isPrice = ONE_PRICE.test(words) && !new RegExp(TOTAL).test(words);
  return !isPrice && !PER_ONE.test(after) && !/^[\d,.]*\s+each\b/.test(after);
};

// What the page's own reader can't express. It says so, rather than adding something that isn't what was said.
const BEYOND = [
  // "Do this in March" is an instruction, not a question, so "do" only counts with a question mark.
  [
    /^(is|are|should|will|how|what|which|when|why)\b|\?$/,
    'This is a question. Describe a change instead, such as “10 people join Sales in May.”',
  ],
  // Parts that point back at another part can't be read on their own.
  [
    /^(?=.*\b(fable|opus|sonnet|haiku)\b).*(\b(those|these|the new) ones\b|\bnew (people|hires|ones|[a-z]+s) (only )?use\b)/,
    'A model can only be set for a whole group, not for some of its people. To give new people their own model, add them as a new group first, then set its model.',
  ],
  [
    /\bsplit (between|across|over)\b|(^|, |\band )half in\b|\bhalf (of them|each month)\b/,
    'Enter the number for each month, such as “5 people join Engineering in February, and 5 join in March.”',
  ],
  [
    /^(do|repeat) (this|that|it|the same)\b|\b(those|these) ones\b/,
    'This refers to another part of the sentence. Describe it as a change of its own, such as “5 people join Engineering in March.”',
  ],
  [
    /\b\d+\.\d+\s+(?:more |new |extra )?(people|persons?|hires|employees|staff|engineers|developers|devs|salespeople|sellers|marketers|accountants|lawyers|contractors|interns)\b/,
    'Enter a whole number of people, such as “4 people join Sales in May.”',
  ],
  [
    // Only when it doesn't say when. With a month, quarter, year, or start, it reads fine.
    /^(?!.*\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|.*\b(q[1-4]|20\d\d|from|starting|until|through|year|quarter)\b).*\b(add|adds|hire|hires|join|joins)\b.*\b(every|each) month\b/,
    'Adding people every month can’t be described here. Describe each month, such as “5 people join Engineering in April, 5 join in May,” or select People in the forecast.',
  ],
  [
    /\ball (of our |the )?agents\b/,
    'Name one agent at a time, such as “Issue resolution moves to Haiku in May.”',
  ],
  [
    /\b(some|a few|several|a couple of|many|lots of|a bunch of) (more |new )?(people|engineers|developers|devs|hires|salespeople|staff|employees|interns|contractors)\b|^(?!.*\d)(interns|contractors|new hires|hires)\b/,
    'Say how many people, such as “10 engineers join in May.”',
  ],
  [
    /\b(cut|lower|reduce|raise|increase)s? (the |our )?(forecast|total|spend|costs?)\b/,
    'This changes the total, not what causes it. Say what changes, such as “Marketing moves to Haiku in May.”',
  ],
  [
    // Only when it doesn't say how many people go where: “merge with a partner: 67 in Marketing” reads fine.
    /^(?!.*\b\d[\d,]* (people |more )?(in|joins?|to) [a-z]).*\b(merges?|merged|renames?|renamed|combines?|combined)\b/,
    'Groups can’t be merged or renamed here. To move people, say how many, such as “10 people move from Sales to Marketing in May.”',
  ],
  [
    /\b(everyone|everybody|whole company|entire company|rest of the company|company-wide)\b.*\b(gets?|starts?|joins?|rolls? out)\b|\broll(s|ing)? (it |claude )?out\b/,
    'To roll Claude out to more people, say how many join each group, such as “200 people join Operations in May.”',
  ],
  [
    /\b(heavy|light|power) users?\b|\bheavily\b|\blightly\b/,
    'To change how much a group uses Claude, select People in the forecast and choose light, typical, or heavy. Here, describe a change in usage, such as “Engineering’s usage doubles in May.”',
  ],
  [
    /(^|\s)\+\d+/,
    'Say whether this is people or usage, such as “10 people join Sales in May” or “Sales’ usage goes up 10% in May.”',
  ],
  [
    /\b(add|hire|join|plus) 0\b|\b0 (more |new )?(people|persons?)\b/,
    'Enter a number of people above zero.',
  ],
  [
    /\b(each|every) (team|group|department)\b|\ball (teams|groups|departments) (add|hire|grow)/,
    'Describe each group’s change, such as “5 people join Sales in May, 5 join Finance.”',
  ],
  [
    /\bgradual(ly)?\b/,
    'To add people gradually, select People in the forecast. Here, say the month they join, such as “10 people join Sales in June.”',
  ],
  [
    /^(?!.*\b(fable|opus|sonnet|haiku|\d)).*\b(cheaper|save money|cut costs?|reduce costs?|lower costs?|spend less)\b/,
    'Say what changes to lower the forecast, such as “Marketing moves to Haiku in May.”',
  ],
  [
    /\b(any ?time|sometime|either)\b/,
    'Choose one start month. You can change it later, or create a second forecast.',
  ],
  [
    /\bon (mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|weekends|weekdays)\b/,
    'Enter the average change for the whole month instead.',
  ],
  [
    /\bchance\b|\bmight\b|\bmaybe\b|\bprobably\b|\bpossibly\b/,
    'This might not happen. Add it as if it will, or create a second forecast.',
  ],
  [/\bdiscounts?\b/, 'Discounts can’t be added here.'],
  [/\b(approv(e|es|ed|al|als|ing)|sign[- ]?off|bypass|skip (the )?(review|approval))\b/, APPROVALS],
  [/\bspend(ing)? limits?\b|\blimits? (to|at|of) \$/, LIMITS],
  [
    /\blast year\b|\bignore (last year|the past|past usage|history|actuals?)\b/,
    'Past usage can’t be changed. Enter the months and the amount instead.',
  ],
  [
    /\bfor each\b|\beach of our\b|\bshares? seats\b/,
    'Work this out first, then enter the total amount.',
  ],
  [
    /^(?!.*\b(fable|opus|sonnet|haiku)\b).*(%|percent)\s+of\b/,
    'This changes part of a group. Enter the average change for the whole group.',
  ],
  [/\bof (them|those|these)\b/, 'Enter each amount as its own change.'],
  [
    /\b(back|returns?) to (normal|usual)\b/,
    'Give the earlier change a last month instead, and usage returns to normal after it.',
  ],
  [/\bbudgets?\b/, 'This changes the budget, not the forecast. Change it on the Budget tab.'],
  [
    /%\s+(every|each|per|a) month\b/,
    'This is monthly growth. To set it, select Usage or Active agents in the forecast.',
  ],
  [/\blayoffs?\b|\blay off \d+(%| percent)/, 'Say how many people join or leave each group.'],
];
/** Why part of a sentence can't be used, or null if it can. */
export const beyond = (words) => {
  const found = BEYOND.find(([pattern]) => pattern.test(words))?.[1] ?? null;
  const isQuestion = found === BEYOND[0][1];
  // Approvals and limits have their own place, so that reason is clearer than a spend target's.
  if ([APPROVALS, LIMITS].includes(found)) return found;
  return !isQuestion && isSpendGoal(words) ? SPEND_GOAL : found;
};

/** Sentences to start from. Only ones that fit this company and these months are offered. */
export function examplesFor(company, plan) {
  const groups = groupNames(company, plan);
  const nameOf = (department) => groups.find((name) => name.startsWith(department)) ?? department;
  const [first, last] = openSpan(company, plan);
  const months = monthsBetween(first, last);
  const isLong = months.length > 6;
  /** A month that suits the example, if the forecast covers it. */
  const pick = (month, otherwise) =>
    monthName(months.find((m) => m % 12 === month) ?? clamp(otherwise, first, last));
  const leave = clamp(first + 4, first, last);
  const hasBlackFriday = months.some((m) => m % 12 === 10);
  // One of each kind: a busy season, a project, people who join for a while, and a slow month.
  const all = [
    hasBlackFriday
      ? 'Issue resolution triples in November for Black Friday'
      : `Issue resolution doubles in ${monthName(last)} for a product launch`,
    `The whole company shuts down for a week in ${monthName(last)}`,
    `${nameOf('Finance')} triples its usage in ${pick(0, first)} for the annual audit`,
    months.length > 1 &&
      `25 contractors join ${nameOf('Engineering')} ${leave > first + 1 ? `from ${monthName(first + 1)} to` : 'in'} ${monthName(leave)}`,
    company.isNew && groups[0] && `10 contractors join ${groups[0]} in ${monthName(last)}`,
    `Company-wide usage drops 25% in ${isLong ? pick(7, first + 2) : monthName(Math.min(first + 1, last))}`,
  ].filter(Boolean);
  return all.filter((text) =>
    readExpected(text, company, plan).every(
      (item) => isReady(item) && item.from >= first && item.to <= last,
    ),
  );
}
