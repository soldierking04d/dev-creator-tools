# Use a 3 KB handoff to reduce context drift

> Replace an expanding debugging transcript with a byte-checked handoff that preserves the latest evidence, a rejected hypothesis and one next experiment.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stop-llm-context-rot-3kb-budget#agent-auditor)

## When a rejected theory keeps coming back

A mobile reader opens on the wrong chapter after a restart. The first debugging session suspects that the app stores the wrong chapter number. A trace later shows the correct value in storage. Several screens of logs follow. By the next session, the assistant is proposing another rewrite of the storage layer. Somewhere in the handoff, an early guess acquired more prominence than the observation that ruled it out.

You can treat this as a retrieval problem. A new collaborator needs a small set of current facts and a way to inspect the underlying evidence. They rarely need every failed experiment in chronological order. A short handoff makes it easier to notice when a theory has outlived its evidence and when two apparently consistent observations refer to different builds.

Use 3,000 UTF-8 bytes as an editorial constraint for the working summary. This is a convenient target for the example. It has no special relationship to a model’s context window, its tokenizer or a guaranteed level of accuracy. A smaller or larger budget can work if the next person can reconstruct the decision.

## Give every line a distinct job

Create handoff.md with one line for each field in the checker below. Goal describes what a reader should see after reopening the app. Revision identifies the tested build and any relevant uncommitted change. Observed records a specific sequence and outcome. Ruled out names a hypothesis and the observation that weakens it. Evidence points to the smallest useful artifact. Next describes one experiment and the distinction it should reveal.

For the reader bug, write that reopening chapter seven briefly shows seven before returning to chapter one. Record that storage contained seven immediately before the visible jump. Link to the test trace around the navigation event. Ask the next worker to compare the timestamps of state restoration and the initial chapter selection callback.

Run the checker from the directory containing the handoff. It measures bytes before decoding, so punctuation, multilingual text and line endings count exactly as stored. It also rejects an empty field or a duplicate heading. A passing result says nothing about the truth of the claims inside.

```python
from pathlib import Path
import sys

limit = 3000
raw = Path("handoff.md").read_bytes()
if len(raw) > limit:
    sys.exit(f"Over budget by {len(raw) - limit} bytes")

lines = raw.decode("utf-8").splitlines()
required = ("Goal", "Revision", "Observed", "Ruled out", "Evidence", "Next")
for key in required:
    values = [line.partition(":")[2].strip()
              for line in lines if line.startswith(key + ":")]
    if len(values) != 1 or not values[0]:
        sys.exit(f"Expected exactly one nonempty {key} line")
print(f"Handoff fits: {len(raw)} of {limit} bytes")
```

## Cut the transcript without losing the decision

Begin with the longest pasted artifact. A trace containing thousands of unrelated rendering events can become a reference to one test case and the event interval that matters. Preserve the event order in plain language. If the trace will expire, save a small sanitized fixture in a location the next worker can access before deleting the excerpt from the summary.

Compress debate by recording the decision and its reversal condition. The current evidence rules out an incorrect stored value during this particular restart. It does not rule out a write failure on another device or a second write after navigation. That qualification is worth keeping. It prevents a concise summary from turning a narrow observation into a universal claim.

Remove repeated instructions already supplied by the project. Keep unusual constraints that change the experiment, such as having to simulate a cold launch instead of merely hiding the reader. If the handoff still exceeds the limit, separate unrelated investigations. Two active bugs with different reproduction steps deserve separate summaries and a small index.

## Measure whether the next session improves

Try a blind restart. Give a fresh worker only the project instructions and the handoff. Ask what is known, which conclusion remains uncertain and what action would discriminate between the remaining explanations. A useful answer should mention event ordering and the visible chapter change. If the worker starts by redesigning persistence, inspect the wording of the rejection and verify the evidence link.

Run the proposed experiment in a development build. If delaying the default chapter callback prevents the jump, record that result alongside the build revision. A timing change can mask a race, so keep the causal claim tentative until a deterministic test controls both event orders. Replace the previous Next line with that test and move the old experiment into the history.

Periodically check the burden of using the summary. Count unnecessary repeat investigations and the number of artifacts a new worker opens before its first useful action. If everyone needs the same missing detail, spend some of the budget on it. The point of compression is faster, more accurate recovery.

## Verification checklist

- Measure the saved file as bytes, including line endings, and confirm each required field occurs once.
- Open the referenced evidence from the receiving workspace and verify that it corresponds to the recorded revision.
- Ask a fresh reader to state the rejected hypothesis and its exact limits without seeing the earlier discussion.
- Check that the next experiment distinguishes two plausible explanations and can run without a production account.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stop-llm-context-rot-3kb-budget)

## Frequently asked questions

### Why count bytes instead of words?

Bytes are easy to measure consistently on disk across languages. Word boundaries vary, and model token counts depend on the tokenizer. Use the provider’s own accounting when you need a cost estimate or a context limit.

### What belongs outside the handoff?

Keep full traces, lengthy design discussions and completed experiments in durable references with appropriate access controls. Preserve enough information in the summary to decide which reference matters without loading all of them.

### What if two agents update the summary together?

Assign one editor or require a version check before replacement. Parallel workers can submit independent observations for that editor to reconcile. A strict size limit cannot prevent the last writer from accidentally erasing another worker’s discovery.

## Technical references

- [Python pathlib file operations](https://docs.python.org/3/library/pathlib.html)

- [Claude context windows](https://platform.claude.com/docs/en/build-with-claude/context-windows)

## Related guides

- [Claude Code subagent context isolation when two reviewers disagree](https://soldierking04d.github.io/dev-creator-tools/guides/claude-code-subagent-context-isolation.md)
- [Fix Cursor indexing gaps in a large monorepo without hiding source](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-large-monorepo-indexing-fix.md)
- [Compress MCP tool schemas without changing which calls are valid](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-tool-schema-token-compression.md)
- [Share AGENTS.md between Codex and Claude Code](https://soldierking04d.github.io/dev-creator-tools/guides/agents-md-codex-claude-shared-config.md)
- [Build a token budget for noisy MCP tools](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-server-token-cost-circuit-breaker.md)
