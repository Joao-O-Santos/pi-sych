# Experimental session search

This standalone, non-packaged Node.js experiment reads one local Pi v2/v3
JSONL session; it does not modify it. Use only files you are authorized to
inspect. `realistic-session.jsonl` is a controlled two-turn Pi coding session,
including the prompts, tool calls and results, with provider response identifiers
removed and tool-call identifiers replaced consistently. It uses an isolated
`/tmp` workspace and contains no credentials. `agent-interaction.jsonl` is a
reduced fictional exchange; `fictional.jsonl` is a synthetic branch/edit test.

```sh
node experiments/session-search/search.mjs FILE QUERY --leaf ENTRY_ID [--after ISO] [--before ISO] [--role user|assistant] [--limit 1-20]
```

The query is a nonempty case-insensitive literal (maximum 500 UTF-16 code
units). For a query beginning `--`, put all options first, then `-- FILE
QUERY`. Default role is `user`, default limit is 5. The required leaf is an
explicit tree position, not necessarily a terminal node; there is no latest-line
fallback. Timestamps require `YYYY-MM-DDTHH:mm:ss`, optional 1–3 fractional
second digits, and `Z` or a numeric `±HH:mm` offset. `--after` is inclusive and
`--before` exclusive; both compare entry timestamps as instants. Results are
the last matching entries in branch order, one JSON object per line, with
bounded, control-character-sanitized excerpts; a count goes to stderr. Errors
are intentionally generic to avoid echoing session content or paths.

The search walks ancestry, rejects duplicate IDs and broken or cyclic parent
chains, and applies the latest branch-local context edit even to historical
entries before compaction. Omitted entries are not searched; replacements are.
Only user/assistant text is searched, not thinking, tools, images, summaries or
other metadata. Compaction does not hide historical entries: raw historical
matches **do not establish current authority** or prove what the model can
currently see. This is not a reconstruction of current model context. Edits on
other branches do not apply. This experimental parser validates the tree and
search-relevant fields, not every Pi extension schema; v1 migration is not
supported. It loads the whole file into memory and is not designed for
untrusted huge files. Excerpts may still contain sensitive text; handle output
accordingly.

## Experiment evidence

Date-boundary checks passed for five real local sessions, using each file's
last recorded entry as a candidate leaf, not a verified active leaf. No real
session content was copied into the repository. The test fixture above is a
separate controlled session. A one-file, eight-run warm-cache comparison found
median times of 1.5 ms for `rg -l` raw text discovery, 46 ms for the earlier
Python raw-branch prototype, and 41 ms for this Node branch/edit-aware search.
These are not equivalent operations or a general benchmark: `rg` does not
parse the tree, timestamps, or context edits.

This remains an experiment, not a registered tool, installed command, packaged
resource, or supervisor instruction. The caller must obtain and verify the
relevant leaf ID; a file's final entry is not guaranteed to be the active leaf.
No broad history search or automatic context injection is enabled.
