import { encodeBody, type WebhookEvent } from "./events.ts";
import { signPayload } from "./signer.ts";

export type ReplayOptions = {
  endpoint: string;
  secret: string;
  headerName: string;
  retries: number;
  timeoutMs: number;
  dryRun: boolean;
};

export type ReplayResult = {
  id: string;
  status: number;
  attempts: number;
  ok: boolean;
  error?: string;
};

export const defaults: ReplayOptions = {
  endpoint: "http://127.0.0.1:8080/webhook",
  secret: "",
  headerName: "x-hook-signature",
  retries: 2,
  timeoutMs: 5000,
  dryRun: false,
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function buildHeaders(event: WebhookEvent, options: ReplayOptions, now = Math.floor(Date.now() / 1000)) {
  const body = encodeBody(event);
  const signed = signPayload(options.secret, body, now);
  return {
    body,
    headers: { "content-type": "application/json", [options.headerName]: signed.header },
  };
}

export async function replayEvent(event: WebhookEvent, options: ReplayOptions): Promise<ReplayResult> {
  const { body, headers } = buildHeaders(event, options);
  if (options.dryRun) {
    console.log(`${event.id} ${headers[options.headerName]}`);
    return { id: event.id, status: 0, attempts: 0, ok: true };
  }
  let attempts = 0;
  let lastError = "";
  while (attempts <= options.retries) {
    attempts += 1;
    try {
      const response = await fetch(options.endpoint, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(options.timeoutMs),
      });
      if (response.status < 500) {
        return { id: event.id, status: response.status, attempts, ok: response.ok };
      }
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempts <= options.retries) await sleep(200 * attempts);
  }
  return { id: event.id, status: 0, attempts, ok: false, error: lastError };
}

export async function replayAll(events: WebhookEvent[], options: ReplayOptions): Promise<ReplayResult[]> {
  const results: ReplayResult[] = [];
  for (const event of events) {
    results.push(await replayEvent(event, options));
  }
  return results;
}
