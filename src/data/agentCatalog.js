// The kinds of agents someone can add. An agent has one name everywhere: on its tile, in its settings, and in
// the forecast. Each description says what the agent does, in the same form.
export const AGENT_TYPES = [
  { id: 'code', kind: 'claude', name: 'Claude Ship', note: 'Reviews pull requests' },
  { id: 'slack', kind: 'claude', name: 'Claude Tag', note: 'Completes tasks in Slack' },
  { id: 'support', kind: 'custom', name: 'Issue resolution', note: 'Resolves support issues' },
  { id: 'invoices', kind: 'custom', name: 'Invoice processing', note: 'Processes invoices' },
  { id: 'sales', kind: 'custom', name: 'Lead research', note: 'Researches sales leads' },
  {
    id: 'marketing',
    kind: 'custom',
    name: 'Campaign reports',
    note: 'Reports on campaign results',
  },
  { id: 'outreach', kind: 'custom', name: 'Customer outreach', note: 'Contacts customers' },
  { id: 'contracts', kind: 'custom', name: 'Contract review', note: 'Reviews vendor contracts' },
  { id: 'data', kind: 'custom', name: 'Data analysis', note: 'Answers questions about data' },
  { id: 'other', kind: 'custom', name: 'Other agent', note: 'Performs any other task' },
];
export const KINDS_OF_AGENTS = [
  { id: 'claude', title: 'Claude agents' },
  { id: 'custom', title: 'Custom agents' },
];
