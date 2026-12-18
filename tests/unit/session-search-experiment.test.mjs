import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const script = "experiments/session-search/search.mjs";
const fixture = "experiments/session-search/fictional.jsonl";
function search(query, ...args) {
	return spawnSync(process.execPath, [script, fixture, query, ...args], { encoding: "utf8" });
}
function ids(result) {
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim()
		? result.stdout
				.trim()
				.split("\n")
				.map((line) => JSON.parse(line).id)
		: [];
}
test("branch edits apply across compaction, but not to another branch", () => {
	assert.deepEqual(ids(search("violet", "--leaf", "u3")), []);
	assert.deepEqual(ids(search("golden", "--leaf", "u3")), ["u1"]);
	assert.deepEqual(ids(search("violet", "--leaf", "alt")), ["u1"]);
	assert.deepEqual(ids(search("violet", "--leaf", "u3", "--role", "assistant")), []);
	assert.deepEqual(ids(search("violet", "--leaf", "alt", "--role", "assistant")), ["a1"]);
	assert.deepEqual(ids(search("comet", "--leaf", "u3")), []);
	assert.deepEqual(ids(search("fictional internal", "--leaf", "alt", "--role", "assistant")), []);
});
test("realistic agent session searches user corrections across tool calls", () => {
	const path = "experiments/session-search/realistic-session.jsonl";
	const run = (...args) =>
		spawnSync(process.execPath, [script, path, "empty", "--leaf", "1dd765a2", ...args], {
			encoding: "utf8",
		});
	assert.deepEqual(ids(run()), ["676fc6e9", "b17cb212"]);
	assert.deepEqual(ids(run("--after", "2026-12-18T12:45:00.285Z")), ["b17cb212"]);
	assert.deepEqual(ids(run("--before", "2026-12-18T12:45:00.285Z")), ["676fc6e9"]);
	assert.deepEqual(ids(run("--role", "assistant")), ["bcd8bd0e", "1dd765a2"]);
});
test("fictional live agent interaction preserves correction and date boundaries", () => {
	const path = "experiments/session-search/agent-interaction.jsonl";
	const run = (...args) =>
		spawnSync(process.execPath, [script, path, "kite", "--leaf", "a2", ...args], {
			encoding: "utf8",
		});
	assert.deepEqual(ids(run()), ["u1", "u2"]);
	assert.deepEqual(ids(run("--after", "2026-12-18T12:41:21.035Z")), ["u2"]);
	assert.deepEqual(ids(run("--before", "2026-12-18T12:41:21.035Z")), ["u1"]);
	assert.deepEqual(ids(run("--role", "assistant")), ["a1", "a2"]);
});
test("date instants and inclusive/exclusive boundaries", () => {
	assert.deepEqual(
		ids(
			search(
				"moon",
				"--leaf",
				"u3",
				"--after",
				"2025-01-01T00:00:00Z",
				"--before",
				"2025-01-01T00:00:01Z",
			),
		),
		["u2"],
	);
	assert.deepEqual(
		ids(search("moon", "--leaf", "u3", "--before", "2024-12-31T19:00:00-05:00")),
		[],
	);
	assert.equal(search("moon", "--leaf", "u3", "--after", "2025-01-01T00:00:00").status, 2);
	assert.equal(search("moon", "--leaf", "u3", "--after", "2025-02-30T00:00:00Z").status, 2);
});
test("explicit leaf, literal query, bounded output and limit", () => {
	assert.equal(search("moon").status, 2);
	assert.equal(search("moon", "--leaf", "missing").status, 2);
	assert.deepEqual(ids(search(".*", "--leaf", "u3")), []);
	assert.deepEqual(
		ids(
			spawnSync(process.execPath, [script, "--leaf", "u3", "--", fixture, "--leaf"], {
				encoding: "utf8",
			}),
		),
		[],
	);
	assert.deepEqual(ids(search("lantern", "--leaf", "u3", "--limit", "1")), ["u3"]);
	assert.equal(search("moon", "--leaf", "u3", "--limit", "21").status, 2);
});
test("malformed files fail without exposing input", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-search-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const original = readFileSync(fixture, "utf8");
		const lines = original.trimEnd().split("\n");
		const cases = [
			`${original}{secret malformed`,
			`${original}${lines[1]}\n`,
			original.replace('"parentId":"a1"', '"parentId":"missing"'),
			original.replace('"parentId":null', '"parentId":"u1"'),
			original.replace('"replacement":null', '"replacement":{"secret":"x"}'),
		];
		for (const data of cases) {
			writeFileSync(path, data);
			const result = spawnSync(process.execPath, [script, path, "secret", "--leaf", "u3"], {
				encoding: "utf8",
			});
			assert.equal(result.status, 2);
			assert.equal(result.stdout, "");
			assert.doesNotMatch(result.stderr, /secret|malformed session.*\{/);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
test("assistant replacements follow Pi's content wrapper", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-search-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const original = readFileSync(fixture, "utf8");
		writeFileSync(
			path,
			original.replace(
				'"replacement":null',
				'"replacement":{"content":[{"type":"text","text":"The lantern is green."}]}',
			),
		);
		const run = (query, leaf) =>
			spawnSync(process.execPath, [script, path, query, "--leaf", leaf, "--role", "assistant"], {
				encoding: "utf8",
			});
		assert.deepEqual(ids(run("green", "u3")), ["a1"]);
		assert.deepEqual(ids(run("violet", "u3")), []);
		assert.deepEqual(ids(run("violet", "alt")), ["a1"]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
test("unrelated bashExecution messages without content remain valid", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-search-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const rows = readFileSync(fixture, "utf8").trimEnd().split("\n").map(JSON.parse);
		rows.push({
			type: "message",
			id: "shell",
			parentId: "u3",
			timestamp: "2025-01-01T00:00:08Z",
			message: { role: "bashExecution", command: "example", output: "not searched" },
		});
		writeFileSync(path, `${rows.map(JSON.stringify).join("\n")}\n`);
		const result = spawnSync(process.execPath, [script, path, "lantern", "--leaf", "shell"], {
			encoding: "utf8",
		});
		assert.deepEqual(ids(result), ["u1", "u3"]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
test("excerpts are bounded and terminal controls sanitized", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-search-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const rows = readFileSync(fixture, "utf8").trimEnd().split("\n").map(JSON.parse);
		rows[1].message.content = `${"a".repeat(400)}needle\u001b[31m\u202e${"z".repeat(400)}`;
		writeFileSync(path, `${rows.map(JSON.stringify).join("\n")}\n`);
		const result = spawnSync(process.execPath, [script, path, "needle", "--leaf", "alt"], {
			encoding: "utf8",
		});
		assert.equal(result.status, 0);
		const match = JSON.parse(result.stdout);
		assert.ok(match.excerpt.length <= 300);
		assert.equal(match.excerpt.includes("\u001b"), false);
		assert.equal(match.excerpt.includes("\u202e"), false);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

const historyScript = "skills/project/modules/session-history/search.mjs";
function history(path, query, ...args) {
	return spawnSync(process.execPath, [historyScript, path, query, ...args], { encoding: "utf8" });
}
function results(result) {
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim() ? result.stdout.trim().split("\n").map(JSON.parse) : [];
}
test("raw recall finds corrections and bounded conversation without a leaf", () => {
	const path = "experiments/session-search/realistic-session.jsonl";
	const run = history(path, "EMPTY", "--context", "1");
	const rows = results(run);
	assert.equal(rows.length, 2);
	assert.match(rows[0].excerpt, /use zero/);
	assert.match(rows[0].before[0].excerpt, /return .null/);
	assert.match(rows[0].after[0].excerpt, /return .0/);
	assert.doesNotMatch(run.stdout, /fictional-call|toolCall|thinking/);
	assert.match(run.stderr, /stale, edited, or from another branch/);
	assert.equal(results(history(path, "empty", "--limit", "1"))[0].timestamp, rows[0].timestamp);
	assert.equal(results(history(path, "empty", "--role", "assistant")).length, 2);
	assert.equal(
		results(history(path, "empty", "--after", "2026-12-18T07:45:00.285-05:00")).length,
		1,
	);
	assert.equal(
		results(history(path, "empty", "--before", "2026-12-18T13:45:00.285+01:00")).length,
		1,
	);
	assert.equal(results(history(path, ".*")).length, 0);
});
test("raw recall ignores tree edits and sanitizes bounded decoded text", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-history-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const rows = readFileSync(fixture, "utf8").trimEnd().split("\n").map(JSON.parse);
		rows[1].message.content = `escaped "needle"\n\u001b[31m\u202e${"x".repeat(900)}`;
		writeFileSync(path, `${rows.map(JSON.stringify).join("\n")}\n`);
		const found = results(history(path, '"needle"', "--context", "3"));
		assert.equal(found.length, 1);
		assert.ok(found[0].excerpt.length <= 300);
		assert.equal(JSON.stringify(found).includes("\u001b"), false);
		assert.equal(JSON.stringify(found).includes("\u202e"), false);
		assert.ok(results(history(fixture, "violet")).length > 0);
		assert.equal(results(history(fixture, "golden")).length, 0);
		writeFileSync(path, "{private-secret malformed");
		const bad = history(path, "private-secret");
		assert.equal(bad.status, 2);
		assert.equal(bad.stdout, "");
		assert.doesNotMatch(bad.stderr, /private-secret/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
test("raw recall locates Unicode matches and marks truncated long excerpts", () => {
	const dir = mkdtempSync(join(tmpdir(), "session-history-test-"));
	try {
		const path = join(dir, "data.jsonl");
		const rows = readFileSync(fixture, "utf8").trimEnd().split("\n").map(JSON.parse);
		rows[1].message.content = `${"İ".repeat(400)}needle${"z".repeat(400)}`;
		rows[3].timestamp = rows[1].timestamp;
		rows[3].message.content = rows[1].message.content;
		writeFileSync(path, `${rows.map(JSON.stringify).join("\n")}\n`);
		const matches = results(history(path, "needle"));
		assert.equal(matches.length, 2);
		assert.notEqual(matches[0].id, matches[1].id);
		assert.notEqual(matches[0].line, matches[1].line);
		assert.ok(matches[0].excerpt.includes("needle"));
		assert.equal(matches[0].truncatedBefore, true);
		assert.equal(matches[0].truncatedAfter, true);
		rows[1].message.content = `prefix ${"x".repeat(500)} suffix`;
		writeFileSync(path, `${rows.map(JSON.stringify).join("\n")}\n`);
		const long = results(history(path, "x".repeat(500)))[0];
		assert.equal(long.excerpt.length, 300);
		assert.equal(long.truncatedAfter, true);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
test("raw recall rejects invalid options and bounds", () => {
	for (const args of [
		["--context", "4"],
		["--limit", "21"],
		["--role", "tool"],
		["--after", "2025-02-30T00:00:00Z"],
		["--after", "2025-01-01T00:00:00"],
		["--unknown", "secret"],
		["--limit", "1", "--limit", "2"],
	]) {
		const result = history(fixture, "secret", ...args);
		assert.equal(result.status, 2);
		assert.equal(result.stdout, "");
		assert.doesNotMatch(result.stderr, /secret/);
	}
});
