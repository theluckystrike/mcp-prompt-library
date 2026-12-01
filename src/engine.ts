export type ExportTarget = 'mcp-json' | 'claude-skill' | 'cursor-mdc' | 'codex-bundle';

export const FREE_MAX_PROMPTS = 25;
export const PRO_MAX_PROMPTS = 500;
export const FREE_MAX_TOKEN_BUDGET = 4000;
export const PRO_MAX_TOKEN_BUDGET = 32000;
export const ALL_TARGETS: ExportTarget[] = [
	'mcp-json',
	'claude-skill',
	'cursor-mdc',
	'codex-bundle',
];

export interface PromptNoteInput {
	path: string;
	basename: string;
	folder: string;
	tags: string[];
	content: string;
	properties: Record<string, string | number | boolean | null | undefined>;
}

export interface PromptVariableSpec {
	name: string;
	defaultValue: string | null;
	required: boolean;
}

export interface ParsedPromptItem {
	id: string;
	title: string;
	version: string;
	kind: 'prompt' | 'skill';
	path: string;
	tags: string[];
	body: string;
	variables: PromptVariableSpec[];
	tokenEstimate: number;
}

export interface RenderedPromptResult {
	promptId: string;
	title: string;
	version: string;
	rendered: string;
	usedVariables: string[];
	missingVariables: string[];
	valid: boolean;
	tokenEstimate: number;
	truncated: boolean;
}

export interface PromptVersionDiff {
	fromVersion: string;
	toVersion: string;
	addedLines: number;
	removedLines: number;
	addedVariables: string[];
	removedVariables: string[];
	tokenDelta: number;
}

export interface ExportArtifact {
	target: ExportTarget;
	filename: string;
	content: string;
	tokenEstimate: number;
}

export interface PromptLibraryInput {
	notes: PromptNoteInput[];
	activePromptId?: string;
	variables?: Record<string, string>;
	targets?: ExportTarget[];
	tokenBudget?: number;
	scopeFolder?: string;
	scopeTag?: string;
	previousVersion?: string;
	previousBody?: string;
	isPro?: boolean;
}

export interface PromptLibraryReport {
	totalNotes: number;
	indexedPrompts: number;
	promptsCapped: boolean;
	effectiveTokenBudget: number;
	effectiveTargets: ExportTarget[];
	lockedFeatures: string[];
	prompts: ParsedPromptItem[];
	rendered: RenderedPromptResult | null;
	artifacts: ExportArtifact[];
	versionDiff: PromptVersionDiff | null;
}

export function estimateTokens(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	const words = trimmed.split(/\s+/).length;
	const charsEst = Math.ceil(trimmed.length / 4);
	return Math.max(words, charsEst);
}

function sanitizeId(raw: string): string {
	const slug = raw
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return slug || 'prompt';
}

function stripFrontmatter(content: string): string {
	const match = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
	return match ? content.slice(match[0].length).trim() : content.trim();
}

export function extractVariables(body: string): PromptVariableSpec[] {
	const seen = new Map<string, PromptVariableSpec>();
	const regex = /\{\{\s*([A-Za-z0-9_.-]+)(?:\|([^}]*))?\s*\}\}/g;
	let m: RegExpExecArray | null = regex.exec(body);
	while (m !== null) {
		const name = (m[1] ?? '').trim();
		const defVal = m[2] !== undefined ? m[2].trim() : null;
		if (name && !seen.has(name)) {
			seen.set(name, {
				name,
				defaultValue: defVal,
				required: defVal === null,
			});
		}
		m = regex.exec(body);
	}
	return [...seen.values()];
}

export function parsePromptNote(note: PromptNoteInput): ParsedPromptItem {
	const rawId = note.properties.prompt_id ?? note.properties.id ?? note.basename;
	const id = sanitizeId(typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : note.basename);
	const rawTitle = note.properties.title;
	const title =
		typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : note.basename || id;
	const rawVer = note.properties.version;
	const version =
		typeof rawVer === 'string' || typeof rawVer === 'number' ? String(rawVer).trim() || '1.0.0' : '1.0.0';
	const rawKind = note.properties.type ?? note.properties.kind;
	const kind: 'prompt' | 'skill' =
		typeof rawKind === 'string' && rawKind.trim().toLowerCase() === 'skill' ? 'skill' : 'prompt';
	const body = stripFrontmatter(note.content);
	const variables = extractVariables(body);
	return {
		id,
		title,
		version,
		kind,
		path: note.path,
		tags: [...note.tags],
		body,
		variables,
		tokenEstimate: estimateTokens(body),
	};
}

export function renderPromptTemplate(
	item: ParsedPromptItem,
	values: Record<string, string>,
	tokenBudget: number,
): RenderedPromptResult {
	const used = new Set<string>();
	const missing = new Set<string>();
	const regex = /\{\{\s*([A-Za-z0-9_.-]+)(?:\|([^}]*))?\s*\}\}/g;

	let rendered = item.body.replace(regex, (full, rawName: string, rawDef?: string) => {
		const name = rawName.trim();
		const supplied = values[name];
		if (typeof supplied === 'string' && supplied.length > 0) {
			used.add(name);
			return supplied;
		}
		if (rawDef !== undefined) {
			used.add(name);
			return rawDef.trim();
		}
		missing.add(name);
		return full;
	});

	let truncated = false;
	const budget = Math.max(16, Math.round(tokenBudget));
	if (estimateTokens(rendered) > budget) {
		const maxChars = budget * 4;
		rendered = `${rendered.slice(0, Math.max(0, maxChars - 18)).trimEnd()}\n[truncated to budget]`;
		truncated = true;
	}

	return {
		promptId: item.id,
		title: item.title,
		version: item.version,
		rendered,
		usedVariables: [...used].sort((a, b) => a.localeCompare(b)),
		missingVariables: [...missing].sort((a, b) => a.localeCompare(b)),
		valid: missing.size === 0,
		tokenEstimate: estimateTokens(rendered),
		truncated,
	};
}

export function diffPromptVersions(
	fromVersion: string,
	beforeBody: string,
	toVersion: string,
	afterBody: string,
): PromptVersionDiff {
	const beforeLines = beforeBody.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
	const afterLines = afterBody.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
	const beforeSet = new Set(beforeLines);
	const afterSet = new Set(afterLines);

	let addedLines = 0;
	for (const line of afterLines) {
		if (!beforeSet.has(line)) addedLines += 1;
	}
	let removedLines = 0;
	for (const line of beforeLines) {
		if (!afterSet.has(line)) removedLines += 1;
	}

	const beforeVars = new Set(extractVariables(beforeBody).map((v) => v.name));
	const afterVars = new Set(extractVariables(afterBody).map((v) => v.name));
	const addedVariables = [...afterVars].filter((v) => !beforeVars.has(v)).sort((a, b) => a.localeCompare(b));
	const removedVariables = [...beforeVars].filter((v) => !afterVars.has(v)).sort((a, b) => a.localeCompare(b));

	return {
		fromVersion: fromVersion || '1.0.0',
		toVersion: toVersion || '1.0.0',
		addedLines,
		removedLines,
		addedVariables,
		removedVariables,
		tokenDelta: estimateTokens(afterBody) - estimateTokens(beforeBody),
	};
}

function isTarget(val: string): val is ExportTarget {
	return (
		val === 'mcp-json' ||
		val === 'claude-skill' ||
		val === 'cursor-mdc' ||
		val === 'codex-bundle'
	);
}

export function isProTarget(target: ExportTarget): boolean {
	return target !== 'mcp-json';
}

function buildTargetArtifact(
	target: ExportTarget,
	prompts: ParsedPromptItem[],
	active: ParsedPromptItem,
	rendered: RenderedPromptResult,
): ExportArtifact {
	if (target === 'mcp-json') {
		const payload = {
			schema: 'mcp-prompts/v1',
			activePrompt: {
				name: active.id,
				title: active.title,
				version: active.version,
				description: `${active.kind} ${active.title} v${active.version}`,
				arguments: active.variables.map((v) => ({
					name: v.name,
					required: v.required,
					default: v.defaultValue,
				})),
				rendered: rendered.rendered,
			},
			prompts: prompts.map((p) => ({
				name: p.id,
				title: p.title,
				version: p.version,
				kind: p.kind,
				arguments: p.variables.map((v) => ({
					name: v.name,
					required: v.required,
					default: v.defaultValue,
				})),
			})),
		};
		const content = JSON.stringify(payload, null, 2);
		return {
			target,
			filename: `${active.id}.mcp.json`,
			content,
			tokenEstimate: estimateTokens(content),
		};
	}

	if (target === 'claude-skill') {
		const content = [
			'---',
			`name: ${active.id}`,
			`description: ${active.title} (v${active.version})`,
			'---',
			'',
			`# ${active.title}`,
			'',
			rendered.rendered,
		].join('\n');
		return {
			target,
			filename: `${active.id}.SKILL.md`,
			content,
			tokenEstimate: estimateTokens(content),
		};
	}

	if (target === 'cursor-mdc') {
		const content = [
			'---',
			`description: ${active.title} (v${active.version})`,
			'alwaysApply: false',
			'---',
			'',
			rendered.rendered,
		].join('\n');
		return {
			target,
			filename: `${active.id}.mdc`,
			content,
			tokenEstimate: estimateTokens(content),
		};
	}

	const codexPayload = {
		format: 'codex-prompt-bundle/v1',
		id: active.id,
		title: active.title,
		version: active.version,
		tokens: rendered.tokenEstimate,
		instructions: rendered.rendered,
	};
	const content = JSON.stringify(codexPayload, null, 2);
	return {
		target,
		filename: `${active.id}.codex.json`,
		content,
		tokenEstimate: estimateTokens(content),
	};
}

export function evaluateMcpPromptLibrary(input: PromptLibraryInput): PromptLibraryReport {
	const pro = Boolean(input.isPro);
	const lockedFeatures: string[] = [];

	const requestedTargetsRaw =
		input.targets && input.targets.length > 0 ? input.targets.filter(isTarget) : (['mcp-json'] as ExportTarget[]);
	const dedupedTargets: ExportTarget[] = [];
	for (const t of requestedTargetsRaw) {
		if (!dedupedTargets.includes(t)) dedupedTargets.push(t);
	}
	const requestedTargets: ExportTarget[] = dedupedTargets.length > 0 ? dedupedTargets : ['mcp-json'];

	let effectiveTargets: ExportTarget[] = requestedTargets;
	if (!pro && requestedTargets.some(isProTarget)) {
		effectiveTargets = ['mcp-json'];
		lockedFeatures.push('multi-target-export');
	}

	const maxBudget = pro ? PRO_MAX_TOKEN_BUDGET : FREE_MAX_TOKEN_BUDGET;
	const rawBudget = Number(input.tokenBudget);
	const requestedBudget = Number.isFinite(rawBudget) && rawBudget > 0 ? Math.round(rawBudget) : FREE_MAX_TOKEN_BUDGET;
	if (!pro && requestedBudget > FREE_MAX_TOKEN_BUDGET) {
		lockedFeatures.push('expanded-library-budgets');
	}
	const effectiveTokenBudget = Math.max(16, Math.min(requestedBudget, maxBudget));

	const scopeFolder = (input.scopeFolder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const scopeTag = (input.scopeTag ?? '').trim().replace(/^#/, '').toLowerCase();

	const notes = Array.isArray(input.notes) ? input.notes : [];
	const filtered = notes.filter((n) => {
		if (scopeFolder) {
			const nf = n.folder.replace(/^\/+|\/+$/g, '');
			if (nf !== scopeFolder && !nf.startsWith(`${scopeFolder}/`)) return false;
		}
		if (scopeTag) {
			if (!n.tags.some((t) => t.replace(/^#/, '').toLowerCase() === scopeTag)) return false;
		}
		return true;
	});

	const maxPrompts = pro ? PRO_MAX_PROMPTS : FREE_MAX_PROMPTS;
	const promptsCapped = filtered.length > maxPrompts;
	if (!pro && promptsCapped && !lockedFeatures.includes('expanded-library-budgets')) {
		lockedFeatures.push('expanded-library-budgets');
	}
	const prompts = filtered
		.slice(0, maxPrompts)
		.map(parsePromptNote)
		.sort((a, b) => a.id.localeCompare(b.id));

	const active =
		(input.activePromptId
			? prompts.find((p) => p.id === sanitizeId(input.activePromptId ?? ''))
			: undefined) ?? prompts[0];

	let rendered: RenderedPromptResult | null = null;
	const artifacts: ExportArtifact[] = [];
	let versionDiff: PromptVersionDiff | null = null;

	if (active) {
		rendered = renderPromptTemplate(active, input.variables ?? {}, effectiveTokenBudget);
		for (const target of effectiveTargets) {
			artifacts.push(buildTargetArtifact(target, prompts, active, rendered));
		}
		if (typeof input.previousBody === 'string' && input.previousBody.trim().length > 0) {
			if (pro) {
				versionDiff = diffPromptVersions(
					input.previousVersion ?? '0.9.0',
					input.previousBody,
					active.version,
					active.body,
				);
			} else {
				lockedFeatures.push('version-diff-ledger');
			}
		}
	}

	return {
		totalNotes: notes.length,
		indexedPrompts: prompts.length,
		promptsCapped,
		effectiveTokenBudget,
		effectiveTargets,
		lockedFeatures,
		prompts,
		rendered,
		artifacts,
		versionDiff,
	};
}
