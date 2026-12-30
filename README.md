# Claude Enterprise Spend Forecast

Claude Enterprise Spend Forecast helps an organization plan what Claude will cost, get a budget approved, and track actual spend against it.

I built this with Claude, first in the Claude app and then in Claude Code. It’s a working prototype, not an Anthropic product. The sample organization and its spend are made up.

## Run it

You need [Node.js](https://nodejs.org) 22 or later.

```
npm install
npm start
```

The app opens in your browser. The bar at the top is only for the prototype. It switches between two example companies, and **Start over** clears your changes.

## Try it

**New to Claude:** Select **New forecast** and answer five questions about dates, people, usage, agents, and a name. Estimates start from benchmarks, because there’s no history yet.

**Already using Claude:** This company has 1,000 people and 13 months of made-up usage, as of February 1, 2027.

1. **Forecast:** Open **Q2 2027** to see expected spend, and how much higher it could go. Select any row to see what’s behind it.
2. **Change the plan:** Select **Add a change** and describe it, such as “10 people join Engineering in April.” Review it before it’s added.
3. **Budget:** Open the **Budget** tab, choose a buffer for higher spend, and mark the budget as approved. You can then set monthly spend limits from it.
4. **Track:** Go back and open **Q1 2027**, then the **Track** tab. January has ended, and the quarter is heading over budget. The page shows why, and what to do about it. If a quiet month leaves budget unspent, you can use it to raise a busier month’s limits.

## How it works

- **People** cost a seat fee plus usage. Usage continues each group’s recent trend.
- **Agents** cost the amount of work they do, times the average cost of each run.
- **The number of people** never changes unless you change it.
- **The high estimate** comes from testing the forecast on past months. A new organization has none, so it gets a wider range.

[METHOD.md](METHOD.md) explains the math and lists the source of every benchmark. Some are placeholders, because Anthropic doesn’t publish typical costs for most agents.

## Test it

`npm test` checks the math against a separate calculation, using 5,000 planning questions. [CASES.md](CASES.md) lists each result, including the questions the prototype can’t answer yet. The tests show that the math is right. They don’t show how accurate a forecast would be for a real organization.

## What I’d build next

1. **Test it on real spend.** Forecast a past quarter, using only data from before it started. The goal is to be within 15%.
2. **Publish approved benchmarks.** Replace the estimates and placeholders with Anthropic’s own figures for light, typical, and heavy use.
3. **Find savings.** When a forecast is over budget, suggest changes and show what each would save.
4. **Compare forecasts** side by side, before committing to a plan.
5. **Add a finance view** that shows group totals, not individual usage.
6. **Bring in agents from Claude Console,** whose costs are reported separately today.
7. **Tie agent spend to results,** such as orders processed or issues resolved.
