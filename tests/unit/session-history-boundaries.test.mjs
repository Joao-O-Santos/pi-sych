import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(
	new URL("../../skills/project/modules/session-history/search.mjs", import.meta.url),
);
const header = { type: "session", version: 3, id: "synthetic", timestamp: "2025-01-01T00:00:00Z" };

function fixture(records) {
	const dir = mkdtempSync(path.join(tmpdir(), "session-history-boundaries-"));
	const file = path.join(dir, "session.jsonl");
	writeFileSync(
		file,
		[header, ...records].map((record) => JSON.stringify(record)).join("\n") + "\n",
	);
	return { file, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function message(id, timestamp, role, content) {
	return { type: "message", id, timestamp, message: { role, content } };
}

function run(file, ...args) {
	return spawnSync(process.execPath, [cli, file, ...args], { encoding: "utf8" });
}

function lines(result) {
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trimEnd()
		? result.stdout
				.trimEnd()
				.split("\n")
				.map((line) => JSON.parse(line))
		: [];
}

test("literal Unicode, punctuation, and JSON escaping survive search and excerpts", (t) => {
	const f = fixture([
		message(
			"escape",
			"2025-01-01T00:00:00Z",
			"user",
			'Need \\"quotes\\", \\\\ slash, tab\\t and newline\\n; café ＡＢＣ 😀?',
		),
		message("assistant", "2025-01-01T00:00:01Z", "assistant", "CAFÉ ＡＢＣ 😀?"),
	]);
	t.after(f.cleanup);
	const found = lines(run(f.file, "CAFÉ ＡＢＣ 😀?"));
	assert.deepEqual(
		found.map((item) => item.id),
		["escape"],
	);
	assert.match(found[0].excerpt, /quotes/);
	assert.equal(lines(run(f.file, "😀?")).length, 1);
	assert.deepEqual(lines(run(f.file, "cafe")), []);
});

test("date bounds are inclusive after, exclusive before; equal timestamps tie by file order", (t) => {
	const f = fixture([
		message("older", "2025-01-01T00:00:00Z", "user", "needle"),
		message("tie-first", "2025-01-02T00:00:00Z", "user", "needle"),
		message("tie-second", "2025-01-02T00:00:00Z", "user", "needle"),
		message("later", "2025-01-03T00:00:00Z", "user", "needle"),
	]);
	t.after(f.cleanup);
	const result = lines(
		run(f.file, "needle", "--after", "2025-01-02T00:00:00Z", "--before", "2025-01-03T00:00:00Z"),
	);
	assert.deepEqual(
		result.map((item) => item.id),
		["tie-second", "tie-first"],
	);
});

test("defaults to user messages and five newest results; explicit role and limit apply", (t) => {
	const f = fixture(
		Array.from({ length: 7 }, (_, i) =>
			message(`m${i}`, `2025-02-01T00:00:0${i}Z`, i === 3 ? "assistant" : "user", "match"),
		),
	);
	t.after(f.cleanup);
	assert.deepEqual(
		lines(run(f.file, "match")).map((item) => item.id),
		["m6", "m5", "m4", "m2", "m1"],
	);
	assert.deepEqual(
		lines(run(f.file, "match", "--role", "assistant", "--limit", "1")).map((item) => item.id),
		["m3"],
	);
});

test("context uses adjacent raw text messages in file order beyond date bounds; nontext blocks are ignored", (t) => {
	const f = fixture([
		message("before", "2025-01-01T00:00:00Z", "assistant", [
			{ type: "image", data: "secret" },
			{ type: "text", text: "prior" },
		]),
		message("hit", "2025-01-02T00:00:00Z", "user", [
			{ type: "image", data: "needle" },
			{ type: "text", text: "needle" },
		]),
		message("after", "2025-01-03T00:00:00Z", "assistant", "following"),
	]);
	t.after(f.cleanup);
	const result = lines(
		run(
			f.file,
			"needle",
			"--after",
			"2025-01-02T00:00:00Z",
			"--before",
			"2025-01-03T00:00:00Z",
			"--context",
			"1",
		),
	);
	assert.equal(result.length, 1);
	assert.deepEqual(
		result[0].before.map((item) => item.id),
		["before"],
	);
	assert.deepEqual(
		result[0].after.map((item) => item.id),
		["after"],
	);
	assert.doesNotMatch(JSON.stringify(result), /secret/);
});

test("raw branch and context-edit records do not suppress earlier searchable content", (t) => {
	const f = fixture([
		message("kept", "2025-01-01T00:00:00Z", "user", "distinctive earlier phrase"),
		{ type: "branch", branch: "other" },
		{ type: "context_edit", entries: [{ type: "exclude", id: "kept" }] },
	]);
	t.after(f.cleanup);
	assert.equal(lines(run(f.file, "distinctive earlier phrase"))[0].id, "kept");
});

test("invalid dates, options, malformed JSON, and private control characters fail safely", (t) => {
	const f = fixture([
		message("private", "2025-01-01T00:00:00Z", "user", "needle SECRET\u0001\u001b[31m"),
	]);
	t.after(f.cleanup);
	for (const args of [
		["needle", "--after", "not-a-date"],
		["needle", "--before", "2025-01-01"],
		["needle", "--limit", "21"],
		["needle", "--role", "system"],
		["needle", "--context", "4"],
	]) {
		const result = run(f.file, ...args);
		assert.equal(result.status, 2);
		for (const sensitive of ["SECRET", "needle", "\u0001", "\u001b"]) {
			assert.equal((result.stdout + result.stderr).includes(sensitive), false);
		}
	}
	const malformed = mkdtempSync(path.join(tmpdir(), "session-history-malformed-"));
	t.after(() => rmSync(malformed, { recursive: true, force: true }));
	const file = path.join(malformed, "bad.jsonl");
	writeFileSync(file, `${JSON.stringify(header)}\n{bad SECRET\u0001\n`);
	const result = run(file, "needle");
	assert.equal(result.status, 2);
	for (const sensitive of ["SECRET", "\u0001"]) {
		assert.equal((result.stdout + result.stderr).includes(sensitive), false);
	}
});

test("matching excerpts stay within 300 UTF-16 code units and report truncation", (t) => {
	const f = fixture([
		message("long", "2025-01-01T00:00:00Z", "user", `${"x".repeat(350)} needle ${"y".repeat(350)}`),
	]);
	t.after(f.cleanup);
	const [result] = lines(run(f.file, "needle"));
	assert.ok(result.excerpt.length <= 300);
	assert.equal(result.truncatedBefore, true);
	assert.equal(result.truncatedAfter, true);
});
