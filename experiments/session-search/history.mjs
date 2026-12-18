#!/usr/bin/env node
// Raw file-order history recall, deliberately independent of the session tree.
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

function fail() { throw new Error("invalid input"); }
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
const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clean = (s) => s.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
function readBounded(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    const maxSize = 128 * 1024 * 1024;
    if (!stat.isFile() || stat.size > maxSize) fail();
    const buffer = Buffer.alloc(stat.size + 1);
    let used = 0;
    while (used < buffer.length) {
      const n = readSync(fd, buffer, used, buffer.length - used, null);
      if (!n) break;
      used += n;
    }
    if (used === buffer.length) fail();
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, used));
  } finally { closeSync(fd); }
}
function run(args) {
  const positional = [], opts = {};
  let positionalOnly = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--" && !positionalOnly) { positionalOnly = true; continue; }
    if (!positionalOnly && a.startsWith("--")) {
      if (!["--after", "--before", "--role", "--limit", "--context"].includes(a) || Object.hasOwn(opts, a) || i + 1 >= args.length) fail();
      opts[a] = args[++i];
    } else positional.push(a);
  }
  if (positional.length !== 2 || !positional[1].trim() || positional[1].length > 500) fail();
  const role = opts["--role"] ?? "user";
  if (!["user", "assistant"].includes(role)) fail();
  const limit = opts["--limit"] ?? "5", context = opts["--context"] ?? "0";
  if (!/^(?:[1-9]|1\d|20)$/.test(limit) || !/^[0-3]$/.test(context)) fail();
  const after = opts["--after"] === undefined ? -Infinity : instant(opts["--after"]);
  const before = opts["--before"] === undefined ? Infinity : instant(opts["--before"]);
  if (after >= before) fail();
  const lines = readBounded(positional[0]).split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (!lines.length || lines.some((line) => !line.trim())) fail();
  const records = lines.map((line) => JSON.parse(line));
  const header = records.shift();
  if (!obj(header) || header.type !== "session" || ![2, 3].includes(header.version) || typeof header.id !== "string") fail();
  instant(header.timestamp);
  const messages = [];
  for (const [position, e] of records.entries()) {
    if (!obj(e) || typeof e.type !== "string") fail();
    if (e.type !== "message") continue;
    if (!obj(e.message) || typeof e.message.role !== "string") fail();
    if (!["user", "assistant"].includes(e.message.role)) continue;
    if (typeof e.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(e.id)) fail();
    const time = instant(e.timestamp), content = e.message.content;
    if (!(typeof content === "string" || (Array.isArray(content) && content.every((b) => obj(b) && typeof b.type === "string" && (b.type !== "text" || typeof b.text === "string"))))) fail();
    const body = typeof content === "string" ? content : content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    if (!body) continue;
    messages.push({ id: e.id, line: position + 2, timestamp: e.timestamp, role: e.message.role, time, body });
  }
  // Literal Unicode-insensitive matching retains offsets in the original text.
  const query = new RegExp(positional[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu");
  const matches = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i], index = m.body.search(query);
    if (m.role === role && m.time >= after && m.time < before && index >= 0) matches.push({ i, index, time: m.time });
  }
  matches.sort((a, b) => b.time - a.time || b.i - a.i);
  const excerpt = (m, index = 0) => {
    const start = Math.max(0, index - (positional[1].length > 200 ? 0 : 100));
    const end = Math.min(m.body.length, start + 300);
    return { id: m.id, line: m.line, timestamp: m.timestamp, role: m.role, excerpt: clean(m.body.slice(start, end)), truncatedBefore: start > 0, truncatedAfter: end < m.body.length };
  };
  for (const match of matches.slice(0, Number(limit))) {
    const i = match.i, n = Number(context);
    console.log(JSON.stringify({ ...excerpt(messages[i], match.index), before: messages.slice(Math.max(0, i - n), i).map((m) => excerpt(m)), after: messages.slice(i + 1, i + 1 + n).map((m) => excerpt(m)) }));
  }
  console.error(`${matches.length} matches; showing ${Math.min(matches.length, Number(limit))}. Warning: history can be stale, edited, or from another branch; it is not current authority.`);
}
try { run(process.argv.slice(2)); }
catch {
  console.error("search failed: invalid arguments, inaccessible file, or malformed session");
  process.exitCode = 2;
}
