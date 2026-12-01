import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import McpPromptLibraryPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro } from '../src/pro';
import manifest from '../manifest.json';

describe('McpPromptLibraryPlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			promptsFolder: '  Agents/Prompts  ',
			scopeTag: '  skill  ',
			defaultTarget: 'claude-skill',
			tokenBudget: 999999,
			exportFolder: '  Exports/MCP  ',
		});
		expect(normalized.promptsFolder).toBe('Agents/Prompts');
		expect(normalized.scopeTag).toBe('skill');
		expect(normalized.defaultTarget).toBe('claude-skill');
		expect(normalized.tokenBudget).toBe(32000);
		expect(normalized.exportFolder).toBe('Exports/MCP');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new McpPromptLibraryPlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.defaultTarget).toBe('mcp-json');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates current library without throwing on empty vault', async () => {
		const app = new App();
		const plugin = new McpPromptLibraryPlugin(app, manifest);
		await plugin.onload();
		const report = plugin.evaluateCurrentLibrary();
		expect(report.indexedPrompts).toBe(0);
		expect(report.rendered).toBeNull();
		plugin.onunload();
	});
});
