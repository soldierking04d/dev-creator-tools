# Share AGENTS.md between Codex and Claude Code

> Keep one set of repository instructions, test what each assistant loads and troubleshoot nested rules that disappear in a monorepo.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=agents-md-codex-claude-shared-config#agent-auditor)

## Find the first instruction that diverged

A translation catalog keeps reverting after a successful edit. One assistant changes a source message and runs the generator. Another edits the generated French file directly. Both show the requested sentence in a preview. The next build erases the second change. Before blaming the generator, ask each assistant where a translation belongs and what command rebuilds the catalog.

Investigate the answers against the repository. Locate the package script that writes the generated files. Check whether the apparent source is itself produced from another package. Then look for separate instructions that name different source directories. The technical fix may be a single changed message, but the repeated failure comes from two competing descriptions of ownership.

Choose one tracked document for the shared decisions. For this example, AGENTS.md holds the source location, the regeneration command and a check for translated output. Tool-specific preferences can live separately. A personal preference for concise replies should never be the reason a contributor learns a different build procedure.

## Choose a loading strategy explicitly

Codex discovers project guidance along the path from the project root to its working directory. In a given directory, AGENTS.override.md takes priority over AGENTS.md, followed by configured fallback names. At most one file from that directory enters the chain. Guidance nearer the working directory can override earlier guidance. Starting in a package can therefore produce a different result from starting at the root.

Claude Code documents direct AGENTS.md support beginning with version 2.1.277. Under its documented default selection, a project CLAUDE.md or CLAUDE.local.md in the working directory or above it can cause Claude to use Claude-specific files instead. Settings and whether the built-in support is enabled also matter. Check the installed client before assuming that both assistants see the same text.

Use just the first part of this sample in AGENTS.md. If your Claude setup needs an explicit import, put the final import line in a separate CLAUDE.md beside it. Keep any required Claude-specific guidance there as well. Do not paste the import into AGENTS.md itself. Replace the sample paths and package commands with ones you have verified.

```markdown
# AGENTS.md at the repository root

## Translation catalog
- Source messages live in messages/source.json.
- Run npm run build:messages from the repository root to regenerate catalogs.
- Never edit files under generated/messages by hand.
- Run npm run test:messages and inspect the rendered plural forms.
- For changes inside packages/editor, read packages/editor/WORKFLOW.md first.

# In a separate root CLAUDE.md, when an explicit import is needed:

@AGENTS.md
```

## Test root and package sessions separately

Open fresh sessions at the root and ask each assistant to identify the editable file, describe the build and name the evidence it would collect. Request a read-only answer first. Compare the answer with the package scripts and inspect the loaded instruction sources where the client exposes them. In Claude Code, /memory helps identify which files contributed instructions.

Repeat inside packages/editor. Suppose the editor has a workflow for checking a compact toolbar at narrow widths. That check belongs in a package document because an unrelated backend change never needs it. The root rule names the workflow explicitly so a session started above the package has a reason to open it. Neither client needs to guess that a plain WORKFLOW.md has special discovery semantics.

Now make a harmless change in a disposable checkout. Choose a message with singular and plural variants. Rebuild from the documented directory, inspect both forms in the editor and run the generator again. A second build that produces additional differences can indicate unstable output, stale inputs or a missing generation step. Resolve that before treating the command as a dependable handoff.

## Diagnose missing guidance without adding copies

If Codex misses the root policy, check the detected project boundary, the launch directory and any same-directory override. Review the configured project document size limit when long files appear truncated. A document that works in a tiny fixture may be cut short after other instructions consume the available budget.

If only one developer sees different Claude behavior, compare local instruction filenames and project instruction settings. A private CLAUDE.local.md can change file selection even though the shared branch is identical. Ask the developer to inspect the loaded filenames without sharing private file contents. Once you establish the cause, choose a supported loading mode or an explicit import and repeat the same translation task.

Finish by removing duplicate build instructions from old contributor notes or linking those notes to the authoritative section. Keep automated generation checks in continuous integration. A clear shared file makes the intended workflow discoverable, while a reproducible build catches a contributor who missed it.

## Verification checklist

- Verify the sample commands against the package manifest before adding them to repository guidance.
- Start both clients from the root and from the editor package, then compare their proposed source files.
- Inspect any override or local file that changes which instructions are selected without copying its private contents.
- Regenerate the catalog twice and confirm that translated forms survive a clean build and a fresh session.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=agents-md-codex-claude-shared-config)

## Frequently asked questions

### Do I always need a CLAUDE.md wrapper?

No. A compatible Claude Code setup can read AGENTS.md directly. Use a wrapper when you need an explicit import or additional Claude-specific guidance. Check what the client actually loaded after changing the layout.

### Will a nested AGENTS.md always apply from the repository root?

Do not assume that. Codex builds its initial project chain toward the working directory. Claude can discover some nested instructions as it reads files. A root pointer to a required package workflow makes the dependency explicit.

### Where should a temporary release exception live?

Put a short-lived exception in the specific task or a dated release document with an owner and removal condition. Leaving it in permanent shared guidance can quietly change unrelated work long after the release is over.

## Technical references

- [OpenAI guidance for AGENTS.md](https://developers.openai.com/codex/guides/agents-md/)

- [Claude Code project instructions and imports](https://code.claude.com/docs/en/memory)

## Related guides

- [Codex CLI noninteractive CI recipes for dependable JSON reviews](https://soldierking04d.github.io/dev-creator-tools/guides/codex-cli-noninteractive-ci-recipes.md)
- [Stateless agents with a write-ahead work log](https://soldierking04d.github.io/dev-creator-tools/guides/stateless-multi-agent-wal-memory.md)
- [Use a 3 KB handoff to reduce context drift](https://soldierking04d.github.io/dev-creator-tools/guides/stop-llm-context-rot-3kb-budget.md)
