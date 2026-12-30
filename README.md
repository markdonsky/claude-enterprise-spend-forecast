# Claude Enterprise Spend Forecast

Companies can see what Claude costs today, but not what it will cost as adoption grows. This prototype turns a forecast into a budget finance can approve, then tracks spend against it.

**[Open the prototype](https://claude.ai/artifact/E9HxqTEaDBYE1y5baQFtH6)**. There’s nothing to install.

## See it in five minutes

Select **Already using Claude** at the top. It’s a made-up company with 1,000 people and 13 agents.

1. **See the problem.** Open **Q1 2027**, then **Track**. The quarter is heading $34,519 over budget, mostly because one agent did four times the work expected in January.
2. **Plan the next quarter.** Open **Q2 2027**. The forecast is $1,044,185, and agents are about two-thirds of it.
3. **Change the plan.** Select **Add a change** and describe one, such as “10 people join Engineering in April.”
4. **Set the budget.** Open **Budget** and choose a buffer. The page shows whether it would have covered past periods.

Then select **New to Claude** to see how a company with no usage gets its first forecast.

## What’s real, and what isn’t

- **Real:** the math, Anthropic’s model prices, and the $20 seat fee.
- **Made up:** the companies, their usage, and most agent costs, because no published averages exist.
- **Not connected:** approvals and spend limits stay in the prototype. Nothing changes in Claude.

[METHOD.md](METHOD.md) explains the math and its sources.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or later.

```
npm install
npm start
```

`npm test` checks the forecast against a separate calculation, using 5,000 planning questions. [CASES.md](CASES.md) lists the results, including what it can’t answer yet. This shows the math is right, not how accurate a forecast would be for a real company.

## What I’d build next

1. **Prove it on real spend.** Forecast a quarter that has already ended, and aim to land within 15%. Nothing else matters if this fails.
2. **Give finance its own view.** Show group totals only, and combine very small groups, so nobody’s individual usage is exposed.
3. **Set limits for real.** Send approved budgets to Claude’s spend limits, with an admin approving every change.
4. **Catch agent cost changes early.** Flag an agent when its cost or workload jumps, before it uses up the budget.
5. **Connect spend to value.** Once costs are predictable, show what each budget produced.

I built this with Claude, first in the Claude app and then in Claude Code. It’s a prototype, not an Anthropic product.
