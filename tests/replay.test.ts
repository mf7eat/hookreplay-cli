import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeBody, loadEventLog, parseEventLog } from "../src/events.ts";
import { parseSignatureHeader, secretFromEnv, signPayload, verifyPayload } from "../src/signer.ts";
import { buildHeaders, defaults, replayEvent } from "../src/replay.ts";
import { parseCli } from "../src/cli.ts";

test("parseEventLog skips blank lines and comments", () => {
  const text = [
    '{"id":"e1","type":"order.created","body":{"total":10}}',
    "",
    "# note",
    '{"id":"e2","type":"order.paid"}',
  ].join("\n");
  const events = parseEventLog(text);
  assert.equal(events.length, 2);
  assert.equal(events[1].id, "e2");
  assert.deepEqual(events[1].body, {});
});

test("parseEventLog rejects malformed json", () => {
  assert.throws(() => parseEventLog("{nope"), /invalid json/);
});

test("parseEventLog rejects events without id", () => {
  assert.throws(() => parseEventLog('{"type":"x"}'), /missing id/);
});

test("loadEventLog reads a file from disk", () => {
  const dir = mkdtempSync(join(tmpdir(), "hookreplay-"));
  const path = join(dir, "events.jsonl");
  writeFileSync(path, '{"id":"e1","type":"ping"}\n');
  const events = loadEventLog(path);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "ping");
});

test("signPayload round trips through verifyPayload", () => {
  const now = Math.floor(Date.now() / 1000);
  const signed = signPayload("s3cret-value", "body", now);
  assert.equal(signed.header, `t=${now},v1=${signed.signature}`);
  assert.equal(verifyPayload("s3cret-value", "body", signed.header), true);
  assert.equal(verifyPayload("other-secret", "body", signed.header), false);
});

test("verifyPayload rejects stale timestamps", () => {
  const old = Math.floor(Date.now() / 1000) - 3600;
  const signed = signPayload("s3cret-value", "body", old);
  assert.equal(verifyPayload("s3cret-value", "body", signed.header), false);
});

test("parseSignatureHeader rejects junk", () => {
  assert.throws(() => parseSignatureHeader("v1=abc"), /malformed/);
});

test("secretFromEnv enforces a minimum length", () => {
  assert.throws(() => secretFromEnv("HOOK_SECRET", { HOOK_SECRET: "short" }), /at least 8/);
  assert.equal(secretFromEnv("HOOK_SECRET", { HOOK_SECRET: "long-enough" }), "long-enough");
});

test("buildHeaders signs the encoded body", () => {
  const event = { id: "e1", type: "order.created", body: { total: 10 }, timestamp: 0 };
  const { body, headers } = buildHeaders(event, { ...defaults, secret: "s3cret-value" }, 1000);
  assert.equal(body, encodeBody(event));
  assert.match(headers["x-hook-signature"], /^t=1000,v1=[0-9a-f]{64}$/);
});

test("replayEvent dry run does not send", async () => {
  const event = { id: "e1", type: "order.created", body: {}, timestamp: 0 };
  const result = await replayEvent(event, { ...defaults, secret: "s3cret-value", dryRun: true });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 0);
});

test("parseCli reads flags", () => {
  const cli = parseCli(["events.jsonl", "--retry", "0", "--dry-run"]);
  assert.equal(cli.file, "events.jsonl");
  assert.equal(cli.options.retries, 0);
  assert.equal(cli.options.dryRun, true);
});

test("parseCli rejects bad retry", () => {
  assert.throws(() => parseCli(["events.jsonl", "--retry", "abc"]), /non-negative/);
});
