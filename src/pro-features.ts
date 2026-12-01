import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'multi-target-export',
		line: 'Export prompts and skills to MCP JSON, Claude Code SKILL.md, Cursor .mdc rules, and Codex bundles in one pass.',
		gate: { file: 'src/modal.ts', text: 'if (isProTarget(target) && !isPro()) { proNotice(MULTI_TARGET_PRO_LEAD); }' },
	},
	{
		id: 'version-diff-ledger',
		line: 'Compare prompt revisions with line deltas, variable schema additions or removals, and token count changes.',
		gate: { file: 'src/modal.ts', text: 'if (this.previousBody.trim() && !isPro()) { proNotice(VERSION_DIFF_PRO_LEAD); }' },
	},
	{
		id: 'expanded-library-budgets',
		line: 'Index up to 500 versioned prompts with 32,000-token budgets and automatic budget-safe truncation.',
		gate: { file: 'src/modal.ts', text: 'if (this.tokenBudget > FREE_MAX_TOKEN_BUDGET && !isPro()) { proNotice(EXPANDED_BUDGET_PRO_LEAD); }' },
	},
	{
		id: 'vault-bundle-writeback',
		line: 'Write compiled MCP manifests, Claude Code skills, Cursor rules, and Codex bundles straight into your vault.',
		gate: { file: 'src/main.ts', text: 'if (!isPro()) { proNotice(WRITEBACK_PRO_LEAD); return; }' },
	},
];
