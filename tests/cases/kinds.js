// The questions behind the 5,000 cases. Each kind writes a sentence the way someone might say it, and lists what it
// means as events for the calculator. `status` is "part" when the page needs a workaround, and "no" when it can't
// answer. These come from published advice and our own judgment, not from customers.
import { companyFor } from '../../src/data/companies.js';
import { STARTING_PLAN } from '../../src/model/forecasts.js';
import { agentInfo } from '../../src/model/agentPlan.js';

const company = companyFor('february');
const GROUPS = company.groupNames;
const AG = Object.keys(company.agents);
const CUSTOM = AG.filter((name) => name !== 'Claude Ship' && name !== 'Claude Tag');
const SIZE = Object.fromEntries(GROUPS.map((name) => [name, company.groups[name].users]));
const LATEST = Object.fromEntries(AG.map((name) => [name, company.past.at(-1).agents[name].tasks]));
const COST = Object.fromEntries(AG.map((name) => [name, company.agents[name].costPerTask]));
const NOW = Object.fromEntries(
  AG.map((name) => [name, agentInfo(company, STARTING_PLAN, name).model]),
);
const MODEL = ['Fable', 'Opus', 'Sonnet', 'Haiku'];

// The same cases every time.
let seed = 20261229;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(rnd() * list.length)];
const int = (low, high) => low + Math.floor(rnd() * (high - low + 1));
const MONTHS = [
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
const mn = (month) => MONTHS[month % 12] + (month > 11 ? ' 2028' : '');
const n0 = (value) => Math.round(value).toLocaleString('en-US');

// ---------- what people ask
const SPANS = [
  [[0, 2], 'Q1 2027'],
  [[0, 11], '2027'],
  [[3, 5], 'Q2 2027'],
  [[3, 5], 'Q2 2027'],
  [[1, 12], 'the fiscal year from February'],
  [[6, 17], 'the fiscal year from July'],
  [[0, 23], '2027 and 2028'],
  [[6, 8], 'Q3 2027'],
  [[1, 5], 'February to June 2027'],
];
const spanFor = (min) => pick(SPANS.filter(([s]) => s[1] - s[0] + 1 >= min));
const span$ = (min = 1) => {
  const [span, label] = spanFor(min + 1);
  return { span, label, f: Math.max(1, span[0]), l: span[1] };
};
const win = (s, longest = 4) => {
  const from = int(s.f, s.l);
  const to = Math.min(s.l, from + int(0, longest - 1));
  return {
    from,
    to,
    when:
      from === to
        ? `${to < s.l ? 'only ' : ''}in ${mn(from)}`
        : `from ${mn(from)}${from < 12 && to > 11 ? ' 2027' : ''} to ${mn(to)}`,
  };
};
const since = (s) => {
  const from = int(s.f, s.l);
  return { from, to: s.l, when: `from ${mn(from)} on` };
};
const UP = [1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2, 2.5, 3],
  DOWN = [0.9, 0.85, 0.8, 0.75, 0.7, 0.6, 0.5, 0.4, 0.25];
const upW = (x) =>
  x === 2 ? 'doubles' : x === 3 ? 'triples' : `rises ${Math.round((x - 1) * 100)}%`;
const downW = (x) => (x === 0.5 ? 'halves' : `falls ${Math.round((1 - x) * 100)}%`);
const PROJECT = [
  'a product launch',
  'the website redesign',
  'a security audit',
  'the annual conference',
  'a new contract',
  'the ERP rollout',
  'a pricing change',
  'the SOC 2 audit',
  'a rebrand',
  'the data center move',
  'a customer migration',
  'the mobile app launch',
  'annual planning',
  'a big RFP',
  'the board review',
  'a compliance deadline',
  'a new market entry',
  'the CRM migration',
  'year-end close',
  'open enrollment',
];
const QUIET = [
  'the holidays',
  'a budget freeze',
  'a hiring freeze',
  'summer vacations',
  'a system outage',
  'a reorganization',
  'a policy review',
  'the slow season',
  'a vendor switch',
  'a product being retired',
];
const NEWTEAMS = [
  'Legal',
  'HR',
  'Data Science',
  'Security',
  'Design',
  'Research',
  'Partnerships',
  'IT',
  'Procurement',
  'Customer Success',
  'Compliance',
  'Product',
  'Field Services',
  'Training',
  'Investor Relations',
];
const NEWAGENTS = [
  'policy checks',
  'data analysis',
  'customer outreach',
  'security triage',
  'job applicant screening',
  'meeting notes',
  'translation',
  'inventory checks',
  'fraud review',
  'training content',
  'compliance checks',
  'price quotes',
  'onboarding help',
  'survey analysis',
  'renewal reminders',
  'bug triage',
  'release notes',
  'vendor reviews',
  'travel requests',
  'policy questions',
];
const heads = (who, n, w) => ({ t: 'heads', who, n, from: w.from, to: w.to });
const times = (who, x, w) => ({ t: 'times', who, x, from: w.from, to: w.to });
const newAgent = (name, n, c, from) => ({ t: 'newAgent', name, n, c, from });
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const runsN = () => pick([20, 50, 100, 200, 400, 750, 1000, 1500, 2500, 4000, 6000, 10000, 25000]);
const costN = () => pick([0.08, 0.15, 0.25, 0.4, 0.6, 0.9, 1.25, 1.8, 2.5, 4, 6.5, 12, 20, 45]);
const items = (a) => agentInfo(company, STARTING_PLAN, a).items;
const some = (list, k) => {
  const left = [...list],
    out = [];
  while (out.length < k) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
  return out;
};
const K = []; // [group of kinds, kind, weight, make]
const add = (area, kind, weight, make) => K.push({ area, kind, weight, make });

// growth in people
add('Growth in headcount', 'A group hires, and they stay', 3, () => {
  const s = span$(),
    g = pick(GROUPS),
    n = pick([1, 2, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150]),
    w = since(s);
  return {
    s,
    text: `${n} ${n === 1 ? 'person joins' : 'people join'} ${g} ${w.when}`,
    ev: [heads(g, n, w)],
  };
});
add('Growth in headcount', 'People join for a while', 3, () => {
  const s = span$(2),
    g = pick(GROUPS),
    n = pick([3, 5, 8, 10, 15, 20, 25, 40, 60]),
    w = win(s, 6),
    j = pick(['contractors', 'interns', 'temps', 'consultants']);
  return {
    s,
    text: `${n} ${j} join ${g} ${w.when}`,
    ev: [heads(g, n, w)],
  };
});
add('Growth in headcount', 'A new department gets Claude', 2, () => {
  const s = span$(),
    g = pick(NEWTEAMS),
    n = int(4, 150),
    per = pick([15, 30, 45, 60, 75, 100, 150, 180, 250]),
    from = int(s.f, s.l);
  return {
    s,
    text: `${g} gets Claude in ${mn(from)}, with ${n} people at about $${per} each`,
    ev: [{ t: 'newGroup', name: g, n, per, from }],
  };
});
add('Growth in headcount', 'An acquisition or new office adds people to several groups', 2, () => {
  const s = span$(),
    gs = some(GROUPS, int(2, 4)),
    w = since(s),
    ns = gs.map(() => int(5, 80)),
    why = pick([
      'We acquire a company',
      'We open a new office',
      'We merge with a partner',
      'We bring an outsourced team in-house',
    ]);
  return {
    s,
    text: `${why} ${w.when}: ${gs.map((g, i) => `${ns[i]} in ${g}`).join(', ')}`,
    ev: gs.map((g, i) => heads(g, ns[i], w)),
  };
});
add('Growth in headcount', 'Hiring in several waves', 2, () => {
  const s = span$(3),
    g = pick(GROUPS),
    k = int(2, 3),
    ms = some([...Array(s.l - s.f + 1).keys()], k)
      .sort((a, b) => a - b)
      .map((x) => x + s.f),
    ns = ms.map(() => int(3, 40));
  return {
    s,
    text: `${g} hires in waves: ${ms.map((m, i) => `${ns[i]} in ${mn(m)}`).join(', ')}`,
    ev: ms.map((m, i) => heads(g, ns[i], { from: m, to: s.l })),
  };
});
add('Growth in headcount', 'People move from one group to another', 1, () => {
  const s = span$(),
    [a, b] = some(GROUPS, 2),
    n = int(2, 40),
    w = since(s);
  return {
    s,
    text: `${n} people move from ${a} to ${b} ${w.when}`,
    ev: [heads(a, -n, w), heads(b, n, w)],
  };
});
// reductions in people
add('Reductions in headcount', 'People leave a group', 3, () => {
  const s = span$(),
    g = pick(GROUPS),
    n = pick([1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 40]),
    w = since(s);
  return {
    s,
    text: `${n} ${n === 1 ? 'person leaves' : 'people leave'} ${g} ${w.when}`,
    ev: [heads(g, -n, w)],
  };
});
add('Reductions in headcount', 'A layoff across several groups', 2, () => {
  const s = span$(),
    gs = some(GROUPS, int(2, 6)),
    p = pick([5, 8, 10, 12, 15, 20, 25]),
    w = since(s);
  return {
    s,
    text: `A ${p}% layoff in ${gs.join(', ')} ${w.when}`,
    ev: gs.map((g) => heads(g, -Math.round((SIZE[g] * p) / 100), w)),
  };
});
add('Reductions in headcount', 'A group stops using Claude', 1, () => {
  const s = span$(),
    g = pick(GROUPS),
    w = since(s);
  return {
    s,
    text: `${g} stops using Claude ${w.when}, because of ${pick(QUIET)}, but keeps its seats`,
    ev: [times(g, 0, w)],
  };
});
add('Reductions in headcount', 'A group closes or is sold', 1, () => {
  const s = span$(),
    g = pick(GROUPS.filter((x) => x !== 'Engineering')),
    w = since(s);
  return {
    s,
    text: `${pick(['We outsource', 'We sell', 'We close'])} ${g} ${w.when}, so all ${SIZE[g]} people leave`,
    ev: [heads(g, -SIZE[g], w)],
  };
});
// how much people use it
add('How much people use Claude', 'A group is busier for a while', 3, () => {
  const s = span$(),
    g = pick(GROUPS),
    x = pick(UP),
    w = win(s);
  return { s, text: `${g} usage ${upW(x)} ${w.when} for ${pick(PROJECT)}`, ev: [times(g, x, w)] };
});
add('How much people use Claude', 'A group is quieter for a while', 2, () => {
  const s = span$(),
    g = pick(GROUPS),
    x = pick(DOWN),
    w = win(s);
  return {
    s,
    text: `${g} usage ${downW(x)} ${w.when} because of ${pick(QUIET)}`,
    ev: [times(g, x, w)],
  };
});
add('How much people use Claude', 'The whole company is busier or quieter', 2, () => {
  const s = span$(),
    up = rnd() < 0.6,
    x = pick(up ? UP : DOWN),
    w = win(s);
  return {
    s,
    text: `Company-wide usage ${up ? upW(x) : downW(x)} ${w.when} ${up ? `for ${pick(PROJECT)}` : `because of ${pick(QUIET)}`}`,
    ev: [times('*', x, w)],
  };
});
add('How much people use Claude', 'Training or a new feature raises usage for good', 2, () => {
  const s = span$(),
    g = pick(GROUPS),
    x = pick(UP.slice(0, 8)),
    w = since(s);
  return {
    s,
    text: `After ${pick(['training', 'a Claude Code rollout', 'new connectors', 'an internal champion program', 'Cowork access', 'a prompt library'])}, ${g} uses ${Math.round((x - 1) * 100)}% more ${w.when}`,
    ev: [times(g, x, w)],
  };
});
add('How much people use Claude', 'Two busy seasons', 1, () => {
  const s = span$(6),
    g = pick([...GROUPS, ...CUSTOM]),
    k = s.f + int(0, 1),
    j = k + int(3, 4),
    [x, y] = [pick(UP), pick(UP)];
  return {
    s,
    text: `${g} usage ${upW(x)} in ${mn(k)}, and ${upW(y)} in ${mn(j)}`,
    ev: [times(g, x, { from: k, to: k }), times(g, y, { from: j, to: j })],
  };
});
add('How much people use Claude', 'Usage per person stops growing', 1, () => {
  const s = span$(),
    a = pick([
      'Usage per person levels off now',
      'Assume no more growth in usage per person',
      'Everyone already uses Claude as much as they will',
      'Hold usage per person at January’s level',
    ]);
  return { s, text: `${a}, for ${s.label}`, ev: [{ t: 'trend', people: 0 }] };
});
// new projects and agents
add('New projects and agents', 'A new agent starts', 3, () => {
  const s = span$(),
    a = cap(pick(NEWAGENTS)),
    n = runsN(),
    c = costN(),
    from = int(s.f, s.l);
  return {
    s,
    text: `A ${a.toLowerCase()} agent starts in ${mn(from)}: ${n0(n)} runs a month at $${c.toFixed(2)}`,
    ev: [newAgent(a, n, c, from)],
  };
});
add('New projects and agents', 'A pilot that ends', 2, () => {
  const s = span$(3),
    a = cap(pick(NEWAGENTS)),
    n = runsN(),
    c = costN(),
    from = int(s.f, s.l - 1),
    end = int(from, s.l - 1);
  return {
    s,
    text: `A ${a.toLowerCase()} pilot from ${mn(from)}${from < 12 && end > 11 ? ' 2027' : ''} to ${mn(end)}: ${n0(n)} runs a month at $${c.toFixed(2)}`,
    ev: [newAgent(a, n, c, from), times(a, 0, { from: end + 1, to: s.l })],
  };
});
add('New projects and agents', 'A pilot that grows into a rollout', 2, () => {
  const s = span$(3),
    a = cap(pick(NEWAGENTS)),
    n = pick([50, 100, 200, 500]),
    c = costN(),
    x = pick([2, 4, 5, 10]),
    from = int(s.f, s.l - 1),
    up = int(from + 1, s.l);
  return {
    s,
    text: `A ${a.toLowerCase()} agent starts with ${n} runs a month in ${mn(from)} at $${c.toFixed(2)}, then ${x} times as many from ${mn(up)}`,
    ev: [newAgent(a, n, c, from), times(a, x, { from: up, to: s.l })],
  };
});
add('New projects and agents', 'A program with several new agents', 2, () => {
  const s = span$(3),
    as = some(NEWAGENTS, int(2, 5)).map(cap);
  const ev = as.map((a) => newAgent(a, runsN(), costN(), int(s.f, s.l)));
  return {
    s,
    text: `${pick(['An automation program', 'An AI center of excellence', 'The digital team'])} adds ${ev.map((e) => `${e.name.toLowerCase()} in ${mn(e.from)} (${n0(e.n)} at $${e.c})`).join(', ')}`,
    ev,
  };
});
add('New projects and agents', 'A project with new people and a new agent', 3, () => {
  const s = span$(3),
    g = pick(GROUPS),
    n = int(3, 40),
    a = cap(pick(NEWAGENTS)),
    w = since(s),
    r = runsN(),
    c = costN();
  return {
    s,
    text: `For ${pick(PROJECT)}, ${n} people join ${g} and a ${a.toLowerCase()} agent starts ${w.when} (${n0(r)} runs at $${c})`,
    ev: [heads(g, n, w), newAgent(a, r, c, w.from)],
  };
});
add('New projects and agents', 'More or fewer new agents than usual', 2, () => {
  const s = span$(3),
    n = int(0, 30);
  return {
    s,
    text: `${n ? `${n} new agents` : 'No new agents'} by the end of ${mn(s.l)}, not at the recent pace${pick(['', ', says IT', ', because of a freeze on projects', ', per the roadmap'])}`,
    ev: [{ t: 'starts', n }],
  };
});
add('New projects and agents', 'A new agent takes over from an old one', 2, () => {
  const s = span$(2),
    old = pick(CUSTOM),
    a = cap(pick(NEWAGENTS)),
    n = runsN(),
    c = costN(),
    w = since(s);
  return {
    s,
    text: `A new ${a.toLowerCase()} agent replaces ${old} ${w.when} (${n0(n)} runs at $${c})`,
    ev: [times(old, 0, w), newAgent(a, n, c, w.from)],
  };
});
add('New projects and agents', 'An agent does work people used to do', 1, () => {
  const s = span$(2),
    g = pick(GROUPS),
    n = int(2, 25),
    a = cap(pick(NEWAGENTS)),
    r = runsN(),
    c = costN(),
    w = since(s);
  return {
    s,
    text: `A ${a.toLowerCase()} agent (${n0(r)} runs at $${c}) lets ${g} shrink by ${n} people ${w.when}`,
    ev: [heads(g, -n, w), newAgent(a, r, c, w.from)],
  };
});
// agents already running
add('Active agents', 'An agent is busier for a while', 3, () => {
  const s = span$(),
    a = pick(AG),
    x = pick(UP),
    w = win(s);
  return { s, text: `${a} ${upW(x)} ${w.when} for ${pick(PROJECT)}`, ev: [times(a, x, w)] };
});
add('Active agents', 'An agent is quieter for a while', 2, () => {
  const s = span$(),
    a = pick(AG),
    x = pick(DOWN),
    w = win(s);
  return { s, text: `${a} ${downW(x)} ${w.when} because of ${pick(QUIET)}`, ev: [times(a, x, w)] };
});
add('Active agents', 'An exact number of runs in some months', 2, () => {
  const s = span$(),
    a = pick(CUSTOM),
    n = Math.round((LATEST[a] * pick([0.3, 0.5, 1.2, 2, 3, 5])) / 10) * 10,
    w = win(s);
  return {
    s,
    text: `${a} does ${n0(n)} runs a month ${w.when}`,
    ev: [{ t: 'runs', who: a, n, from: w.from, to: w.to }],
  };
});
add('Active agents', 'An average volume for the whole forecast', 2, () => {
  const s = span$(),
    a = pick(CUSTOM),
    n = Math.round(LATEST[a] * pick([0.5, 0.8, 1, 1.3, 2, 4]));
  return {
    s,
    text: `Plan on ${n0(n)} ${items(a)} a month for ${a} in ${s.label}`,
    ev: [{ t: 'volume', who: a, n }],
  };
});
add('Active agents', 'An agent stops for good', 2, () => {
  const s = span$(),
    a = pick(AG),
    w = since(s);
  return {
    s,
    text: `${a} stops in ${mn(w.from)}${pick(['', ', and we use another vendor', ', and people do it again', ', because results weren’t good enough'])}`,
    ev: [times(a, 0, w)],
  };
});
add('Active agents', 'An agent pauses, then restarts', 1, () => {
  const s = span$(3),
    a = pick(AG),
    from = int(s.f, s.l - 1),
    to = int(from, s.l - 1);
  return {
    s,
    text: `${a} pauses ${from === to ? `in ${mn(from)}` : `from ${mn(from)}${from < 12 && to > 11 ? ' 2027' : ''} to ${mn(to)}`} for ${pick(['maintenance', 'an upgrade', 'a review', 'a security check'])}`,
    ev: [times(a, 0, { from, to })],
  };
});
add('Active agents', 'An agent has only so much work to do', 2, () => {
  const s = span$(),
    a = pick(CUSTOM),
    n = Math.round(LATEST[a] * pick([1, 1.1, 1.25, 1.5]));
  return {
    s,
    text: `${a} will never do more than ${n0(n)} ${items(a)} a month (${s.label})`,
    ev: [{ t: 'max', who: a, n }],
  };
});
add('Active agents', 'Agents stop growing', 1, () => {
  const s = span$(),
    x = pick([0, 0.5, 2]);
  return {
    s,
    text: `Agent activity ${x === 0 ? 'stays at January’s level' : x === 2 ? 'grows twice as fast as lately' : 'grows half as fast as lately'} in ${s.label}`,
    ev: [{ t: 'trend', agents: x }],
  };
});
// cost and models
// combined plans
const mixed = (k) => {
  const s = span$(3),
    ev = [],
    say = [];
  const targets = some([...GROUPS, ...CUSTOM], k);
  for (const who of targets) {
    const isGroup = GROUPS.includes(who),
      w = win(s, 6),
      r = rnd();
    if (isGroup && r < 0.5) {
      const n = int(2, 40) * (rnd() < 0.3 ? -1 : 1);
      ev.push(heads(who, n, w));
      say.push(`${Math.abs(n)} people ${n < 0 ? 'leave' : 'join'} ${who} ${w.when}`);
    } else if (!isGroup && r < 0.3) {
      const i = pick([1, 3]);
      ev.push({ t: 'model', who, i, now: NOW[who], ...w });
      say.push(`${who} moves to ${MODEL[i]} ${w.when}`);
    } else {
      const x = pick([...UP, ...DOWN]);
      ev.push(times(who, x, w));
      say.push(`${who} ${x > 1 ? upW(x) : downW(x)} ${w.when}`);
    }
  }
  if (rnd() < 0.6) {
    const a = cap(pick(NEWAGENTS)),
      e = newAgent(a, runsN(), costN(), int(s.f, s.l));
    ev.push(e);
    say.push(`${a.toLowerCase()} starts in ${mn(e.from)} (${n0(e.n)} runs at $${e.c})`);
  }
  return { s, text: say.join('; '), ev };
};
add('A whole plan at once', 'Two or three changes together', 3, () => mixed(2));
add('A whole plan at once', 'Four to six changes together', 3, () => mixed(int(3, 5)));
add('A whole plan at once', 'A best case, expected case, or worst case', 1, () => {
  const c = pick(['Best', 'Worst']),
    s = span$(3),
    g = pick(GROUPS),
    n = int(5, 80),
    x = c === 'Worst' ? pick(UP) : pick(DOWN);
  const w = since(s);
  return {
    s,
    text: `${c} case for ${s.label}: everything ${x > 1 ? upW(x) : downW(x)} and ${n} people ${c === 'Worst' ? 'join' : 'leave'} ${g} ${w.when}`,
    ev: [times('*', x, w), heads(g, c === 'Worst' ? n : -n, w)],
  };
});

// ---- the page can get to the right total, but only with a workaround. `ev` is that workaround.
const part = (area, kind, weight, gap, how, make) =>
  K.push({ area, kind, weight, gap, how, make, status: 'part' });
add('Growth in headcount', 'Steady hiring every month', 3, () => {
  const s = span$(3),
    g = pick(GROUPS),
    n = int(1, 12);
  return {
    s,
    text: `${g} hires ${n} ${n === 1 ? 'person' : 'people'} every month in ${s.label}`,
    ev: [{ t: 'every', who: g, n, from: s.f, to: s.l }],
  };
});
add('Reductions in headcount', 'Attrition every month', 2, () => {
  const s = span$(3),
    g = pick(GROUPS),
    n = int(1, 3);
  return {
    s,
    text: `${g} loses ${n} ${n === 1 ? 'person' : 'people'} a month and doesn’t replace them in ${s.label}`,
    ev: [{ t: 'every', who: g, n: -n, from: s.f, to: s.l }],
  };
});
add('Active agents', 'One agent grows a set percentage a month', 3, () => {
  const s = span$(3),
    a = pick(CUSTOM),
    p = pick([2, 3, 5, 8, 10, 15, 20]);
  return { s, text: `${a} grows ${p}% every month in ${s.label}`, ev: [{ t: 'pace', who: a, p }] };
});
add('New projects and agents', 'A new agent ramps up over several months', 3, () => {
  const s = span$(6),
    a = cap(pick(NEWAGENTS)),
    n = pick([400, 1000, 2000, 5000]),
    c = costN(),
    from = s.f + int(0, 2);
  return {
    s,
    text: `A ${a.toLowerCase()} agent ramps up to ${n0(n)} runs a month over four months from ${mn(from)}, at $${c}`,
    ev: [{ ...newAgent(a, n, c, from), steps: 4 }],
  };
});
part(
  'Prices and contracts',
  'Model prices or a discount change',
  2,
  'Prices and discounts',
  'Change all usage by the same percentage',
  () => {
    const s = span$(2),
      up = rnd() < 0.4,
      p = pick([5, 10, 15, 20, 25]),
      w = since(s);
    return {
      s,
      text: `${up ? `Prices rise ${p}%` : `We get a ${p}% discount on usage`} ${w.when}, after ${pick(['the renewal', 'a new contract', 'a volume commitment', 'a promotion ends'])}`,
      ev: [times('*', up ? 1 + p / 100 : 1 - p / 100, w)],
    };
  },
);
part(
  'Prices and contracts',
  'A one-time dollar amount',
  2,
  'One-time or fixed dollar amounts',
  'Add an agent with one run at that price, and stop it after a month',
  () => {
    const s = span$(3),
      d = pick([2000, 5000, 8000, 12000, 25000, 40000]),
      m = int(s.f, s.l - 1),
      a = cap(
        pick([
          'data migration',
          'hackathon',
          'document backfill',
          'archive cleanup',
          'one-time code upgrade',
        ]),
      );
    return {
      s,
      text: `A ${a.toLowerCase()} costs $${n0(d)} once, in ${mn(m)}`,
      ev: [newAgent(a, 1, d, m), times(a, 0, { from: m + 1, to: s.l })],
    };
  },
);
part(
  'Tied to the business',
  'Agent work follows a business number',
  3,
  'Volume tied to a business number',
  'Work out the volume by hand',
  () => {
    const s = span$(2),
      [a, d, per] = pick([
        ['Issue resolution', 'customers', 0.15],
        ['Invoice processing', 'suppliers', 3],
        ['Lead research', 'sales reps', 12],
        ['Ticket triage', 'orders', 0.04],
        ['Expense review', 'employees', 1.5],
        ['Supplier checks', 'suppliers', 0.6],
      ]),
      base = LATEST[a] / per,
      x = pick([1.1, 1.2, 1.35, 1.5, 2]),
      w = since(s),
      n = Math.round(base * x * per);
    return {
      s,
      text: `${a} needs ${per} runs for each of our ${d}, and we’ll have ${n0(base * x)} ${d} ${w.when}`,
      ev: [{ t: 'runs', who: a, n, from: w.from, to: w.to }],
    };
  },
);
part(
  'Part of a group',
  'Only some people in a group change',
  2,
  'Some people in a group',
  'Work out the group’s average by hand',
  () => {
    const s = span$(),
      g = pick(GROUPS),
      p = pick([10, 20, 25, 30, 40, 50]),
      x = pick([0.5, 1.5, 2, 3]),
      w = win(s, 6);
    return {
      s,
      text: `${p}% of ${g} uses ${x < 1 ? 'half as much' : `${x} times as much`} ${w.when}`,
      ev: [times(g, 1 + (p / 100) * (x - 1), w)],
    };
  },
);
part(
  'Compare and decide',
  'Compare two plans side by side',
  2,
  'Comparing plans',
  'Make a forecast for each, and compare them by hand',
  () => {
    const s = span$(2),
      g = pick(GROUPS),
      n = int(10, 80),
      a = cap(pick(NEWAGENTS)),
      w = since(s);
    return {
      s,
      text: `Is it cheaper to add ${n} people to ${g} or start a ${a.toLowerCase()} agent ${w.when}?`,
      ev: [heads(g, n, w)],
    };
  },
);
part(
  'Uncertain plans',
  'A change that might not happen',
  3,
  'Changes that might not happen',
  'Reduce the change by its chance of happening, by hand',
  () => {
    const s = span$(2),
      g = pick(GROUPS),
      n = pick([10, 20, 40, 60, 100]),
      p = pick([25, 50, 75]),
      w = since(s);
    return {
      s,
      text: `There’s a ${p}% chance that ${n} people join ${g} ${w.when}, if ${pick(['we win the deal', 'the budget is approved', 'the acquisition closes', 'the pilot works'])}`,
      ev: [heads(g, Math.round((n * p) / 100), w)],
    };
  },
);
part(
  'Uncertain plans',
  'A start date nobody is sure of',
  2,
  'Changes that might not happen',
  'Pick one date, or make a forecast for each',
  () => {
    const s = span$(4),
      a = cap(pick(NEWAGENTS)),
      n = runsN(),
      c = costN(),
      from = int(s.f, s.l - 2);
    return {
      s,
      text: `A ${a.toLowerCase()} agent (${n0(n)} runs at $${c}) starts any time from ${mn(from)} to ${mn(from + 2)}`,
      ev: [newAgent(a, n, c, from + 1)],
    };
  },
);
part(
  'Outside Claude Enterprise',
  'Claude inside a product the company sells',
  1,
  'Usage outside Claude Enterprise',
  'Add it as a custom agent',
  () => {
    const s = span$(),
      a = cap(
        pick([
          'help chat',
          'document search',
          'report writer',
          'product search',
          'onboarding assistant',
        ]),
      ),
      n = pick([10000, 50000, 200000]),
      c = pick([0.01, 0.02, 0.05, 0.1]),
      from = int(s.f, s.l);
    return {
      s,
      text: `Our product’s ${a.toLowerCase()} goes live in ${mn(from)}, with ${n0(n)} requests a month at $${c}`,
      ev: [newAgent(a, n, c, from)],
    };
  },
);
// ---- not possible today
const no = (area, kind, weight, gap, make) =>
  K.push({ area, kind, weight, gap, make, status: 'no' });
const q = (f) => () => {
  const s = span$();
  return { s, text: f(s), ev: null };
};
no(
  'Compare and decide',
  'Work back from a target',
  2,
  'Working back from a target',
  q((s) => {
    const d = n0(int(8, 60) * 50000);
    return pick([
      `How many people can we add to ${pick(GROUPS)} and stay under $${d} in ${s.label}?`,
      `What would we need to cut to keep ${s.label} under $${d}, starting with ${pick(CUSTOM)}?`,
      `How many ${pick(NEWAGENTS)} runs a month fit in $${d} for ${s.label}?`,
    ]);
  }),
);
no(
  'Who pays',
  'Spend by client, project, or cost center',
  2,
  'Spend by client, project, or cost center',
  q(
    (s) =>
      `How much of ${s.label} is for ${pick(PROJECT)}, across ${some(GROUPS, 2).join(' and ')}${pick(['', ', by cost center', ', by client', ', by grant'])}?`,
  ),
);
no(
  'Who pays',
  'Someone else pays for part of it',
  1,
  'Spend by client, project, or cost center',
  q(
    (s) =>
      `${pick(['A grant', 'A partner', 'Our parent company', 'A client'])} pays ${pick([10, 20, 25, 30, 50, 75])}% of ${pick([...GROUPS, ...CUSTOM])} in ${s.label}`,
  ),
);
no(
  'Shorter or longer periods',
  'More than two years out',
  1,
  'Days of the week, or more than two years',
  q(
    () =>
      `A ${pick([3, 4, 5])}-year plan with ${pick(GROUPS)} growing ${pick([3, 5, 8, 10, 12, 15, 20, 25])}% a year`,
  ),
);
no(
  'Prices and contracts',
  'Seat prices, unused seats, or shared seats',
  2,
  'Seats',
  q((s) =>
    pick([
      `Seats go to $${int(22, 40)} at renewal in ${mn(int(s.f, s.l))}`,
      `We pay for ${int(10, 200)} seats nobody uses in ${s.label}`,
      `${int(5, 60)} people in ${pick(GROUPS)} share seats across shifts in ${s.label}`,
    ]),
  ),
);
no(
  'Prices and contracts',
  'Another currency',
  1,
  'Other currencies',
  q(
    (s) =>
      `${s.label} in ${pick(['euros', 'pounds', 'Canadian dollars', 'yen', 'Swiss francs'])}, for ${pick(['the whole company', ...GROUPS])}, at ${pick(['today’s rate', 'our budget rate', 'last month’s rate'])}`,
  ),
);
no(
  'Past data',
  'Leave an unusual month out of the trend',
  2,
  'Leaving out unusual past months',
  q(
    (s) =>
      `Ignore ${pick(MONTHS.slice(5, 11))} 2026 for ${pick([...AG, ...GROUPS])} in ${s.label}, because ${pick(['of an outage', 'it was a one-time project', 'a test ran by mistake', 'of a launch'])}`,
  ),
);
no(
  'Past data',
  'Repeat last year’s seasons',
  2,
  'Seasons learned from past years',
  q(
    (s) =>
      `Give ${pick([...AG, ...GROUPS])} the same ${pick(['summer dip', 'holiday peak', 'quarter-end peak', 'spring rise'])} as last year in ${s.label}`,
  ),
);

// changes to cost and models, for the whole forecast or from any month
const lasts = (s) =>
  rnd() < 0.4 ? { from: s.f, to: s.l, when: `for ${s.label}` } : rnd() < 0.6 ? since(s) : win(s, 3);
add('Cost and models', 'An agent’s cost per run changes', 3, () => {
  const s = span$(),
    a = pick(AG),
    x = pick([0.5, 0.6, 0.7, 0.8, 0.9, 1.1, 1.2, 1.35, 1.5, 2]),
    c = Math.max(0.01, Math.round(COST[a] * x * 100) / 100),
    w = lasts(s);
  return {
    s,
    text: `${a} costs $${c.toFixed(2)} each ${w.when}, after ${pick(['shorter prompts', 'prompt caching', 'longer documents', 'a second check on each one', 'new tools', 'better instructions'])}`,
    ev: [{ t: 'cost', who: a, c, from: w.from, to: w.to }],
  };
});
add('Cost and models', 'An agent moves to another model', 3, () => {
  const s = span$(),
    a = pick(CUSTOM),
    i = pick([0, 1, 2, 3].filter((m) => m !== NOW[a])),
    w = lasts(s);
  return {
    s,
    text: `${a} moves to ${MODEL[i]} ${w.when}`,
    ev: [{ t: 'model', who: a, i, now: NOW[a], from: w.from, to: w.to }],
  };
});
add('Cost and models', 'Several agents move to another model', 1, () => {
  const s = span$(),
    i = pick([1, 3]),
    as = some(
      CUSTOM.filter((a) => NOW[a] !== i),
      int(2, 4),
    ),
    w = lasts(s);
  return {
    s,
    text: `${as.slice(0, -1).join(', ')} and ${as.at(-1)} move to ${MODEL[i]} ${w.when}`,
    ev: as.map((who) => ({ t: 'model', who, i, now: NOW[who], from: w.from, to: w.to })),
  };
});
add('Cost and models', 'A group moves to one model', 2, () => {
  const s = span$(),
    g = pick(GROUPS),
    i = int(0, 3),
    w = lasts(s);
  return {
    s,
    text: `${g} moves to ${MODEL[i]} ${w.when}`,
    ev: [{ t: 'move', who: g, to_: i, off: null, percent: 100, from: w.from, to: w.to }],
  };
});
add('Cost and models', 'A group or everyone is limited to certain models', 3, () => {
  const s = span$(),
    g = pick([...GROUPS, '*']),
    i = int(1, 3),
    w = lasts(s);
  return {
    s,
    text:
      g === '*'
        ? `Everyone is limited to ${MODEL[i]} ${w.when}`
        : `${g} is limited to ${MODEL[i]} ${w.when}`,
    ev: [{ t: 'limit', who: g, access: i, from: w.from, to: w.to }],
  };
});
add('Cost and models', 'Part of a group’s usage moves to another model', 2, () => {
  const s = span$(),
    g = pick(GROUPS),
    [off, to_] = pick([
      [1, 2],
      [1, 3],
      [2, 3],
      [2, 1],
    ]),
    percent = pick([25, 30, 50, 75]),
    w = win(s, 2);
  return {
    s,
    text: `${percent}% of ${g} usage moves from ${MODEL[off]} to ${MODEL[to_]} ${w.when}`,
    ev: [{ t: 'move', who: g, to_, off, percent, from: w.from, to: w.to }],
  };
});
add('Shorter or longer periods', 'A change that lasts days or weeks', 3, () => {
  const s = span$(),
    who = pick([...GROUPS, ...CUSTOM, '*']),
    m = int(s.f, s.l),
    x = pick([0, 0, 0.5, 2, 3]),
    [days, said] = pick([
      [7, 'a week'],
      [14, 'two weeks'],
      [3, 'three days'],
      [1, 'one day'],
    ]);
  return {
    s,
    text: `${who === '*' ? 'Company-wide' : who} usage ${x === 0 ? 'stops' : x === 0.5 ? 'halves' : upW(x)} for ${said} in ${mn(m)}`,
    ev: [{ t: 'times', who, x, days, from: m, to: m }],
  };
});
no(
  'Shorter or longer periods',
  'Certain days of the week',
  1,
  'Days of the week, or more than two years',
  q(
    (s) =>
      `${pick([...CUSTOM, ...GROUPS])} ${pick(['doubles', 'triples', 'stops', 'rises 40%'])} on ${pick(['weekends', 'Mondays', 'Fridays'])} in ${mn(int(s.f, s.l))}`,
  ),
);

/** Makes a number of different cases, more of the kinds that come up more often. */
export function makeCases(total) {
  const weights = K.reduce((sum, { weight }) => sum + weight, 0);
  const cases = [];
  const seen = new Set();
  const make = (kind) => {
    for (let tries = 0; tries < 2000; tries++) {
      const { s, text, ev } = kind.make();
      const full = text.includes(s.label) ? text : `${text} [${s.label}]`;
      if (seen.has(full)) continue;
      seen.add(full);
      const { make: _, weight: __, status = 'yes', ...rest } = kind;
      cases.push({ ...rest, status, text, full, span: s.span, events: ev });
      return true;
    }
    return false; // a simple question can run out of versions
  };
  for (const kind of K)
    for (let i = 0; i < Math.floor((total * kind.weight) / weights); i++) if (!make(kind)) break;
  const common = K.filter(({ weight, status }) => weight === 3 && !status);
  for (let i = 0; cases.length < total; i++) make(common[i % common.length]);
  return cases;
}

/** Cases for an organization that hasn't used Claude yet: its people, their usage, a ramp-up, and its agents. */
export function makeNewCases(total) {
  return Array.from({ length: total }, () => {
    const first = int(0, 6);
    const span = [first, first + pick([0, 2, 5, 11, 17])];
    const from = () => int(span[0], span[1]);
    return {
      area: 'New organizations',
      kind: 'A first forecast, with no usage',
      status: 'yes',
      span,
      groups: [
        { name: 'Developers', n: int(1, 400), perUser: int(4, 22) * pick([6, 10, 13, 18, 25]) },
        { name: 'Everyone else', n: int(1, 3000), perUser: int(2, 20) * pick([1, 2.5, 5, 8]) },
      ],
      months: pick([1, 3, 6, 12]),
      growth: pick([0, 0, 0.02, 0.05, -0.01]),
      agents: Array.from({ length: int(0, 3) }, (_, i) => ({
        name: `Agent ${i + 1}`,
        n: runsN(),
        c: costN(),
        from: from(),
        steps: pick([1, 3, 6]),
      })),
    };
  });
}
