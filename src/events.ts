import { readFileSync } from "node:fs";

export type WebhookEvent = {
  id: string;
  type: string;
  body: unknown;
  timestamp: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseEvent(line: string, index: number): WebhookEvent {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    throw new Error(`line ${index + 1}: invalid json`);
  }
  if (!isRecord(raw)) {
    throw new Error(`line ${index + 1}: expected object`);
  }
  if (typeof raw.id !== "string" || raw.id.length === 0) {
    throw new Error(`line ${index + 1}: missing id`);
  }
  if (typeof raw.type !== "string" || raw.type.length === 0) {
    throw new Error(`line ${index + 1}: missing type`);
  }
  const timestamp = typeof raw.timestamp === "number" ? raw.timestamp : 0;
  return { id: raw.id, type: raw.type, body: raw.body ?? {}, timestamp };
}

export function parseEventLog(text: string): WebhookEvent[] {
  const events: WebhookEvent[] = [];
  text.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) return;
    events.push(parseEvent(trimmed, index));
  });
  return events;
}

export function loadEventLog(path: string): WebhookEvent[] {
  return parseEventLog(readFileSync(path, "utf8"));
}

export function encodeBody(event: WebhookEvent): string {
  return JSON.stringify({ id: event.id, type: event.type, body: event.body });
}
