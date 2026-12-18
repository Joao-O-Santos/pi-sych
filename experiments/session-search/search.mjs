#!/usr/bin/env node
// Experimental read-only branch history search; never print input on errors.
import { readFileSync } from "node:fs";

function fail() {
  throw new Error("invalid arguments or session file");
}
function instant(s) {
  if (typeof s !== "string") fail();
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d{1,3})?(Z|[+-]\d\d:\d\d)$/.exec(s);
  if (!m) fail();
  const [, y, mo, d, h, mi, sec, zone] = m;
  const days = new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate();
  if (+y < 100 || +mo < 1 || +mo > 12 || +d < 1 || +d > days || +h > 23 || +mi > 59 || +sec > 59 || (zone !== "Z" && (+zone.slice(1, 3) > 23 || +zone.slice(4) > 59))) fail();
  const value = Date.parse(s);
  if (!Number.isFinite(value)) fail();
  return value;
}
const validId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function contentValid(v) {
  return typeof v === "string" || (Array.isArray(v) && v.every((b) => obj(b) && typeof b.type === "string" && (b.type !== "text" || typeof b.text === "string")));
}
function text(v) {
  return typeof v === "string" ? v : v.filter((b) => b.type === "text").map((b) => b.text).join("\n");
}
function run(args) {
  const positional = [];
  const opts = {};
  let positionalOnly = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--" && !positionalOnly) { positionalOnly = true; continue; }
    if (!positionalOnly && a.startsWith("--")) {
      if (!["--leaf", "--after", "--before", "--role", "--limit"].includes(a) || Object.hasOwn(opts, a) || i + 1 >= args.length) fail();
      opts[a] = args[++i];
    } else positional.push(a);
  }
  if (positional.length !== 2 || !validId(opts["--leaf"]) || !positional[1].trim() || positional[1].length > 500) fail();
  const role = opts["--role"] ?? "user";
  if (!["user", "assistant"].includes(role)) fail();
  const limitString = opts["--limit"] ?? "5";
  if (!/^(?:[1-9]|1\d|20)$/.test(limitString)) fail();
  const limit = Number(limitString);
  const after = opts["--after"] === undefined ? -Infinity : instant(opts["--after"]);
  const before = opts["--before"] === undefined ? Infinity : instant(opts["--before"]);
  if (after >= before) fail();
  const lines = readFileSync(positional[0], "utf8").split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (!lines.length || lines.some((line) => !line.trim())) fail();
  const records = lines.map((line) => JSON.parse(line));
  const header = records.shift();
  if (!obj(header) || header.type !== "session" || ![2, 3].includes(header.version) || typeof header.id !== "string") fail();
  instant(header.timestamp);
  const entries = new Map();
  for (const e of records) {
    if (!obj(e) || typeof e.type !== "string" || !validId(e.id) || !(e.parentId === null || validId(e.parentId)) || entries.has(e.id)) fail();
    instant(e.timestamp);
    if (e.type === "session") fail();
    if (e.type === "message") {
      if (!obj(e.message) || typeof e.message.role !== "string" || (["user", "assistant"].includes(e.message.role) && !contentValid(e.message.content))) fail();
    }
    if (e.type === "context_edit" && (!validId(e.targetId) || !Object.hasOwn(e, "replacement") || (e.replacement !== null && (!obj(e.replacement) || !contentValid(e.replacement.content))))) fail();
    if (e.type === "compaction" && !validId(e.firstKeptEntryId)) fail();
    entries.set(e.id, e);
  }
  // Validate all paths, not just the requested branch.
  const done = new Set();
  for (const entry of entries.values()) {
    const path = new Set();
    let id = entry.id;
    while (id !== null && !done.has(id)) {
      if (path.has(id) || !entries.has(id)) fail();
      path.add(id);
      id = entries.get(id).parentId;
    }
    for (const visited of path) done.add(visited);
  }
  if (!entries.has(opts["--leaf"])) fail();
  const branch = [];
  for (let id = opts["--leaf"]; id !== null; id = entries.get(id).parentId) branch.push(entries.get(id));
  branch.reverse();
  const prior = new Set();
  const edits = new Map();
  for (const e of branch) {
    if (e.type === "context_edit") {
      if (!prior.has(e.targetId)) fail();
      edits.set(e.targetId, e.replacement === null ? null : e.replacement.content);
    }
    if (e.type === "compaction" && e.firstKeptEntryId !== e.id && !prior.has(e.firstKeptEntryId)) fail();
    prior.add(e.id);
  }
  const matches = [];
  for (const e of branch) {
    if (e.type !== "message" || e.message.role !== role || instant(e.timestamp) < after || instant(e.timestamp) >= before) continue;
    const content = edits.has(e.id) ? edits.get(e.id) : e.message.content;
    if (content === null) continue;
    const body = text(content);
    const index = body.toLowerCase().indexOf(positional[1].toLowerCase());
    if (index < 0) continue;
    // JSON escaping plus removal of control/format characters prevents terminal effects.
    const excerpt = body.slice(Math.max(0, index - 100), Math.min(body.length, index + positional[1].length + 100)).slice(0, 300).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
    matches.push({ id: e.id, timestamp: e.timestamp, role, excerpt });
  }
  for (const match of matches.slice(-limit)) console.log(JSON.stringify(match));
  console.error(`${matches.length} matches; showing ${Math.min(matches.length, limit)}. Historical matches are not current authority.`);
}
try {
  run(process.argv.slice(2));
} catch {
  console.error("search failed: invalid arguments, inaccessible file, or malformed session");
  process.exitCode = 2;
}
