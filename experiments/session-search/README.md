# Experimental session search

This standalone, non-packaged Node.js experiment reads one local Pi v2/v3
JSONL session; it does not modify it. Use only files you are authorized to
inspect. `realistic-session.jsonl` is a controlled two-turn Pi coding session,
including the prompts, tool calls and results, with provider response identifiers
removed and tool-call identifiers replaced consistently. It uses an isolated
`/tmp` workspace and contains no credentials. `agent-interaction.jsonl` is a
reduced fictional exchange; `fictional.jsonl` is a synthetic branch/edit test.

## Raw history recall

```sh
node skills/project/modules/session-history/search.mjs FILE QUERY [--after ISO] [--before ISO] [--role user|assistant] [--limit 1-20] [--context 0-3]
```

This separate Node-only CLI reads exactly the explicitly supplied regular local
file (maximum 128 MiB), without finding sessions or assuming an active leaf. It
searches original user/assistant text in all file branches, without applying
context edits or reconstructing a tree. History can be stale, edited, or from
another branch; neither a match nor its neighbours establish current authority.
Corrections may occur later. No content is injected automatically.

Queries are literal, using JavaScript Unicode case-insensitive matching; this
is not identical to the strict search's lowercasing for all Unicode text. Date
syntax follows the strict search below; `--after` is inclusive and `--before`
exclusive. Default role is `user`,
limit 5. Results are JSON lines, newest entry timestamp first (ties use later
file position), each with entry ID, JSONL line number, timestamp, role, excerpt,
truncation flags, and `before`/`after` arrays.
`--context` selects up to 3 neighbouring text-bearing user/assistant messages
on each side in file order, regardless of role, date or branch. Context starts
at the beginning of each message and may overlap across matches. Tool calls,
tool results, thinking, images and metadata are not displayed. Excerpts are
limited to 300 UTF-16 units and terminal controls sanitized; the output can
still contain sensitive conversation text. Errors do not echo paths or input.
Malformed JSON or invalid search-relevant messages fail the whole search.
For a query beginning `--`, put options first and use `-- FILE QUERY`.

## Strict branch-aware search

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

The raw search is packaged with the project skill; the strict branch-aware
search remains an experiment. Neither is a registered tool or installed command.
The strict search requires a verified leaf ID; a file's final entry is not
guaranteed to be the active leaf.
No broad history search or automatic context injection is enabled.
