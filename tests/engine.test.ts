import { describe, expect, it } from 'vitest';
import {
	FREE_MAX_PROMPTS,
	FREE_MAX_TOKEN_BUDGET,
	diffPromptVersions,
	estimateTokens,
	evaluateMcpPromptLibrary,
	extractVariables,
	parsePromptNote,
	type PromptNoteInput,
} from '../src/engine';

const SAMPLE_NOTES: PromptNoteInput[] = [
	{
		path: 'Prompts/code-review.md',
		basename: 'code-review',
		folder: 'Prompts',
		tags: ['prompt', 'review'],
		content:
			'---\nid: code-review\nversion: 1.2.0\n---\nReview {{repo}} focusing on {{focus|security and tests}}.\nKeep findings {{tone|concise}}.',
		properties: { id: 'code-review', title: 'Code Review', version: '1.2.0', type: 'skill' },
	},
	{
		path: 'Prompts/release-notes.md',
		basename: 'release-notes',
		folder: 'Prompts',
		tags: ['prompt', 'release'],
		content: 'Draft release notes for {{product}} version {{version}} targeting {{audience|developers}}.',
		properties: { id: 'release-notes', title: 'Release Notes', version: '1.0.0', type: 'prompt' },
	},
	{
		path: 'Archive/old-prompt.md',
		basename: 'old-prompt',
		folder: 'Archive',
		tags: ['legacy'],
		content: 'Legacy prompt for {{app}}.',
		properties: { id: 'old-prompt', title: 'Old Prompt', version: '0.1.0', type: 'prompt' },
	},
];

describe('extractVariables and estimateTokens', () => {
	it('extracts required and defaulted placeholders without duplicates', () => {
		const vars = extractVariables('Check {{repo}} and {{repo}} with {{tone|brief}}.');
		expect(vars).toEqual([
			{ name: 'repo', defaultValue: null, required: true },
			{ name: 'tone', defaultValue: 'brief', required: false },
		]);
	});

	it('estimates tokens safely for empty and non-empty text', () => {
		expect(estimateTokens('')).toBe(0);
		expect(estimateTokens('   ')).toBe(0);
		expect(estimateTokens('Review this pull request carefully')).toBeGreaterThan(4);
	});
});

describe('parsePromptNote', () => {
	it('strips YAML frontmatter and extracts metadata accurately', () => {
		const item = parsePromptNote(SAMPLE_NOTES[0]!);
		expect(item.id).toBe('code-review');
		expect(item.title).toBe('Code Review');
		expect(item.version).toBe('1.2.0');
		expect(item.kind).toBe('skill');
		expect(item.body).not.toContain('---');
		expect(item.variables).toHaveLength(3);
	});
});

describe('diffPromptVersions', () => {
	it('computes line additions, removals, variable changes, and token delta', () => {
		const diff = diffPromptVersions(
			'1.0.0',
			'Review {{repo}} for {{legacy_flag}} bugs.',
			'1.1.0',
			'Review {{repo}} focusing on {{focus|tests}}.\nInclude line numbers.',
		);
		expect(diff.fromVersion).toBe('1.0.0');
		expect(diff.toVersion).toBe('1.1.0');
		expect(diff.addedLines).toBe(2);
		expect(diff.removedLines).toBe(1);
		expect(diff.addedVariables).toEqual(['focus']);
		expect(diff.removedVariables).toEqual(['legacy_flag']);
		expect(diff.tokenDelta).toBeGreaterThan(0);
	});
});

describe('evaluateMcpPromptLibrary', () => {
	it('substitutes variables with defaults and builds local mcp-json in Free mode', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'notemods-core' },
			isPro: false,
		});
		expect(report.indexedPrompts).toBe(2);
		expect(report.rendered?.valid).toBe(true);
		expect(report.rendered?.missingVariables).toEqual([]);
		expect(report.rendered?.rendered).toContain('Review notemods-core focusing on security and tests.');
		expect(report.rendered?.rendered).toContain('Keep findings concise.');
		expect(report.artifacts).toHaveLength(1);
		expect(report.artifacts[0]?.target).toBe('mcp-json');
		expect(report.artifacts[0]?.filename).toBe('code-review.mcp.json');
	});

	it('flags missing required variables and preserves placeholder text', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'release-notes',
			variables: { product: 'Bases Pivot Matrix' },
			isPro: false,
		});
		expect(report.rendered?.valid).toBe(false);
		expect(report.rendered?.missingVariables).toEqual(['version']);
		expect(report.rendered?.rendered).toContain('{{version}}');
		expect(report.rendered?.rendered).toContain('targeting developers.');
	});

	it('clamps Pro targets, token budget, and version diff in Free mode', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'demo' },
			targets: ['mcp-json', 'claude-skill', 'cursor-mdc', 'codex-bundle'],
			tokenBudget: 16000,
			previousBody: 'Old body',
			isPro: false,
		});
		expect(report.effectiveTargets).toEqual(['mcp-json']);
		expect(report.effectiveTokenBudget).toBe(FREE_MAX_TOKEN_BUDGET);
		expect(report.versionDiff).toBeNull();
		expect(report.lockedFeatures).toEqual([
			'multi-target-export',
			'expanded-library-budgets',
			'version-diff-ledger',
		]);
	});

	it('exports all four local agent targets in one pass in Pro mode', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'product-factory', focus: 'lint and types' },
			targets: ['mcp-json', 'claude-skill', 'cursor-mdc', 'codex-bundle'],
			tokenBudget: 16000,
			isPro: true,
		});
		expect(report.effectiveTargets).toEqual([
			'mcp-json',
			'claude-skill',
			'cursor-mdc',
			'codex-bundle',
		]);
		expect(report.effectiveTokenBudget).toBe(16000);
		expect(report.artifacts.map((a) => a.filename)).toEqual([
			'code-review.mcp.json',
			'code-review.SKILL.md',
			'code-review.mdc',
			'code-review.codex.json',
		]);
		expect(report.artifacts[1]?.content).toContain('# Code Review');
		expect(report.artifacts[2]?.content).toContain('alwaysApply: false');
		expect(report.artifacts[3]?.content).toContain('codex-prompt-bundle/v1');
	});

	it('computes version diff when previousBody is provided in Pro mode', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'demo' },
			previousVersion: '1.1.0',
			previousBody: 'Review {{repo}} quickly.',
			isPro: true,
		});
		expect(report.versionDiff).not.toBeNull();
		expect(report.versionDiff?.fromVersion).toBe('1.1.0');
		expect(report.versionDiff?.toVersion).toBe('1.2.0');
		expect(report.versionDiff?.addedVariables).toEqual(['focus', 'tone']);
	});

	it('caps indexed prompts at FREE_MAX_PROMPTS in Free mode and expands in Pro mode', () => {
		const many: PromptNoteInput[] = Array.from({ length: 40 }, (_, i) => ({
			path: `Prompts/p-${i}.md`,
			basename: `p-${i}`,
			folder: 'Prompts',
			tags: ['prompt'],
			content: `Prompt ${i} for {{task|demo}}.`,
			properties: { id: `p-${i}`, title: `Prompt ${i}`, version: '1.0.0' },
		}));
		const freeRep = evaluateMcpPromptLibrary({ notes: many, isPro: false });
		expect(freeRep.indexedPrompts).toBe(FREE_MAX_PROMPTS);
		expect(freeRep.promptsCapped).toBe(true);

		const proRep = evaluateMcpPromptLibrary({ notes: many, isPro: true });
		expect(proRep.indexedPrompts).toBe(40);
		expect(proRep.promptsCapped).toBe(false);
	});

	it('truncates over-budget prompts cleanly and sets truncated flag', () => {
		const longNote: PromptNoteInput = {
			path: 'Prompts/long.md',
			basename: 'long',
			folder: 'Prompts',
			tags: ['prompt'],
			content: 'word '.repeat(200),
			properties: { id: 'long', title: 'Long Prompt', version: '1.0.0' },
		};
		const report = evaluateMcpPromptLibrary({
			notes: [longNote],
			tokenBudget: 30,
			isPro: false,
		});
		expect(report.rendered?.truncated).toBe(true);
		expect(report.rendered?.rendered).toContain('[truncated to budget]');
	});

	it('filters by scopeTag case-insensitively with or without leading hash', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeTag: '#RELEASE',
			isPro: false,
		});
		expect(report.indexedPrompts).toBe(1);
		expect(report.prompts[0]?.id).toBe('release-notes');
	});

	it('handles empty note list gracefully without errors', () => {
		const report = evaluateMcpPromptLibrary({ notes: [], isPro: false });
		expect(report.indexedPrompts).toBe(0);
		expect(report.rendered).toBeNull();
		expect(report.artifacts).toEqual([]);
	});

	it('falls back to first indexed prompt if activePromptId does not match', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'nonexistent',
			variables: { repo: 'fallback-repo' },
			isPro: false,
		});
		expect(report.rendered?.promptId).toBe('code-review');
	});

	it('overrides default placeholder values when explicit variable is provided', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'vault', focus: 'performance', tone: 'detailed' },
			isPro: false,
		});
		expect(report.rendered?.rendered).toContain('focusing on performance.');
		expect(report.rendered?.rendered).toContain('Keep findings detailed.');
	});

	it('produces valid JSON in mcp-json and codex-bundle artifacts', () => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			scopeFolder: 'Prompts',
			activePromptId: 'code-review',
			variables: { repo: 'json-check' },
			targets: ['mcp-json', 'codex-bundle'],
			isPro: true,
		});
		const mcpParsed = JSON.parse(report.artifacts[0]!.content) as { schema: string; prompts: unknown[] };
		const codexParsed = JSON.parse(report.artifacts[1]!.content) as { format: string; id: string };
		expect(mcpParsed.schema).toBe('mcp-prompts/v1');
		expect(mcpParsed.prompts).toHaveLength(2);
		expect(codexParsed.format).toBe('codex-prompt-bundle/v1');
		expect(codexParsed.id).toBe('code-review');
	});
});
