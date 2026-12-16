import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import workbench, { formatDispatchWorkerOutcome } from "../../.test-build/workbench/index.js";
import { DEFAULT_CONFIG } from "../../.test-build/workbench/src/config-directory.js";
import {
	formatDispatchWorkerCallDetails,
	formatDispatchWorkerCallSummary,
	workerActivity,
} from "../../.test-build/workbench/src/worker-engine.js";

test("workbench wires status, worker, compaction, and one-shot completion reassessment", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "pi-sych-registration-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, ".pi/pi-sych"), { recursive: true });
	await writeFile(join(root, "PROJECT.md"), "# Project\n\n## Objective\n\nTest\n");
	await writeFile(
		join(root, "SYNC.json"),
		JSON.stringify({ version: 2, confirmedAt: "now", artifacts: [] }),
	);
	await writeFile(
		join(root, ".pi/pi-sych/config.json"),
		JSON.stringify({
			...DEFAULT_CONFIG,
			completionReassessment: true,
			compaction: { custom: true, thresholdTokens: 150_000 },
		}),
	);
	const previous = process.cwd();
	const previousAgentDir = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = join(root, "agent");
	process.chdir(root);
	t.after(() => {
		process.chdir(previous);
		if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
	});
	const tools = [],
		commands = new Map(),
		events = new Map();
	await workbench({
		registerTool(tool) {
			tools.push(tool);
		},
		registerCommand(name, command) {
			commands.set(name, command);
		},
		on(name, handler) {
			events.set(name, handler);
		},
	});
	assert.deepEqual(
		tools.map(({ name }) => name),
		["dispatch_worker", "project_status", "literature_search"],
	);
	assert.deepEqual([...commands.keys()], ["pi-sych-status"]);
	assert.deepEqual(
		[...events.keys()],
		[
			"before_agent_start",
			"session_start",
			"message_start",
			"agent_before_settle",
			"agent_settled",
			"session_before_compact",
		],
	);
	assert.equal(tools.find(({ name }) => name === "dispatch_worker").exposure, "model-only");
	assert.equal(
		tools.find(({ name }) => name === "project_status").parameters.properties.action.type,
		undefined,
	);
	const requests = [];
	const ctx = {
		cwd: root,
		getContextUsage: () => ({ tokens: 150_000 }),
		model: { contextWindow: 200_000 },
		isIdle: () => true,
		hasPendingMessages: () => false,
		compact: (request) => requests.push(request),
	};
	await events.get("agent_settled")({}, ctx);
	await events.get("agent_settled")({}, ctx);
	assert.equal(requests.length, 1);
	requests[0].onComplete();
	await events.get("agent_settled")({}, ctx);
	assert.equal(requests.length, 2);
	requests[1].onError(new Error("native compaction failed"));
	await events.get("agent_settled")({}, ctx);
	assert.equal(requests.length, 3);
	const statusTool = tools.find(({ name }) => name === "project_status");
	const status = await statusTool.execute("id", { action: "check" }, undefined, undefined, ctx);
	assert.match(status.content[0].text, /Project status/);
	assert.deepEqual(status.details.changed, []);
	const dispatchTool = tools.find(({ name }) => name === "dispatch_worker");
	await assert.rejects(
		dispatchTool.execute(
			"id",
			{ task: "run", expectedOutput: "report", mode: "read-only", contextFiles: [] },
			undefined,
			undefined,
			ctx,
		),
		/Worker model catalog is unavailable or invalid/,
	);
	await writeFile(
		join(root, ".pi/pi-sych/config.json"),
		JSON.stringify({
			...DEFAULT_CONFIG,
			completionReassessment: true,
			compaction: { custom: false, thresholdTokens: 150_000 },
		}),
	);
	const before = await events.get("session_before_compact")({ preparation: {} }, ctx);
	assert.equal(before, undefined);

	const prompt = await events.get("before_agent_start")({ systemPrompt: "system" }, ctx);
	assert.match(prompt.systemPrompt, /Finish the authorized request/);
	await events.get("session_start")({}, ctx);
	const beforeSettle = events.get("agent_before_settle");
	await events.get("message_start")({ message: { role: "user" } });
	const earlier = { type: "custom", customType: "other-extension", data: "keep" };
	const settledBoundary = {
		outcome: "completed",
		entries: [earlier],
		context: { pendingMessages: [], canContinue: true },
	};
	const reassessment = await beforeSettle(settledBoundary, ctx);
	assert.equal(reassessment.continue, true);
	assert.equal(reassessment.entries.length, 2);
	assert.deepEqual(reassessment.entries[0], earlier);
	const reminder = reassessment.entries[1];
	assert.equal(reminder.display, false);
	assert.match(reminder.content, /Is the user's request complete\?/);
	assert.match(reminder.content, /genuinely blocked.*within the granted authority/);
	assert.match(reminder.content, /carry on/);
	assert.match(reminder.content, /If blocked, name the blocker/);
	assert.match(reminder.content, /stop without another recap/);
	// A completed reassessment settles without requesting a second continuation.
	assert.equal(await beforeSettle(settledBoundary, ctx), undefined);

	await events.get("message_start")({ message: { role: "user" } });
	assert.equal(
		await beforeSettle(
			{ ...settledBoundary, context: { pendingMessages: [{ role: "user" }], canContinue: true } },
			ctx,
		),
		undefined,
	);
	assert.equal((await beforeSettle(settledBoundary, ctx)).continue, true);

	const dispatch = tools.find(({ name }) => name === "dispatch_worker");
	const summary = formatDispatchWorkerCallSummary({
		task: "  do\n this  ",
		expectedOutput: "brief report",
		mode: "read-only",
		contextMode: "trajectory",
		contextFiles: [],
		timeoutMs: 90_000,
		workerInstructions: "First custom line\nSecond custom line\nThird line",
	});
	assert.match(
		summary,
		/^custom-agents: First custom line \/ Second custom line[\s\S]*task: do this[\s\S]*expectedOutput: brief report[\s\S]*mode: read-only[\s\S]*context: trajectory[\s\S]*tools: read, grep, find, ls, submit_artifact[\s\S]*timeoutMs: 90000$/,
	);
	const renderArgs = {
		task: "short",
		expectedOutput: "report",
		mode: "read-only",
		contextFiles: [],
		contextMode: "trajectory",
	};
	const rendered = dispatch.renderCall(
		renderArgs,
		{ fg: (_name, text) => text, bold: (text) => text },
		{ expanded: false },
	);
	assert.ok(rendered);
	assert.match(
		rendered.render(200).join("\n"),
		/task: short[\s\S]*expectedOutput: report[\s\S]*context: trajectory/,
	);
	const expanded = dispatch.renderCall(
		renderArgs,
		{ fg: (_name, text) => text, bold: (text) => text },
		{ expanded: true },
	);
	assert.ok(expanded);
	assert.match(
		expanded.render(200).join("\n"),
		/task: short[\s\S]*expectedOutput: report[\s\S]*context: trajectory/,
	);
	const details = formatDispatchWorkerCallDetails({
		task: "inspect files",
		expectedOutput: "Findings report",
		mode: "edit",
		contextFiles: [{ path: "src/a.ts", purpose: "implementation" }],
		workerInstructions: "Use project style.\nKeep changes minimal.",
		skills: ["code"],
	});
	assert.match(
		details,
		/(?:^|\n)task: inspect files[\s\S]*expectedOutput: Findings report[\s\S]*mode: edit[\s\S]*context: clean/,
	);
	assert.ok(details.includes("contextFiles:\n  - src/a.ts\n    purpose: implementation"));
	assert.ok(details.includes("custom-agents: Use project style.\n  Keep changes minimal."));
	assert.ok(details.includes("skills:\n  - code"));
	assert.doesNotMatch(details, /^(?:modelRole|thinkingLevel|timeoutMs|remoteResearch):/m);
	assert.match(details, /tools: read, grep, find, ls, edit, write, submit_artifact/);
	const orderedArgs = {
		task: "T".repeat(90),
		expectedOutput: "O".repeat(90),
		mode: "edit",
		contextMode: "clean",
		contextFiles: [{ path: "src/a.ts", purpose: "source" }],
		skills: ["code"],
		modelRole: "fast",
		thinkingLevel: "low",
		timeoutMs: 1234,
		workerInstructions: "agent guidance",
		remoteResearch: true,
	};
	const expectedOrder = [
		"custom-agents",
		"task",
		"expectedOutput",
		"mode",
		"context",
		"tools",
		"modelRole",
		"thinkingLevel",
		"timeoutMs",
		"contextFiles",
		"skills",
		"remoteResearch",
	];
	for (const format of [formatDispatchWorkerCallSummary, formatDispatchWorkerCallDetails]) {
		const output = format(orderedArgs);
		const labels = output
			.split("\n")
			.filter((line) => !line.startsWith("  "))
			.map((line) => line.split(":", 1)[0]);
		assert.deepEqual(labels, expectedOrder);
		assert.ok(output.includes("custom-agents:"));
	}
	assert.match(formatDispatchWorkerCallSummary(orderedArgs), /task: T{57}\.\.\./);
	assert.ok(formatDispatchWorkerCallDetails(orderedArgs).includes(`task: ${orderedArgs.task}`));
	assert.equal(
		workerActivity({
			type: "tool_execution_start",
			toolName: "read",
			args: { path: "src/a.ts", offset: 20, limit: 10 },
		}),
		"read path=src/a.ts offset=20 limit=10",
	);
});

test("supervisor startup resolves the project once and uses its configured instructions", {
	skip: process.platform === "win32",
}, async (t) => {
	const root = await mkdtemp(join(tmpdir(), "pi-sych-startup-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const bin = join(root, "bin"),
		log = join(root, "git-log");
	await mkdir(bin);
	await writeFile(
		join(bin, "git"),
		`#!/bin/sh\necho call >> "$GIT_LOG"\nprintf '%s\\n' "$PROJECT_ROOT"\n`,
	);
	await chmod(join(bin, "git"), 0o755);
	await writeFile(
		join(root, "SYNC.json"),
		JSON.stringify({
			version: 2,
			confirmedAt: "now",
			artifacts: [],
			canonical: { agents: "rules.md" },
		}),
	);
	await writeFile(join(root, "rules.md"), "  Local rule.\n");
	const previous = {
		cwd: process.cwd(),
		path: process.env.PATH,
		agent: process.env.PI_CODING_AGENT_DIR,
		log: process.env.GIT_LOG,
		root: process.env.PROJECT_ROOT,
	};
	process.chdir(root);
	process.env.PATH = `${bin}${delimiter}${previous.path}`;
	process.env.PI_CODING_AGENT_DIR = join(root, "agent");
	process.env.GIT_LOG = log;
	process.env.PROJECT_ROOT = root;
	t.after(() => {
		process.chdir(previous.cwd);
		for (const [key, value] of Object.entries({
			PATH: previous.path,
			PI_CODING_AGENT_DIR: previous.agent,
			GIT_LOG: previous.log,
			PROJECT_ROOT: previous.root,
		})) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	});
	const events = new Map();
	await workbench({
		on: (name, handler) => events.set(name, handler),
		registerTool() {},
		registerCommand() {},
	});
	await writeFile(log, "");
	const start = events.get("before_agent_start");
	const prompt = await start({ systemPrompt: "system" }, { cwd: root });
	assert.match(prompt.systemPrompt, /Configured project instructions \(rules\.md\):\nLocal rule\./);
	assert.equal(await readFile(log, "utf8"), "call\n");
	const existing = await start({ systemPrompt: "Local rule." }, { cwd: root });
	assert.doesNotMatch(existing.systemPrompt, /Configured project instructions/);
});

test("workbench dispatches through Pi and reports command status failures", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "pi-sych-workbench-boundaries-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, ".pi/pi-sych"), { recursive: true });
	await writeFile(join(root, "PROJECT.md"), "# Project\n\n## Objective\n\nTest\n");
	await writeFile(
		join(root, "SYNC.json"),
		JSON.stringify({ version: 2, confirmedAt: "now", artifacts: [] }),
	);
	await writeFile(
		join(root, ".pi/pi-sych/config.json"),
		JSON.stringify({ ...DEFAULT_CONFIG, compaction: { custom: false, thresholdTokens: 150_000 } }),
	);
	const agentDir = join(root, "agent");
	await mkdir(join(agentDir, "pi-sych/worker-agent"), { recursive: true });
	await writeFile(join(agentDir, "pi-sych/worker-agent/settings.json"), "{}\n");
	await writeFile(
		join(agentDir, "pi-sych/worker-models.json"),
		JSON.stringify({
			default: "worker",
			models: { worker: { model: "test/fake", cost: "free", notes: "test model" } },
		}),
	);
	const bin = join(root, "bin");
	await mkdir(bin);
	const fakePi = join(bin, "pi");
	await writeFile(
		fakePi,
		'#!/usr/bin/env node\nconst args = process.argv.slice(2);\nconst nativeResearch = args.includes("builtin:mcp") && args.includes("builtin:codemode");\nif (!nativeResearch || !args.includes("--thinking")) process.exit(1);\nrequire("node:fs").writeFileSync(process.env.PI_SYCH_RESULT_PATH, JSON.stringify({ status: "complete", summary: "fake worker completed", files: [], limitations: ["fake limitation"] }));\nconsole.log(JSON.stringify({ type: "tool_execution_start", toolName: "read", args: { path: "PROJECT.md" } }));\n',
	);
	await chmod(fakePi, 0o755);
	const previous = {
		cwd: process.cwd(),
		agentDir: process.env.PI_CODING_AGENT_DIR,
		path: process.env.PATH,
	};
	process.env.PI_CODING_AGENT_DIR = agentDir;
	process.env.PATH = `${bin}:${previous.path}`;
	process.chdir(root);
	t.after(() => {
		process.chdir(previous.cwd);
		if (previous.agentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous.agentDir;
		if (previous.path === undefined) delete process.env.PATH;
		else process.env.PATH = previous.path;
	});
	const tools = [],
		commands = new Map(),
		events = new Map(),
		updates = [],
		notices = [];
	await workbench({
		registerTool(tool) {
			tools.push(tool);
		},
		registerCommand(name, command) {
			commands.set(name, command);
		},
		on(name, handler) {
			events.set(name, handler);
		},
	});
	assert.equal(
		await events.get("agent_before_settle")(
			{ outcome: "completed", context: { pendingMessages: [], canContinue: true } },
			{ cwd: root },
		),
		undefined,
	);
	const sessionManager = SessionManager.create(root, join(root, "sessions"));
	sessionManager.appendMessage({ role: "user", content: "Continue the task." });
	sessionManager.appendMessage({
		role: "assistant",
		content: [{ type: "toolCall", id: "dispatch-id", name: "dispatch_worker", arguments: {} }],
	});
	const ctx = {
		cwd: root,
		sessionManager,
		ui: { notify: (message, type) => notices.push({ message, type }) },
	};
	const dispatch = tools.find(({ name }) => name === "dispatch_worker");
	const outcome = await dispatch.execute(
		"dispatch-id",
		{
			task: "inspect",
			expectedOutput: "report",
			mode: "full-host",
			contextFiles: [],
			skills: ["code"],
			remoteResearch: true,
			thinkingLevel: "low",
		},
		new AbortController().signal,
		(update) => updates.push(update),
		ctx,
	);
	assert.match(outcome.content[0].text, /Worker status: complete/);
	assert.equal(outcome.details.result.summary, "fake worker completed");
	assert.match(outcome.content[0].text, /- fake limitation/);
	assert.deepEqual(updates.at(-1).details.activity, ["read path=PROJECT.md"]);
	const trajectory = await dispatch.execute(
		"dispatch-id",
		{
			task: "continue",
			expectedOutput: "report",
			mode: "full-host",
			contextMode: "trajectory",
			contextFiles: [],
			skills: ["code"],
			remoteResearch: true,
			thinkingLevel: "low",
		},
		undefined,
		undefined,
		ctx,
	);
	assert.equal(trajectory.details.result.summary, "fake worker completed");
	assert.match(
		formatDispatchWorkerCallSummary({
			task: "research",
			expectedOutput: "report",
			mode: "full-host",
			contextFiles: [],
			skills: ["research"],
			remoteResearch: true,
		}),
		/mode: full-host[\s\S]*tools: read, edit, write, bash, submit_artifact, literature_search, codemode/,
	);
	assert.match(
		formatDispatchWorkerOutcome({
			launch: { exitCode: 0, stderr: "" },
			reportedFiles: [],
			observedChangedFiles: ["scratch.md"],
			unexpectedChanges: ["scratch.md"],
		}),
		/Unexpected changes:\n- scratch.md/,
	);
	const literature = tools.find(({ name }) => name === "literature_search");
	await assert.rejects(
		literature.execute("literature-id", { query: "test" }, undefined, undefined, ctx),
		/Literature database is unavailable/,
	);
	const prompt = await events.get("before_agent_start")({ systemPrompt: "system" }, ctx);
	assert.match(prompt.systemPrompt, /test model/);
	await mkdir(join(root, "AGENTS.md"));
	await assert.rejects(
		events.get("before_agent_start")({ systemPrompt: "system" }, ctx),
		/illegal operation|EISDIR/i,
	);

	await mkdir(join(root, "INBOX.md"));
	await commands.get("pi-sych-status").handler("", ctx);
	assert.equal(notices.at(-1).type, "error");
});
