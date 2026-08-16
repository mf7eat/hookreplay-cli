import { createHmac, timingSafeEqual } from "node:crypto";

export type SignatureHeader = {
  timestamp: number;
  signature: string;
  header: string;
};

export function signPayload(secret: string, body: string, timestamp: number): SignatureHeader {
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return { timestamp, signature, header: `t=${timestamp},v1=${signature}` };
}

export function parseSignatureHeader(header: string): { timestamp: number; signature: string } {
  let timestamp = -1;
  let signature = "";
  for (const part of header.split(",")) {
    const [key, value] = part.split("=");
    if (key === "t") timestamp = Number.parseInt(value ?? "", 10);
    if (key === "v1") signature = value ?? "";
  }
  if (!Number.isInteger(timestamp) || timestamp < 0 || signature.length === 0) {
    throw new Error("malformed signature header");
  }
  return { timestamp, signature };
}

export function verifyPayload(secret: string, body: string, header: string, toleranceSeconds = 300): boolean {
  const { timestamp, signature } = parseSignatureHeader(header);
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const left = Buffer.from(signature, "hex");
  const right = Buffer.from(expected, "hex");
  if (left.length !== right.length) return false;
  if (!timingSafeEqual(left, right)) return false;
  const age = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  return age <= toleranceSeconds;
}

export function secretFromEnv(name: string, env: Record<string, string | undefined> = process.env): string {
  const secret = env[name];
  if (typeof secret !== "string" || secret.length < 8) {
    throw new Error(`env ${name} must hold a secret of at least 8 characters`);
  }
  return secret;
}
