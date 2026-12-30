// Writes the made-up agent records in src/data/sample-company.json. Run: node scripts/make-sample-agents.js
// Each agent has one entry per month, January to November 2026: [tasks, total cost]
import { readFileSync, writeFileSync } from 'node:fs';
import { AGENTS } from '../src/data/agents.js';
import { seededRandom, sum } from '../src/lib/math.js';

const FILE = new URL('../src/data/sample-company.json', import.meta.url);

// `work` is how much comes in per user each month. `share` is the percentage Claude did, by month.
const HISTORY = {
  // LinearB's benchmarks come to about 6 to 11 pull requests per developer a month. $45 assumes about
  // two reviews at $20 each, inside Anthropic's published $15 to $25, plus $5 for fixes.
  'Claude Ship': { work: 9, cost: 45, share: [0, 0, 6, 11, 17, 22, 28, 32, 39, 45, 52] },
  'Claude Tag': { work: 6, cost: 2.5, share: [0, 0, 4, 9, 13, 19, 23, 28, 32, 38, 43] },
  'Issue resolution': { work: 110, cost: 1.6, share: [0, 0, 0, 0, 5, 9, 15, 21, 27, 32, 38] },
  'Invoice processing': { work: 60, cost: 1.2, share: [0, 0, 0, 0, 0, 0, 10, 18, 27, 37, 46] },
  'Lead research': { work: 20, cost: 0.9, share: [0, 0, 0, 0, 0, 8, 15, 22, 30, 36, 41] },
  'Campaign reports': { work: 4, cost: 3, share: [0, 0, 0, 0, 0, 10, 18, 25, 33, 41, 50] },
  'Supplier checks': { work: 3, cost: 4, share: [0, 0, 0, 0, 0, 0, 12, 20, 31, 38, 47] },
};
const TASK_SPREAD = 0.09;
const COST_SPREAD = 0.11;

/** A repeatable random number around 1. */
function vary(seed, spread) {
  const a = Math.max(seededRandom(`${seed} a`), 1e-9);
  const normal = Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * seededRandom(`${seed} b`));
  return Math.exp(normal * spread - (spread * spread) / 2);
}

const company = JSON.parse(readFileSync(FILE, 'utf8'));
company.agents = Object.fromEntries(
  Object.entries(HISTORY).map(([name, { work, cost, share }]) => [
    name,
    company.history.map(({ groups }, month) => {
      const { department } = AGENTS[name];
      const users = department
        ? groups[department].users
        : sum(Object.values(groups).map((g) => g.users));
      const tasks = Math.round(
        (users * work * share[month] * vary(`${name} ${month} tasks`, TASK_SPREAD)) / 100,
      );
      return [tasks, Math.round(tasks * cost * vary(`${name} ${month} cost`, COST_SPREAD))];
    }),
  ]),
);
writeFileSync(FILE, JSON.stringify(company));
