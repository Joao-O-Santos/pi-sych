# Session history examples

For an authorized current session, search narrowly for a decision that might
otherwise be lost to compaction:

```sh
node /path/to/skills/project/modules/session-history/search.mjs "$PI_SESSION_FILE" "retention period" --after 2026-01-01T00:00:00Z --limit 3 --context 1
```

Resolve the example path from the actual loaded project skill. Review the
returned dates and surrounding text; look at current project decisions before
reporting a conclusion. If the results are inconclusive, try another phrase or
a wider time window rather than assuming no decision exists.
