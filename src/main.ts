import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	evaluateMcpPromptLibrary,
	type PromptLibraryReport,
	type PromptNoteInput,
} from './engine';
import { McpPromptLibraryModal } from './modal';
import {
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
	WRITEBACK_PRO_LEAD,
	bindPro,
	bindWhatPro,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
} from './pro';
import {
	DEFAULT_SETTINGS,
	McpPromptLibrarySettingTab,
	normalizeSettings,
	type McpPromptLibrarySettings,
} from './settings';
import { openWhatPro } from './what-pro';
import WHATS_NEW from './whats-new.json';

const PRO_TICK_MS = 6 * 60 * 60 * 1000;

export default class McpPromptLibraryPlugin extends Plugin {
	settings: McpPromptLibrarySettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: McpPromptLibrarySettingTab | null = null;
	readonly openModals = new Set<Modal>();
	private noteBodies = new Map<string, string>();

	trackModal(modal: Modal): void {
		this.openModals.add(modal);
	}

	untrackModal(modal: Modal): void {
		this.openModals.delete(modal);
	}

	async onload(): Promise<void> {
		this.hello = setupHello(this, WHATS_NEW);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new McpPromptLibrarySettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('file-code', 'Open prompt library workbench', () => {
			void this.openLibraryModal();
		});

		this.addCommand({
			id: 'open-mcp-prompt-library',
			name: 'Open prompt library workbench',
			callback: () => {
				void this.openLibraryModal();
			},
		});

		this.addCommand({
			id: 'copy-mcp-prompt-manifest',
			name: 'Copy active MCP prompt JSON manifest',
			callback: () => {
				void this.copyCurrentManifest();
			},
		});

		this.addCommand({
			id: 'export-mcp-prompt-bundles',
			name: 'Export prompt bundles to vault',
			callback: () => {
				void this.refreshNoteCacheAndExport();
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => this.openWhatPro(),
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.registerMarkdownCodeBlockProcessor('mcp-prompt', (source, el) => {
			const wrap = el.createDiv({ cls: 'mpl-embed' });
			const report = evaluateMcpPromptLibrary({
				notes: [
					{
						path: 'inline.md',
						basename: 'inline-prompt',
						folder: '',
						tags: ['prompt'],
						content: source,
						properties: { id: 'inline-prompt', title: 'Inline prompt', version: '1.0.0' },
					},
				],
				tokenBudget: this.settings.tokenBudget,
				isPro: isPro(),
			});
			if (report.rendered) {
				wrap.createDiv({
					cls: 'mpl-meta',
					text: `Tokens: ${report.rendered.tokenEstimate} / ${report.effectiveTokenBudget}`,
				});
				wrap.createEl('pre', { cls: 'mpl-preview', text: report.rendered.rendered });
			}
		});

		this.registerInterval(
			window.setInterval(() => {
				void pro.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		this.noteBodies.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
	}

	async openLibraryModal(): Promise<void> {
		await this.refreshNoteBodies();
		const active = this.app.workspace.getActiveFile();
		const initialId = active ? active.basename : '';
		new McpPromptLibraryModal(this.app, this, initialId).open();
	}

	openWhatPro(): void {
		openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
	}

	async refreshNoteBodies(): Promise<void> {
		const files = this.app.vault.getMarkdownFiles();
		for (const file of files) {
			const content = await this.app.vault.cachedRead(file);
			this.noteBodies.set(file.path, content);
		}
	}

	collectPromptNotes(): PromptNoteInput[] {
		const files = this.app.vault.getMarkdownFiles();
		return files.map((file) => {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<
				string,
				string | number | boolean | null | undefined
			>;
			const tags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			const fmTags = fm.tags;
			if (typeof fmTags === 'string') {
				tags.push(fmTags.replace(/^#/, ''));
			} else if (Array.isArray(fmTags)) {
				for (const item of fmTags) {
					if (typeof item === 'string') tags.push(item.replace(/^#/, ''));
				}
			}
			const folder = file.parent ? file.parent.path : '';
			return {
				path: file.path,
				basename: file.basename,
				folder,
				tags,
				content: this.noteBodies.get(file.path) ?? '',
				properties: fm,
			};
		});
	}

	evaluateCurrentLibrary(): PromptLibraryReport {
		return evaluateMcpPromptLibrary({
			notes: this.collectPromptNotes(),
			targets: [this.settings.defaultTarget],
			tokenBudget: this.settings.tokenBudget,
			scopeFolder: this.settings.promptsFolder,
			scopeTag: this.settings.scopeTag,
			isPro: isPro(),
		});
	}

	async copyCurrentManifest(): Promise<void> {
		await this.refreshNoteBodies();
		const report = this.evaluateCurrentLibrary();
		const first = report.artifacts[0];
		if (!first) {
			new Notice('No prompt notes found to copy.');
			return;
		}
		await navigator.clipboard?.writeText(first.content);
		new Notice(`Copied ${first.filename} (${first.tokenEstimate} tokens).`);
	}

	async refreshNoteCacheAndExport(): Promise<void> {
		await this.refreshNoteBodies();
		const report = this.evaluateCurrentLibrary();
		await this.exportBundlesToVault(report);
	}

	async exportBundlesToVault(report: PromptLibraryReport): Promise<void> {
		if (!isPro()) { proNotice(WRITEBACK_PRO_LEAD); return; }
		const folder = normalizePath(this.settings.exportFolder || 'PromptExports');
		await this.ensureFolder(folder);
		for (const artifact of report.artifacts) {
			const outPath = normalizePath(`${folder}/${artifact.filename}`);
			await this.upsertFile(outPath, artifact.content);
		}
		new Notice(`Exported ${report.artifacts.length} prompt artifact(s) to ${folder}.`);
	}

	private async ensureFolder(folderPath: string): Promise<void> {
		if (!this.app.vault.getAbstractFileByPath(folderPath)) {
			await this.app.vault.createFolder(folderPath);
		}
	}

	private async upsertFile(filePath: string, content: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(filePath);
		if (existing instanceof TFile) {
			await this.app.vault.modify(existing, content);
		} else {
			await this.app.vault.create(filePath, content);
		}
	}

	async loadSettings(): Promise<void> {
		const raw = (await this.loadData()) as Partial<McpPromptLibrarySettings> | null;
		this.settings = normalizeSettings(raw);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
