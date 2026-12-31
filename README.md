# Claude Enterprise Spend Forecast

Companies can see what Claude costs today, but not what it will cost as adoption grows. This prototype turns a forecast into a budget finance can approve, then tracks spend against it.

**[Open the prototype](https://claude.ai/artifact/E9HxqTEaDBYE1y5baQFtH6)**. There’s nothing to install.

## See it in five minutes

It opens with **Already using Claude**, a made-up company with 1,000 people and 13 agents. Its sample data is set on February 1, 2027, one month into Q1, so there’s actual spend to track.

1. **See the problem.** Open **Q1 2027**, then **Track**. The quarter is heading $34,519 over budget, mostly because one agent did four times the work expected in January.
2. **Plan the next quarter.** Open **Q2 2027**. The forecast is $1,044,185, and agents are about two-thirds of it.
3. **Change the plan.** Select **Add a change** and describe one, such as “10 people join Engineering in April.”
4. **Set the budget.** Open **Budget** and choose a buffer. The page shows whether it would have covered past periods. If you enter less than the forecast, it shows who could run out, and asks you to confirm before you approve it.

Then select **New to Claude** at the top to see how a company with no usage gets its first forecast.

## What’s real, and what isn’t

- **Real:** the math, Anthropic’s model prices, and the $20 seat fee.
- **Sample data:** the companies and their usage history. Most agent costs are made up too, because no published averages exist.
- **Simulated:** budget approvals and spend limits stay in the prototype. Nothing changes in Claude.
- **New to Claude:** a company with no usage history starts from published estimates, and from placeholders labeled as such where none exist. Its forecast ranges are wider to match.
- **In production,** forecasts would be calibrated against each customer’s actual usage, more closely with each month of data.
- **No confidence levels.** The page shows how past tests went, such as “enough in 5 of 6,” not a probability. Six tests can’t support one, and a new company has none. With many quarters across customers, the page could say how often spend lands in its range.

[METHOD.md](METHOD.md) explains the math and its sources.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or later.

```
npm install
npm start
```

`npm test` checks the forecast against a separate calculation, using 5,000 planning questions. [CASES.md](CASES.md) lists the results, including what it can’t answer yet. This shows the math is right, not how accurate a forecast would be for a real company.

## What I’d build next

Within the six-month roadmap:

1. **Prove it on real spend.** Have customers forecast a quarter that has already ended, using only data available before it began. The goal is a forecast within 15% of actual spend that also beats the customer’s existing method.
2. **Roll up forecasts.** In a large company, let each group make its own forecast, then combine them into one forecast and budget for the whole organization. Each group still owns and updates its part, and the total updates with it.

After six months, the next steps are measuring ROI and helping customers optimize their AI spend:

3. **Measure ROI.** Show what Claude produces for each group of people, and for each agent, next to what it costs.
4. **Optimize cost.** Compare outcomes across models, to find where a cheaper model gives the same results. The goal is better ROI, not just lower spend: savings can pay for more use where Claude does the most good.

## If I had more time

1. **Validate the workflow.** Test the full path with rollout leaders and finance leads: forecast, budget, finance approval, then spend limits.
2. **Use real agent costs.** Replace the made-up agent costs with ones based on real usage.
3. **Test describing a change more thoroughly.** Today it’s tested on 4,500 generated questions and 101 sentences I generated with Claude, using the page’s own reader. I’d test it with sentences from real rollout leaders and finance leads, and test how Claude reads them, which isn’t tested yet.
4. **Integrate with Claude’s spend limits.** Send approved budgets to the spend limits Claude already has, with an admin approving every change.

I built this with Claude, first in the Claude app and then in Claude Code. It’s a prototype, not an Anthropic product.
