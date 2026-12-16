import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { fingerprintFile } from "../../.test-build/workbench/src/project-status.js";
import { withoutNoModelsWarning } from "./pi-stderr.mjs";

function invokeStatus(cwd, agentDir) {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(
			"pi",
			[
				"--mode",
				"rpc",
				"--no-session",
				"--no-extensions",
				"--extension",
				resolve("extensions/workbench/index.ts"),
				"--no-skills",
				"--no-prompt-templates",
				"--no-themes",
				"--no-context-files",
			],
			{
				cwd,
				env: { ...process.env, PI_OFFLINE: "1", PI_CODING_AGENT_DIR: agentDir },
				stdio: ["pipe", "pipe", "pipe"],
			},
		);
		let buffer = "";
		let stderr = "";
		const timeout = setTimeout(() => {
			child.kill("SIGKILL");
			reject(new Error(`status timed out: ${stderr}`));
		}, 15_000);
		child.stderr.setEncoding("utf8");
		child.stderr.on("data", (chunk) => {
			stderr += chunk;
		});
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk) => {
			buffer += chunk;
			while (buffer.includes("\n")) {
				const newline = buffer.indexOf("\n");
				const line = buffer.slice(0, newline);
				buffer = buffer.slice(newline + 1);
				if (!line) continue;
				const event = JSON.parse(line);
				if (event.type === "extension_ui_request" && event.method === "notify") {
					clearTimeout(timeout);
					child.kill("SIGTERM");
					resolvePromise({ event, stderr: withoutNoModelsWarning(stderr) });
					return;
				}
			}
		});
		child.once("error", reject);
		child.stdin.write(`${JSON.stringify({ type: "prompt", message: "/pi-sych-status" })}\n`);
	});
}

test("status command reports mechanical state without semantic drift claims", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "pi-sych-status-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const agentDir = await mkdtemp(join(tmpdir(), "pi-sych-agent-"));
	t.after(() => rm(agentDir, { recursive: true, force: true }));
	await writeFile(
		join(root, "PROJECT.md"),
		"# Project\n\n## Objective\nX\n## Current direction\nY\n## Definition of done\nZ\n## Previous action\nNone yet.\n## Immediate next step\nNone at present.\n",
	);
	const fingerprint = await fingerprintFile(join(root, "PROJECT.md"));
	await writeFile(
		join(root, "SYNC.json"),
		`${JSON.stringify(
			{
				version: 2,
				confirmedAt: "2026-07-28T12:00:00Z",
				artifacts: [{ path: "PROJECT.md", status: "needs-review", fingerprint }],
			},
			null,
			2,
		)}\n`,
	);
	const { event, stderr } = await invokeStatus(root, agentDir);
	assert.equal(stderr, "");
	assert.match(event.message, /Project status/);
	assert.match(event.message, /Persisted as needing review:\n- PROJECT\.md/);
	assert.match(event.message, /match their recorded hashes/);
	assert.match(event.message, /not conceptual drift/);
});

test("status command reports invalid manifests without crashing Pi", async (t) => {
	for (const [name, sync, expected] of [
		["missing SYNC", null, /SYNC\.json is unavailable/],
		["malformed JSON", "{ not valid json", /SYNC\.json JSON is invalid/],
		["missing confirmedAt", JSON.stringify({ version: 2, artifacts: [] }), /confirmedAt/],
		[
			"non-string confirmedAt",
			JSON.stringify({ version: 2, confirmedAt: 1, artifacts: [] }),
			/confirmedAt/,
		],
	])
		await t.test(name, async (t) => {
			const root = await mkdtemp(join(tmpdir(), "pi-sych-status-malformed-"));
			t.after(() => rm(root, { recursive: true, force: true }));
			const agentDir = await mkdtemp(join(tmpdir(), "pi-sych-agent-"));
			t.after(() => rm(agentDir, { recursive: true, force: true }));
			await writeFile(
				join(root, "PROJECT.md"),
				"# Project\n\n## Objective\nX\n## Current direction\nY\n## Definition of done\nZ\n## Previous action\nNone yet.\n## Immediate next step\nNone at present.\n",
			);
			if (sync !== null) await writeFile(join(root, "SYNC.json"), sync);
			await writeFile(join(root, "INBOX.md"), "- {project} Pending proposal\n");
			const { event, stderr } = await invokeStatus(root, agentDir);
			assert.equal(stderr, "");
			assert.match(event.message, /State unavailable:/);
			assert.match(event.message, expected);
			assert.match(event.message, /Pending proposal count unavailable; inbox not checked/);
		});
});
