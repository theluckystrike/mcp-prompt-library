import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { evaluateMcpPromptLibrary, type PromptNoteInput } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_NOTES: PromptNoteInput[] = [
	{
		path: 'Prompts/code-review.md',
		basename: 'code-review',
		folder: 'Prompts',
		tags: ['prompt', 'review'],
		content:
			'Review {{repo}} focusing on {{focus|security and tests}}.\nReturn concise actionable bullet items.',
		properties: { id: 'code-review', title: 'Code Review', version: '1.2.0', type: 'skill' },
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'multi-target-export': (el) => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			variables: { repo: 'notemods-core' },
			targets: ['mcp-json', 'claude-skill', 'cursor-mdc', 'codex-bundle'],
			isPro: true,
		});
		demoText(
			el,
			'Compiled four local agent artifacts in one pass.',
			report.artifacts.map((a) => `${a.filename} (${a.tokenEstimate} tokens)`).join('\n'),
		);
	},
	'version-diff-ledger': (el) => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			variables: { repo: 'notemods-core' },
			previousVersion: '1.1.0',
			previousBody: 'Review {{repo}} for bugs.',
			isPro: true,
		});
		const diff = report.versionDiff;
		demoText(
			el,
			'Semantic revision diff between v1.1.0 and v1.2.0.',
			diff
				? `+${diff.addedLines}/-${diff.removedLines} lines | +vars: ${diff.addedVariables.join(', ')} | token delta: ${diff.tokenDelta}`
				: '',
		);
	},
	'expanded-library-budgets': (el) => {
		demoText(
			el,
			'Expanded library and token ceiling.',
			'Free: 25 prompts, 4,000 tokens | Pro: 500 prompts, 32,000 tokens',
		);
	},
	'vault-bundle-writeback': (el) => {
		const report = evaluateMcpPromptLibrary({
			notes: SAMPLE_NOTES,
			variables: { repo: 'notemods-core' },
			targets: ['claude-skill'],
			isPro: true,
		});
		demoText(el, 'SKILL.md artifact ready for vault write-back.', report.artifacts[0]?.content ?? '');
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
