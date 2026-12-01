import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import {
	FREE_MAX_TOKEN_BUDGET,
	PRO_MAX_TOKEN_BUDGET,
	type ExportTarget,
} from './engine';
import type McpPromptLibraryPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface McpPromptLibrarySettings {
	promptsFolder: string;
	scopeTag: string;
	defaultTarget: ExportTarget;
	tokenBudget: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: McpPromptLibrarySettings = {
	promptsFolder: 'Prompts',
	scopeTag: '',
	defaultTarget: 'mcp-json',
	tokenBudget: FREE_MAX_TOKEN_BUDGET,
	exportFolder: 'PromptExports',
};

const VALID_TARGETS = new Set<ExportTarget>([
	'mcp-json',
	'claude-skill',
	'cursor-mdc',
	'codex-bundle',
]);

function isTarget(val: unknown): val is ExportTarget {
	return typeof val === 'string' && VALID_TARGETS.has(val as ExportTarget);
}

export function normalizeSettings(
	raw: Partial<McpPromptLibrarySettings> | null | undefined,
): McpPromptLibrarySettings {
	const target = isTarget(raw?.defaultTarget)
		? raw.defaultTarget
		: DEFAULT_SETTINGS.defaultTarget;
	const rawBudget = Number(raw?.tokenBudget);
	const tokenBudget = Number.isFinite(rawBudget)
		? Math.max(64, Math.min(PRO_MAX_TOKEN_BUDGET, Math.round(rawBudget)))
		: DEFAULT_SETTINGS.tokenBudget;

	return {
		promptsFolder: typeof raw?.promptsFolder === 'string' ? raw.promptsFolder.trim() : DEFAULT_SETTINGS.promptsFolder,
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim() : '',
		defaultTarget: target,
		tokenBudget,
		exportFolder:
			typeof raw?.exportFolder === 'string' && raw.exportFolder.trim()
				? raw.exportFolder.trim()
				: DEFAULT_SETTINGS.exportFolder,
	};
}

export class McpPromptLibrarySettingTab extends PluginSettingTab {
	private plugin: McpPromptLibraryPlugin;

	constructor(app: App, plugin: McpPromptLibraryPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Prompt library defaults',
				items: [
					{
						name: 'Prompts folder',
						desc: 'Vault folder scanned for versioned Markdown prompts and skills.',
						control: { type: 'text', key: 'promptsFolder', placeholder: 'Prompts' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'prompt' },
					},
					{
						name: 'Default export target',
						desc: 'Free exports local MCP JSON. Pro adds Claude Code skills, Cursor rules, and Codex bundles.',
						control: {
							type: 'dropdown',
							key: 'defaultTarget',
							options: {
								'mcp-json': 'MCP JSON manifest (free)',
								'claude-skill': 'Claude Code SKILL.md (pro)',
								'cursor-mdc': 'Cursor .mdc rule (pro)',
								'codex-bundle': 'Codex JSON bundle (pro)',
							},
						},
					},
					{
						name: 'Token budget',
						desc: 'Maximum estimated tokens per rendered prompt (up to 4,000 free, 32,000 Pro).',
						control: { type: 'text', key: 'tokenBudget', placeholder: '4000' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes compiled agent prompt bundles.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'PromptExports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		if (key === 'tokenBudget') return String(this.plugin.settings.tokenBudget);
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === 'defaultTarget' && isTarget(value)) {
			this.plugin.settings.defaultTarget = value;
		} else if (key === 'tokenBudget' && typeof value === 'string') {
			const parsed = Number(value);
			if (Number.isFinite(parsed)) this.plugin.settings.tokenBudget = parsed;
		} else if (typeof value === 'string') {
			if (key === 'promptsFolder') this.plugin.settings.promptsFolder = value;
			else if (key === 'scopeTag') this.plugin.settings.scopeTag = value;
			else if (key === 'exportFolder') this.plugin.settings.exportFolder = value;
		}
		this.plugin.settings = normalizeSettings(this.plugin.settings);
		await this.plugin.saveSettings();
	}
}
