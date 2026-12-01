import { Modal, Notice, type App } from 'obsidian';
import {
	ALL_TARGETS,
	FREE_MAX_TOKEN_BUDGET,
	evaluateMcpPromptLibrary,
	isProTarget,
	type ExportTarget,
	type PromptLibraryReport,
} from './engine';
import type McpPromptLibraryPlugin from './main';
import {
	EXPANDED_BUDGET_PRO_LEAD,
	MULTI_TARGET_PRO_LEAD,
	VERSION_DIFF_PRO_LEAD,
	isPro,
	proNotice,
} from './pro';

export class McpPromptLibraryModal extends Modal {
	private plugin: McpPromptLibraryPlugin;
	private activePromptId = '';
	private variableValues: Record<string, string> = {};
	private selectedTargets: Set<ExportTarget>;
	private tokenBudget: number;
	private previousBody = '';
	private resultsEl: HTMLElement | null = null;
	private lastReport: PromptLibraryReport | null = null;

	constructor(app: App, plugin: McpPromptLibraryPlugin, initialPromptId = '') {
		super(app);
		this.plugin = plugin;
		this.activePromptId = initialPromptId;
		this.selectedTargets = new Set([plugin.settings.defaultTarget]);
		this.tokenBudget = plugin.settings.tokenBudget;
	}

	onOpen(): void {
		this.plugin.trackModal(this);
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('mpl-modal');
		contentEl.createEl('h2', { text: 'MCP prompt library workbench' });

		const controls = contentEl.createDiv({ cls: 'mpl-controls' });
		const idField = controls.createDiv({ cls: 'mpl-field' });
		idField.createEl('label', { text: 'Active prompt ID' });
		const idInput = idField.createEl('input', { type: 'text', value: this.activePromptId });
		idInput.addEventListener('input', () => {
			this.activePromptId = idInput.value.trim();
			this.refresh();
		});

		const budgetField = controls.createDiv({ cls: 'mpl-field' });
		budgetField.createEl('label', { text: 'Token budget' });
		const budgetInput = budgetField.createEl('input', {
			type: 'number',
			value: String(this.tokenBudget),
		});
		budgetInput.addEventListener('input', () => {
			const parsed = Number(budgetInput.value);
			if (Number.isFinite(parsed) && parsed > 0) {
				this.tokenBudget = parsed;
				if (this.tokenBudget > FREE_MAX_TOKEN_BUDGET && !isPro()) { proNotice(EXPANDED_BUDGET_PRO_LEAD); }
				this.refresh();
			}
		});

		const varField = controls.createDiv({ cls: 'mpl-field' });
		varField.createEl('label', { text: 'Variables (key=value per line)' });
		const varArea = varField.createEl('textarea', { cls: 'mpl-textarea' });
		varArea.placeholder = 'repo=notemods\nfocus=tests';
		varArea.addEventListener('input', () => {
			const next: Record<string, string> = {};
			for (const line of varArea.value.split(/\r?\n/)) {
				const idx = line.indexOf('=');
				if (idx > 0) {
					next[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
				}
			}
			this.variableValues = next;
			this.refresh();
		});

		const diffField = controls.createDiv({ cls: 'mpl-field' });
		diffField.createEl('label', { text: 'Previous revision body for diff (Pro)' });
		const diffArea = diffField.createEl('textarea', { cls: 'mpl-textarea' });
		diffArea.addEventListener('input', () => {
			this.previousBody = diffArea.value;
			if (this.previousBody.trim() && !isPro()) { proNotice(VERSION_DIFF_PRO_LEAD); }
			this.refresh();
		});

		const targetBar = contentEl.createDiv({ cls: 'mpl-target-bar' });
		targetBar.createSpan({ cls: 'mpl-label', text: 'Export targets' });
		for (const target of ALL_TARGETS) {
			const btn = targetBar.createEl('button', {
				text: target,
				cls: this.selectedTargets.has(target) ? 'mpl-pill is-active' : 'mpl-pill',
			});
			btn.addEventListener('click', () => {
				if (this.selectedTargets.has(target)) {
					if (this.selectedTargets.size > 1) this.selectedTargets.delete(target);
				} else {
					this.selectedTargets.add(target);
				}
				if (isProTarget(target) && !isPro()) { proNotice(MULTI_TARGET_PRO_LEAD); }
				btn.toggleClass('is-active', this.selectedTargets.has(target));
				this.refresh();
			});
		}

		const actions = contentEl.createDiv({ cls: 'mpl-actions' });
		const copyBtn = actions.createEl('button', { text: 'Copy MCP JSON' });
		copyBtn.addEventListener('click', () => {
			const first = this.lastReport?.artifacts[0];
			if (!first) return;
			void navigator.clipboard?.writeText(first.content);
			new Notice(`Copied ${first.filename} (${first.tokenEstimate} tokens).`);
		});

		const exportBtn = actions.createEl('button', {
			cls: 'mod-cta',
			text: 'Export prompt bundles to vault (Pro)',
		});
		exportBtn.addEventListener('click', () => {
			if (!this.lastReport) return;
			void this.plugin.exportBundlesToVault(this.lastReport);
		});

		this.resultsEl = contentEl.createDiv({ cls: 'mpl-results' });
		this.refresh();
	}

	onClose(): void {
		this.plugin.untrackModal(this);
		this.contentEl.empty();
	}

	private refresh(): void {
		if (!this.resultsEl) return;
		this.resultsEl.empty();
		const report = evaluateMcpPromptLibrary({
			notes: this.plugin.collectPromptNotes(),
			activePromptId: this.activePromptId || undefined,
			variables: this.variableValues,
			targets: [...this.selectedTargets],
			tokenBudget: this.tokenBudget,
			scopeFolder: this.plugin.settings.promptsFolder,
			scopeTag: this.plugin.settings.scopeTag,
			previousBody: this.previousBody || undefined,
			isPro: isPro(),
		});
		this.lastReport = report;

		const bar = this.resultsEl.createDiv({ cls: 'mpl-summary-bar' });
		bar.createSpan({ cls: 'mpl-stat', text: `Prompts: ${report.indexedPrompts}` });
		bar.createSpan({ cls: 'mpl-stat', text: `Budget: ${report.effectiveTokenBudget} tokens` });
		bar.createSpan({ cls: 'mpl-stat-accent', text: `Artifacts: ${report.artifacts.length}` });
		if (report.lockedFeatures.length > 0) {
			bar.createSpan({
				cls: 'mpl-stat',
				text: `Pro locked: ${report.lockedFeatures.join(', ')}`,
			});
		}

		if (!report.rendered) {
			this.resultsEl.createDiv({
				cls: 'mpl-empty',
				text: 'No prompt notes found in the configured folder.',
			});
			return;
		}

		const meta = this.resultsEl.createDiv({ cls: 'mpl-meta' });
		meta.createSpan({
			text: `Active: ${report.rendered.title} v${report.rendered.version} (${report.rendered.tokenEstimate} tokens)`,
		});
		if (report.rendered.missingVariables.length > 0) {
			meta.createSpan({
				cls: 'mpl-warn',
				text: `Missing variables: ${report.rendered.missingVariables.join(', ')}`,
			});
		}

		this.resultsEl.createEl('pre', {
			cls: 'mpl-preview',
			text: report.rendered.rendered,
		});

		if (report.versionDiff) {
			const d = report.versionDiff;
			this.resultsEl.createDiv({
				cls: 'mpl-diff-bar',
				text: `Diff ${d.fromVersion} -> ${d.toVersion}: +${d.addedLines}/-${d.removedLines} lines, token delta ${d.tokenDelta}`,
			});
		}
	}
}
