import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const cli = resolve("skills/project/modules/session-history/search.mjs");
const header = { type: "session", version: 3, id: "synthetic", timestamp: "2025-01-01T00:00:00Z" };
const message = (id, timestamp, role, content, extra = {}) => ({
	type: "message",
	id,
	timestamp,
	message: { role, content },
	...extra,
});

function fixture(t, rows) {
	const dir = mkdtempSync(join(tmpdir(), "history-blackbox-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const path = join(dir, "history.jsonl");
	writeFileSync(path, [header, ...rows].map((row) => JSON.stringify(row)).join("\n") + "\n");
	return path;
}

function run(...args) {
	return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

function search(path, query, ...options) {
	const result = run(path, query, ...options);
	assert.equal(result.status, 0, result.stderr);
	const lines = result.stdout.trim() ? result.stdout.trim().split("\n") : [];
	return { rows: lines.map((line) => JSON.parse(line)), stderr: result.stderr };
}

test("literal case-insensitive recall defaults to user and sorts by timestamp, not file order", (t) => {
	const path = fixture(t, [
		message("late", "2025-01-03T00:00:00Z", "user", "Recall A.*B literally"),
		message("assistant", "2025-01-04T00:00:00Z", "assistant", "a.*b assistant"),
		message("regex-only", "2025-01-05T00:00:00Z", "user", "aXYZb is not the literal"),
		message("early", "2025-01-02T00:00:00Z", "user", [{ type: "text", text: "a.*b in a block" }]),
	]);
	const { rows } = search(path, "A.*B");
	assert.deepEqual(
		rows.map((r) => r.id),
		["late", "early"],
	);
	assert.deepEqual(
		rows.map((r) => r.line),
		[2, 5],
	);
	assert.deepEqual(
		rows.map((r) => r.role),
		["user", "user"],
	);
	assert.equal(rows[0].timestamp, "2025-01-03T00:00:00Z");
	for (const row of rows) {
		assert.match(row.excerpt.toLowerCase(), /a\.\*b/);
		assert.equal(typeof row.truncatedBefore, "boolean");
		assert.equal(typeof row.truncatedAfter, "boolean");
		assert.deepEqual(row.before, []);
		assert.deepEqual(row.after, []);
	}
	assert.deepEqual(
		search(path, "a.*b", "--role", "assistant").rows.map((r) => r.id),
		["assistant"],
	);
	assert.deepEqual(search(path, "no such phrase").rows, []);
});

test("date bounds compare instants, include after and exclude before", (t) => {
	const path = fixture(t, [
		message("old", "2025-04-01T09:59:59Z", "user", "milestone"),
		message("start", "2025-04-01T12:00:00+02:00", "user", "milestone"),
		message("inside", "2025-04-01T10:59:59Z", "user", "milestone"),
		message("end", "2025-04-01T12:00:00+01:00", "user", "milestone"),
	]);
	const { rows } = search(
		path,
		"milestone",
		"--after",
		"2025-04-01T10:00:00Z",
		"--before",
		"2025-04-01T11:00:00Z",
	);
	assert.deepEqual(
		rows.map((r) => r.id),
		["inside", "start"],
	);
});

test("context follows file order, crosses date bounds, and excludes non-text and other roles", (t) => {
	const path = fixture(t, [
		message("neighbor-before", "2025-01-01T00:00:00Z", "assistant", "earlier conversation"),
		message("tool", "2025-01-01T01:00:00Z", "toolResult", "secret needle"),
		message("thinking", "2025-01-01T02:00:00Z", "assistant", [
			{ type: "thinking", thinking: "needle" },
			{ type: "toolCall", name: "needle" },
		]),
		message("match", "2025-01-02T00:00:00Z", "user", "needle in scope"),
		message("neighbor-after", "2025-01-03T00:00:00Z", "assistant", [
			{ type: "text", text: "later conversation" },
		]),
	]);
	const { rows } = search(
		path,
		"needle",
		"--after",
		"2025-01-02T00:00:00Z",
		"--before",
		"2025-01-03T00:00:00Z",
		"--context",
		"3",
	);
	assert.deepEqual(
		rows.map((r) => r.id),
		["match"],
	);
	assert.equal(rows[0].before.length, 1);
	assert.equal(rows[0].after.length, 1);
	assert.match(JSON.stringify(rows[0].before[0]), /earlier conversation/);
	assert.match(JSON.stringify(rows[0].after[0]), /later conversation/);
	assert.deepEqual(search(path, "secret", "--role", "assistant").rows, []);
});

test("limits default to five and accept both endpoints", (t) => {
	const rows = Array.from({ length: 22 }, (_, i) =>
		message(`m${i}`, new Date(Date.UTC(2025, 0, 1, 0, 0, i)).toISOString(), "user", "needle"),
	);
	const path = fixture(t, rows);
	assert.deepEqual(
		search(path, "needle").rows.map((r) => r.id),
		["m21", "m20", "m19", "m18", "m17"],
	);
	assert.deepEqual(
		search(path, "needle", "--limit", "1").rows.map((r) => r.id),
		["m21"],
	);
	assert.equal(search(path, "needle", "--limit", "20").rows.length, 20);
});

test("long matching text yields bounded excerpts and truthful truncation", (t) => {
	const path = fixture(t, [
		message("middle", "2025-01-01T00:00:00Z", "user", "a".repeat(500) + "needle" + "b".repeat(500)),
		message("short", "2025-01-02T00:00:00Z", "user", "needle"),
	]);
	const { rows } = search(path, "needle");
	const short = rows.find((r) => r.id === "short");
	const middle = rows.find((r) => r.id === "middle");
	assert.equal(short.excerpt, "needle");
	assert.equal(short.truncatedBefore, false);
	assert.equal(short.truncatedAfter, false);
	assert.ok(middle.excerpt.length <= 300);
	assert.ok(middle.excerpt.includes("needle"));
	assert.ok(middle.truncatedBefore || middle.truncatedAfter);
});

test("raw branches and edits remain searchable with a warning", (t) => {
	const path = fixture(t, [
		message("root", "2025-01-01T00:00:00Z", "user", "original fossil", { parentId: null }),
		message("branch-a", "2025-01-02T00:00:00Z", "user", "branch fossil", { parentId: "root" }),
		message("branch-b", "2025-01-03T00:00:00Z", "user", "edited fossil", { parentId: "root" }),
	]);
	const { rows, stderr } = search(path, "fossil");
	assert.deepEqual(
		rows.map((r) => r.id),
		["branch-b", "branch-a", "root"],
	);
	assert.ok(stderr.trim(), "raw history caveat must be visible on stderr");
});

test("invalid arguments fail with status 2 without echoing private arguments", (t) => {
	const path = fixture(t, []);
	const privateQuery = "private-query-84bf11";
	const cases = [
		[path, ""],
		[path, privateQuery, "--role", "tool"],
		[path, privateQuery, "--limit", "0"],
		[path, privateQuery, "--limit", "21"],
		[path, privateQuery, "--limit", "1.5"],
		[path, privateQuery, "--context", "-1"],
		[path, privateQuery, "--context", "4"],
		[path, privateQuery, "--after", "not-a-date"],
		[path, privateQuery, "--before"],
		[path, privateQuery, "--unknown"],
	];
	for (const args of cases) {
		const result = run(...args);
		assert.equal(result.status, 2, `invalid option: ${args.slice(2).join(" ")}`);
		assert.equal(result.stdout, "");
		assert.ok(result.stderr.trim());
		assert.ok(!result.stderr.includes(privateQuery));
		assert.ok(!result.stderr.includes(path));
	}
});
