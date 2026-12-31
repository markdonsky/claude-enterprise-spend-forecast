// Reads one or more changes from what someone typed, such as "10 engineers join in April, and Issue resolution
// moves to Haiku in May." It splits the sentence into parts, reads each one, and says which parts it can't use,
// so nothing is dropped silently. Inside Claude, Claude reads it instead (see claude/readWithClaude.js).
import { NEW_AGENTS } from '../data/agents.js';
import { roundCents } from '../lib/math.js';
import { MODELS } from './constants.js';
import { agentCost, agentInfo, agentNames } from './agentPlan.js';
import { groupNames, openSpan } from './plan.js';
import { sharesOf } from './mix.js';
import { agentTypes, typicalTasks } from './planned.js';
import {
  beyond,
  examplesFor as usageExamples,
  readAbout,
  readAmount,
  readExpected,
  readMonths,
  PEOPLE,
} from './readExpected.js';
import { EVERYONE } from './constants.js';
import { monthName } from './time.js';
import { usersInMonth } from './people.js';
import { count } from '../lib/format.js';
import {
  completeChoices,
  everyday,
  article,
  fitExamples,
  missingGroup,
  newGroupName,
  outsideForecast,
  questionFor,
  withNewGroup,
} from './readHelp.js';

const modelAt = (word) => MODELS.findIndex(({ short }) => short.toLowerCase() === word);
// Everything but these says how much changes.
const AMOUNT_KEYS = /^(?!(text|about|from|to|every|isWhole|endsSentence)$)/;
const MODEL = /\b(fable|opus|sonnet|haiku)\b/g;
const COST = /\$\s?\d|\b(costs?|pric(?:e|es|ey|ing))\b/;
const IS_PRICE = /\b(costs?|pric(?:e|es|ey|ing)|rates?|fees?|pays?|per|each)\b/;
const NEW_AGENT =
  /\bpilot\b|\bnew\b.*\bagents?\b|\b(launch|start|add|deploy|pilot|plan|introduce|roll(?:ing)? out)\w*\b.*\bagents?\b|\bagents?\b.*\b(starts?|launch(?:es)?|goes live|ramps? up)\b/;
// "Release notes starts in May (500 runs at $2)" is an agent, even without the word.
const STARTS = /^([a-z][a-z' -]{2,30}?) starts? in\b.*(?:\bruns\b|\$)/;
const COUNTS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const RAMP_UP = new RegExp(`\\bover (\\d+|${COUNTS.join('|')}) months\\b`);
const SEVERAL = new RegExp(
  `\\b(no|\\d+|${COUNTS.join('|')}|several|some)\\s+(?:more\\s+)?(?:new\\s+)?(?:[a-z]+\\s+)?agents\\b`,
);
const TASKS =
  /\b(\d[\d,]*)(k)?\s+(?:[a-z]+\s+){1,3}?(?:(?:a|per|each|every)\s+month\b|(?=at\s+\$))/;
const EACH = /(?:at|costs?|for)\s+\$\s?(\d[\d,]*(?:\.\d+)?)/;
const TYPES = [
  [/invoice/, 'Invoice processing'],
  [/\bleads?\b|prospect/, 'Lead research'],
  [/campaign/, 'Campaign reports'],
  [/outreach|contacts? customers/, 'Customer outreach'],
  [/contract/, 'Contract review'],
  [/\bdata\b/, 'Data analysis'],
  [/support|ticket|\bissues?\b/, 'Issue resolution'],
  [/slack/, 'Claude Tag'],
  [/pull request|code review/, 'Claude Ship'],
];

const tidy = (text) =>
  text
    .toLowerCase()
    .replace(/[.!]+$/, '')
    .replace(/\b(year|quarter|month|week)[- ]end\b/g, '$1 close');

/** "Rises 60% for a pricing change" is about usage, whatever the reason is. */
const withoutReason = (words) =>
  words
    .replace(/^for [^,]*,\s*/, '')
    .replace(/,?\s*\b(?:because|due to|after|for (?:a|an|the))\b.*$/, '');

/** Names in a sentence. "Customer Support" isn't also "Support". */
function namesIn(words, names) {
  const found = names.filter((name) => words.includes(name.toLowerCase()));
  return found.filter(
    (name) =>
      !found.some((other) => other !== name && other.toLowerCase().includes(name.toLowerCase())),
  );
}
const ownAgents = (company, plan) =>
  agentNames(company, plan).filter((name) => name !== NEW_AGENTS);

/** A new agent's type, if a sentence names one that isn't planned or running yet. */
function newType(words, company, plan) {
  // Another agent like one that's already running needs a name of its own.
  if (namesIn(words, ownAgents(company, plan)).length)
    return /\bnew\b.*\bagents?\b/.test(words) ? 'Other agent' : null;
  const types = agentTypes(company, plan).map(({ name }) => name);
  const [named] = namesIn(words, types);
  if (named) return named;
  if (!NEW_AGENT.test(words) && !STARTS.test(words)) return null;
  const known = TYPES.find(([pattern, name]) => pattern.test(words) && types.includes(name));
  return known?.[1] ?? 'Other agent';
}

/** What someone calls a new agent, such as "Vendor reviews" in "a vendor reviews agent starts in May". */
function agentNameIn(words) {
  const [, before] =
    /\b(?:an?|the|new)\s+(?:new\s+)?((?!new\b)[a-z][a-z' -]{2,30}?)\s+(?:agent|pilot)\b/.exec(
      words,
    ) ??
    STARTS.exec(words) ??
    [];
  return before && `${before[0].toUpperCase()}${before.slice(1)}`;
}

/** Whether part of a sentence says how much something changes, and not only who or when. */
const saysHowMuch = (part, company, plan) => {
  const words = tidy(part);
  if (/^at \$/.test(words)) return false; // the cost of what came before
  return (
    Object.values(readAmount(words)).some((value) => value != null) ||
    words.match(MODEL) != null ||
    /\$\s?\d/.test(words) ||
    newType(words, company, plan) != null ||
    beyond(words) != null
  );
};

/** Splits a sentence between changes. A part with only a name or a date stays with the change it belongs to. */
function splitChanges(text, company, plan) {
  const between = /[;.\n]\s+|,?\s+(?:and|then|while|but|plus)\s+(?:then\s+)?|,\s+/g;
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(between)) {
    parts.push({ from: start, to: match.index });
    start = match.index + match[0].length;
  }
  parts.push({ from: start, to: text.length });
  const changes = [];
  let waiting = null; // names before the first amount, such as "Sales and Finance" in "Sales and Finance double"
  for (const part of parts) {
    const says = saysHowMuch(text.slice(part.from, part.to), company, plan);
    if (says) {
      changes.push({ from: waiting ?? part.from, to: part.to });
      waiting = null;
    } else if (changes.length && waiting == null) changes.at(-1).to = part.to;
    else waiting ??= part.from;
  }
  return changes.length
    ? changes.map(({ from, to }) => ({
        text: text.slice(from, to).trim(),
        endsSentence: /^\s*[.;\n]/.test(text.slice(to)),
      }))
    : [{ text, endsSentence: true }];
}

/** The mix a group would have in some months, which is what a change to it starts from. */
const usualMix = (company, plan, about, months) =>
  sharesOf(company, { ...plan, span: months }, about?.name ?? EVERYONE, 'models');

/** Sets how much of a group's usage is on one model, and shares the rest as it is now. */
function mixWithShare(company, plan, about, model, percent, months) {
  const mix = usualMix(company, plan, about, months);
  const others = 100 - mix[model];
  return mix.map((share, i) =>
    i === model ? percent : others ? (share * (100 - percent)) / others : (100 - percent) / 3,
  );
}

/** Moves some or all of a group's usage to a model, from one other model or from all of them. */
export function mixAfterMove(company, plan, about, { to, from = null, percent = 100, months }) {
  const mix = [...usualMix(company, plan, about, months)];
  let moved = 0;
  mix.forEach((share, i) => {
    if (i === to || (from != null && i !== from)) return;
    moved += (share * percent) / 100;
    mix[i] -= (share * percent) / 100;
  });
  mix[to] += moved;
  return mix;
}

const shareIn = (words) => {
  const percent = /(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(words);
  if (percent) return Math.min(100, Number(percent[1]));
  if (/\bhalf\b/.test(words)) return 50;
  return /\ba third\b/.test(words) ? 100 / 3 : null;
};
const LIMIT = /\b(only(?! in\b)|limit(?:s|ed)?|restrict(?:s|ed)?|cap(?:s|ped)?|at most|up to)\b/;
const WITHOUT =
  /\b(stops?|no longer|can[’']?t|cannot|without|removes?|loses?|blocks?|turn(?:s|ed)? off|no|not)\b[^,]*\b(fable|opus|sonnet|haiku)\b/;

/** { mix } or { access } for people, { model } for an agent, or { problem }. */
function readModels(words, about, company, plan, months) {
  const said = [...words.matchAll(MODEL)].map(([word]) => modelAt(word));
  const isAgent = about?.kind === 'agent';
  const blocked = WITHOUT.exec(words);
  if (blocked && said.length === 1) {
    const access = modelAt(blocked[2]) + 1;
    if (isAgent || access >= MODELS.length)
      return { problem: 'Say which model to use instead, such as “moves to Sonnet.”' };
    return { access };
  }
  const [, from] = /\b(?:from|off|instead of)\s+(fable|opus|sonnet|haiku)\b/.exec(words) ?? [];
  const [, target] = /\b(?:to|onto|use|uses|using)\s+(fable|opus|sonnet|haiku)\b/.exec(words) ?? [];
  // "Half of Sales' Opus usage moves to Haiku" names where it comes from without saying "from".
  const other = target && said.find((model) => model !== modelAt(target));
  const source = from ? modelAt(from) : (other ?? null);
  const to = said.findLast((model) => model !== source);
  if (to == null || new Set(said).size > 2 || (said.length === 2 && source == null))
    return { problem: 'Name one model to move to, such as “moves to Sonnet.”' };
  const percent = shareIn(words);
  if (isAgent)
    return percent != null && percent < 100
      ? { problem: 'An agent uses one model at a time here. Move all of its usage, or none.' }
      : { model: to };
  if (LIMIT.test(words) && source == null && percent == null && to > 0) return { access: to };
  if (percent != null && source == null && /\bfor\b/.test(words))
    return { mix: mixWithShare(company, plan, about, to, percent, months) };
  return {
    mix: mixAfterMove(company, plan, about, { to, from: source, percent: percent ?? 100, months }),
  };
}

/** An agent's new cost, as an amount or compared with now. */
function readCost(words, about, company, plan) {
  if (about?.kind !== 'agent' && !IS_PRICE.test(words))
    return {
      problem:
        'A dollar amount can’t be added on its own. Describe what changes instead, such as “10 people join Sales in May.”',
    };
  if (about?.kind !== 'agent')
    return {
      problem:
        'Prices can’t be changed here. For an agent, name it and its new cost, such as “Issue resolution costs $1.10 per issue.”',
    };
  if (/\b(a|per|each|every) month\b|\bmonthly\b|\d\s?(k|m|thousand|million)\b/.test(words))
    return { problem: 'Enter what each run costs, not the total for a month.' };
  const amount = /\$\s?(\d[\d,]*(?:\.\d+)?)/.exec(words);
  if (amount) return { cost: roundCents(Number(amount[1].replace(/,/g, ''))) };
  const { times } = readAmount(words);
  return times == null
    ? { problem: 'Say what each run will cost, such as “$1.10 per issue.”' }
    : { cost: roundCents(agentCost(company, plan, about.name) * times) };
}

/** The months for a change that usually lasts, such as a model: from the month it names, or all of them. */
function lastingMonths(words, company, plan) {
  const isBrief = /\b(only in|just in|during|just for|only for)\b/.test(words);
  const [first, last] = openSpan(company, plan);
  const [months, ...more] = readMonths(words, plan, !isBrief, company.lastActual);
  if (more.length) return null;
  return months.from == null ? { from: first, to: last } : months;
}

/** How many amounts a part mentions, leaving out years and lengths of time. More than one can't be read safely. */
const countAmounts = (words) => {
  const numbers = words
    .replace(/\b20[2-9]\d\b|\bq[1-4]\b/g, '')
    .replace(
      /\b\d+(?:\.\d+)?[- ]+(?:(?:full|whole|working|business)[- ])?(?:days?|weeks?|months?)\b/g,
      '',
    )
    .match(/\b\d[\d,.]*|\b(doubles?|triples?|halves|stops?|pauses?)\b/g);
  return numbers?.length ?? 0;
};

/** The changes in one part of a sentence, as { items } or { problem }. */
function readPart(text, company, plan) {
  const words = tidy(text);
  const blocked = beyond(withoutReason(words));
  if (blocked) return { problem: blocked };
  const nothing = { text, times: null, work: null, add: null };
  const type = newType(words, company, plan);
  if (type) {
    if (SEVERAL.test(words))
      return {
        problem:
          'Describe one new agent at a time, or change the number of likely agents under New agents.',
      };
    if (words.match(PEOPLE))
      return { problem: 'Describe the agent and the people as separate changes.' };
    const [first, last] = openSpan(company, plan);
    const [, tasks, thousands] = TASKS.exec(words) ?? [];
    const [, cost] = EACH.exec(words) ?? [];
    const [, steps] = RAMP_UP.exec(words) ?? [];
    const said = readMonths(words, plan, true, company.lastActual)[0];
    const from = said.from ?? first;
    const to = Math.max(from, said.to ?? last);
    const name = type === 'Other agent' && agentNameIn(words);
    const [replaced] = /\breplac(es?|ing)\b/.test(words)
      ? namesIn(words, ownAgents(company, plan))
      : [];
    return {
      items: [
        {
          ...nothing,
          about: null,
          agent: {
            type,
            ...(name && { name }),
            ...(steps && { buildUp: Number(steps) || COUNTS.indexOf(steps) + 2 }),
            ...(cost && { cost: Number(cost.replace(/,/g, '')) }),
            tasks: tasks
              ? Number(tasks.replace(/,/g, '')) * (thousands ? 1000 : 1)
              : typicalTasks(company, plan, type),
          },
          from,
          to,
        },
        // The agent it replaces stops when it starts.
        replaced && {
          ...nothing,
          times: 0,
          about: { kind: 'agent', name: replaced },
          from,
          to: last,
        },
      ].filter(Boolean),
    };
  }
  const groups = namesIn(words, groupNames(company, plan)).map((name) => ({ kind: 'group', name }));
  const agents = namesIn(words, ownAgents(company, plan)).map((name) => ({ kind: 'agent', name }));
  if (groups.length && agents.length)
    return { problem: 'Describe the group and the agent as separate changes.' };
  const isModels = words.match(MODEL) != null;
  const isCost = !isModels && COST.test(withoutReason(words));
  const amount = isModels || isCost ? {} : readAmount(words);
  const named = groups.length ? groups : agents;
  if (named.length > 1 && (amount.add != null || amount.work != null))
    return {
      problem:
        'Say how much changes for each one, such as “5 people join Sales and 3 join Finance.”',
    };
  const abouts = named.length > 1 ? named : [readAbout(words, company, plan, amount)];
  if (!isModels && !isCost) {
    if (countAmounts(withoutReason(words)) > 1)
      return {
        problem:
          'Describe each amount as its own change, such as “Sales adds 20 people in April, and Sales adds 30 people in May.”',
      };
    if (/\b(head ?count|staff|team size|workforce)\b/.test(words) && /\d\s*(%|percent)/.test(words))
      return {
        problem:
          'Say how many people join or leave, not a percent, such as “Sales loses 30 people in April.”',
      };
    if (readAmount(words).isUnclear)
      return {
        problem: 'Say whether people join or leave, such as “10 people leave Sales in April.”',
      };
    const items = readExpected(text, company, plan);
    const isEmpty = ({ times, work, add, about }) =>
      !about && [times, work, add].every((v) => v == null);
    if (items.every(isEmpty)) return { problem: 'Say what changes, by how much, and when.' };
    return {
      items:
        abouts.length > 1
          ? abouts.flatMap((about) => items.map((item) => ({ ...item, about })))
          : items,
    };
  }
  const months = lastingMonths(words, company, plan);
  if (!months)
    return { problem: 'A model or cost change needs one first month and one last month.' };
  const items = [];
  for (const about of abouts) {
    const read = (isModels ? readModels : readCost)(words, about, company, plan, [
      months.from,
      months.to,
    ]);
    if (read.problem) return read;
    items.push({ ...nothing, about, ...read, ...months, isWhole: !hasMonth(words, plan) });
  }
  return { items };
}
const hasMonth = (words, plan) => readMonths(words, plan, true)[0].from != null;

/** When none of a long sentence can be read: one short message, rather than a reason for every part. */
function nothingRead(problems) {
  const model = problems.find(({ problem }) => problem.startsWith('A model can only be set'));
  return [
    'This couldn’t be read. Describe one change at a time, such as “5 people join Engineering in February, and 5 join in March.”',
    model?.problem,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * What couldn't be read, once for each reason: “half in February” and “half in March” aren’t included. Enter...
 */
function notIncluded(problems, isPart) {
  if (!isPart) return problems.map(({ problem }) => problem).join(' ');
  const reasons = [...new Set(problems.map(({ problem }) => problem))];
  return reasons
    .map((reason) => {
      const quoted = problems
        .filter(({ problem }) => problem === reason)
        .map(({ part }) => `“${part.replace(/[.]+$/, '')}”`);
      const names =
        quoted.length > 2
          ? `${quoted.slice(0, -1).join(', ')}, and ${quoted.at(-1)}`
          : quoted.join(' and ');
      return `${names} ${quoted.length > 1 ? 'aren’t' : 'isn’t'} included. ${reason}`;
    })
    .join(' ');
}

/**
 * { items, problem }. A part without a name uses the one before it, as in "Finance doubles in March and halves
 * in June". A part without a month uses the one after it, as in "Sales doubles and Finance triples in May".
 */
export function readChanges(text, company, plan) {
  // "10 join Sales" means people.
  const groups = groupNames(company, plan).join('|');
  const { text: plain, assumed } = everyday(text.trim(), company, plan);
  const said = plain
    // "Can you add 10 people to Sales in May, please" is a request, not a question.
    .replace(/^(please|can you|could you|would you)\s+/i, '')
    .replace(/,?\s+please[.!]?$/i, '')
    .replace(/\b(\d[\d,]*) (joins?|leaves?)\b/gi, '$1 people $2')
    // "Add 10 people in May and remove them in June" is people who join for a while.
    .replace(/\b(?:remove|lay off|let go(?: of)?|cut) (them|they)\b/gi, 'they leave')
    // "Reduce Sales headcount by 10" means 10 people.
    .replace(
      /\b(?:head ?count|staff|team size) by (\d[\d,]*)\b(?!\s*(?:%|percent))/gi,
      'by $1 people',
    )
    .replace(new RegExp(`\\b(\\d[\\d,]*) in (${groups})\\b`, 'gi'), '$1 people join $2')
    .replace(
      new RegExp(
        `\\b(\\d[\\d,]*) people (?:move|moves|transfer|transfers) from (${groups}) to (${groups})\\b`,
        'i',
      ),
      '$1 people leave $2 and $1 people join $3',
    )
    // "Move 20 people from Engineering to Sales" is the same.
    .replace(
      new RegExp(
        `\\b(?:move|transfer) (\\d[\\d,]*) people from (${groups}) to (${groups})\\b`,
        'i',
      ),
      '$1 people leave $2 and $1 people join $3',
    )
    .replace(/ and (doesn|don|won)[’']t replace them\b/i, '')
    // A title, such as "Worst case for 2027: usage doubles."
    .replace(/^[^:]*\b(case|plan|scenario|forecast)\b[^:]*:\s+/i, '');
  const parts = splitChanges(said, company, plan);
  const read = parts.map(({ text: part, endsSentence }) => {
    const { items = [], problem } = readPart(part, company, plan);
    return { part, problem, items: items.map((item) => ({ ...item, endsSentence })) };
  });
  const items = read.flatMap(({ items }) => items);
  items.forEach((item, i) => {
    if (item.agent) return;
    const isPeople = item.add != null;
    const near = [items[i - 1], items[i + 1]].find(
      (other) => other?.about && (!isPeople || other.about.kind === 'group'),
    );
    if (item.about) return;
    if (near) item.about = near.about;
    // "Usage goes up 20%" is about everyone's.
    else if (/^(our |total |overall |all |claude )*usage\b/i.test(item.text))
      item.about = { kind: 'everything', name: null };
    // "Engineering grows by 20 people in May and moves to Opus" is one stretch of time.
    const before = items[i - 1];
    if (near && near === before && !before.endsSentence && before.from != null)
      if (item.from == null || item.isWhole)
        Object.assign(item, {
          from: before.from,
          to: Math.max(before.to, before.from),
          isWhole: false,
        });
  });
  for (let i = items.length - 2; i >= 0; i--) {
    const [item, next] = [items[i], items[i + 1]];
    if (
      (item.from == null || item.isWhole) &&
      next.from != null &&
      !next.isWhole &&
      !item.endsSentence
    ) {
      const isLasting = item.add != null || item.isWhole;
      Object.assign(item, {
        from: next.from,
        to: isLasting ? Math.max(next.to, plan.span[1]) : next.to,
        isWhole: false,
      });
    }
  }
  // "33 people join Engineering in April, 61 join Finance" is one date for both.
  items.forEach((item, i) => {
    const before = items[i - 1];
    if (item.from == null && before?.from != null && !before.endsSentence && !before.agent)
      Object.assign(item, { from: before.from, to: before.to });
  });
  const problems = read.filter(({ problem }) => problem);
  const named = withNewGroup(
    items.map(({ isWhole, endsSentence, ...item }) => ({
      ...item,
      text: items.length === 1 && !problems.length ? text : item.text,
    })),
    newGroupName(plain),
  );
  // Months the forecast can't use are said, not added.
  const { items: kept, problems: outside } = outsideForecast(named, company, plan);
  const asked = completeChoices(questionFor(plain, kept, company, plan), company, plan);
  // Something named, with no amount and no question about it, would look like a change that does nothing.
  const isEmpty = (item) =>
    Object.entries(item).every(([key, value]) => value == null || !AMOUNT_KEYS.test(key));
  const unread = asked ? [] : kept.filter(isEmpty);
  const final = (asked?.reading ?? kept).filter((item) => !unread.includes(item));
  const skipped = problems.map(({ part }) => part);
  // A group can't have fewer than no people, so removing more than it has removes everyone, and says so.
  const notes = final.flatMap(({ about, add, from }) => {
    if (about?.kind !== 'group' || !(add < 0) || from == null) return [];
    const has = usersInMonth(company, plan, about.name, from);
    return -add > has
      ? [
          `${about.name} has ${count(has)} ${has === 1 ? 'person' : 'people'} in ${monthName(from)}, so this removes all of them, not ${count(-add)}.`,
        ]
      : [];
  });
  return explained(
    {
      items: final,
      assumed: [...assumed, ...notes],
      skipped,
      question: asked?.choices?.length
        ? { question: asked.question, choices: asked.choices }
        : null,
      ...withOutside(
        unread.length && !problems.length
          ? 'Say how much changes, such as “10 people leave Sales in April” or “Sales usage drops 20%.”'
          : !problems.length
            ? null
            : !items.length && problems.length > 2
              ? nothingRead(problems)
              : notIncluded(problems, parts.length > 1),
        outside,
      ),
    },
    plain,
    company,
    plan,
  );
}

/** The reader's problems, then any months outside the forecast. */
const withOutside = (problem, outside) => ({
  problem: [problem, ...outside].filter(Boolean).join(' ') || null,
});

/** Says when a sentence names a group this forecast doesn't have, and fits every example to this forecast. */
function explained(result, text, company, plan) {
  const missing = !result.items.length && missingGroup(text, company, plan);
  const groups = groupNames(company, plan);
  const intro =
    missing &&
    `This forecast doesn’t have ${article(missing)} ${missing} group. Its groups are ${groups.length > 2 ? `${groups.slice(0, -1).join(', ')}, and ${groups.at(-1)}` : groups.join(' and ')}.`;
  const problem = [intro, result.problem].filter(Boolean).join(' ') || null;
  return { ...result, problem: fitExamples(problem, company, plan) };
}

/** Sentences to start from. The first one shows several changes at once. */
export function examplesFor(company, plan) {
  const examples = usageExamples(company, plan);
  const [first, last] = openSpan(company, plan);
  const [group] = groupNames(company, plan);
  const [agent] = ownAgents(company, plan).filter(
    (name) =>
      agentInfo(company, plan, name).model < MODELS.length - 1 &&
      !agentInfo(company, plan, name).isNew,
  );
  const second = Math.min(first + 1, last);
  const several =
    group &&
    (agent
      ? `10 people join ${group} in ${monthName(first)}, and ${agent} moves to Haiku in ${monthName(second)}`
      : `10 people join ${group} in ${monthName(first)}, and all groups move to Sonnet in ${monthName(second)}`);
  return [several, ...examples].filter(Boolean);
}
