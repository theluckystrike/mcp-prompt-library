# MCP Prompt Library

MCP Prompt Library turns your Obsidian Markdown notes into a versioned prompt and skill library with variable substitution, token budgeting, and local MCP export for Claude Code, Cursor, and Codex. You write reusable templates with `{{variable}}` placeholders once and compile ready-to-use local agent artifacts on demand. Every step runs locally in memory with zero cloud syncing and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/mcp-prompt-library/HEAD/docs/mcp-prompt-library.gif" alt="MCP Prompt Library workbench substituting template variables, tracking token budgets, diffing prompt versions, and exporting agent bundles" width="720">

## Features

### Versioned Markdown prompts with variable substitution and token budgets

<img src="https://raw.githubusercontent.com/theluckystrike/mcp-prompt-library/HEAD/docs/prompt-substitution-workbench.png" alt="MCP Prompt Library workbench rendering a Code Review prompt template with variable substitution and live token budget counter" width="720">

Reusable prompts get messy when you copy them across chat windows and manually edit project names or constraints each time. Forgetting one placeholder or blowing past a context window wastes minutes on every coding session.

MCP Prompt Library indexes Markdown prompt and skill notes from your configured vault folder. It parses `{{variable}}` and `{{variable|default}}` placeholders, flags missing required fields before export, and estimates token counts live against your budget.

The Free MIT core indexes up to 25 versioned prompts with 4,000-token budgets, live `mcp-prompt` code block previews, and one-click local `mcp-json` prompt manifest copy.

### Multi-target export for Claude Code, Cursor, and Codex

<img src="https://raw.githubusercontent.com/theluckystrike/mcp-prompt-library/HEAD/docs/multi-target-agent-export.png" alt="Multi-target export panel compiling MCP JSON, Claude Code SKILL.md, Cursor .mdc rules, and Codex JSON bundles in one pass" width="720">

Teams rarely stick to a single AI coding tool. Maintaining separate prompt copies for MCP clients, Claude Code skills, Cursor rules, and Codex bundles quickly leads to drift.

NoteMods Pro compiles one vault note into all four local targets (`mcp-json`, `claude-skill`, `cursor-mdc`, and `codex-bundle`) in a single pass. Pro also expands your library cap to 500 prompts and raises the token ceiling to 32,000 tokens with budget-safe truncation.

### Semantic prompt version diffs and direct vault bundle write-back

<img src="https://raw.githubusercontent.com/theluckystrike/mcp-prompt-library/HEAD/docs/version-diff-token-budget.png" alt="Prompt version diff ledger comparing v1.1.0 to v1.2.0 with line deltas, variable schema additions, token delta, and vault export files" width="720">

Editing a production prompt without seeing what changed makes regressions hard to spot. You want to know which lines shifted, which variables were added or removed, and how many tokens the revision added.

Pro includes a local version diff ledger that compares any previous revision against the current prompt note, reporting line changes, variable schema diffs, and exact token deltas. When you are ready to ship, Pro writes compiled MCP manifests, `SKILL.md` files, `.mdc` rules, and Codex JSON bundles straight into your vault export folder.

## Install

Install from Obsidian Community plugins by opening Settings, choosing Community plugins, selecting Browse, searching for MCP Prompt Library, and enabling it.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release. Copy those three files into `<your-vault>/.obsidian/plugins/mcp-prompt-library/`, reload Obsidian, and enable the plugin.

## Usage

Create Markdown notes in your `Prompts` folder with frontmatter fields for `id`, `title`, `version`, and `type` (`prompt` or `skill`). Write placeholders like `{{repo}}` or `{{focus|security and tests}}` directly in the note body.

Open the command palette and run Open prompt library workbench, or click the code file icon in the left ribbon. Enter key-value pairs for variables, verify the token count, and copy the rendered MCP JSON manifest.

You can also preview a prompt template inline inside any Markdown note using a `mcp-prompt` fenced code block.

```mcp-prompt
Review {{repo|notemods}} focusing on {{focus|unit tests and edge cases}}.
Return concise numbered findings with file paths.
```

Run Copy active MCP prompt JSON manifest to copy the local manifest to your clipboard, or run Export prompt bundles to vault in Pro to write every selected target artifact into your export folder.

## Settings

Open Settings and select MCP Prompt Library to adjust your defaults.

- Prompts folder sets the vault directory scanned for Markdown prompt and skill notes.
- Scope tag optionally limits indexed prompts to notes carrying a specific tag.
- Default export target picks local MCP JSON in Free or Claude Code, Cursor, and Codex formats in Pro.
- Token budget caps rendered prompt length up to 4,000 tokens in Free and 32,000 tokens in Pro.
- Export folder sets where Pro writes compiled agent bundles inside your vault.

## FAQ

### Does MCP Prompt Library send my prompts to an external server?

No. Variable substitution, token estimation, version diffing, and MCP or agent bundle export all run locally in memory. Nothing leaves your machine unless you copy or export the generated files yourself.

### What happens if a required variable is missing?

Required placeholders without a default value stay intact in the preview and appear in the missing-variables warning bar. You can see every unresolved placeholder before copying or exporting.

### Can I use MCP Prompt Library on mobile and offline?

Yes. All prompt indexing, variable rendering, and local export features work offline on both desktop and mobile vaults.

## Support

Report bugs, request new export formats, or share prompt templates on the GitHub issue tracker at `https://github.com/theluckystrike/mcp-prompt-library/issues`. Documentation and guides live at `https://notemods.com/docs/mcp-prompt-library/`.

## License

MIT License. See [LICENSE](LICENSE).

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=mcp-prompt-library&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, MCP Prompt Library makes no network requests. Sign in uses the GitHub device flow. MCP Prompt Library sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, MCP Prompt Library sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.
