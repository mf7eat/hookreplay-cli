import { parseArgs } from "node:util";
import { loadEventLog } from "./events.ts";
import { defaults, replayAll, type ReplayOptions } from "./replay.ts";
import { secretFromEnv } from "./signer.ts";

const usage = `hookreplay events.jsonl --secret-env HOOK_SECRET

  --endpoint <url>   target url (default ${defaults.endpoint})
  --header <name>    signature header (default ${defaults.headerName})
  --retry <n>        extra attempts after a 5xx or network error (default ${defaults.retries})
  --timeout <ms>     per-attempt timeout (default ${defaults.timeoutMs})
  --dry-run          print signed headers, send nothing
  --help             print this text`;

export type Cli = {
  file: string;
  secretEnv: string;
  help: boolean;
  options: ReplayOptions;
};

export function parseCli(argv: string[]): Cli {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      "secret-env": { type: "string", default: "HOOK_SECRET" },
      endpoint: { type: "string", default: defaults.endpoint },
      header: { type: "string", default: defaults.headerName },
      retry: { type: "string", default: String(defaults.retries) },
      timeout: { type: "string", default: String(defaults.timeoutMs) },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  const retries = Number.parseInt(values.retry ?? "", 10);
  const timeoutMs = Number.parseInt(values.timeout ?? "", 10);
  if (!Number.isInteger(retries) || retries < 0) {
    throw new Error("--retry must be a non-negative integer");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("--timeout must be a positive integer");
  }
  return {
    file: positionals[0] ?? "",
    secretEnv: values["secret-env"] ?? "HOOK_SECRET",
    help: values.help === true,
    options: {
      endpoint: values.endpoint ?? defaults.endpoint,
      headerName: values.header ?? defaults.headerName,
      retries,
      timeoutMs,
      dryRun: values["dry-run"] === true,
      secret: "",
    },
  };
}

export async function main(argv: string[]): Promise<number> {
  let cli: Cli;
  try {
    cli = parseCli(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (cli.help) {
    console.log(usage);
    return 0;
  }
  if (cli.file.length === 0) {
    console.error(usage);
    return 2;
  }
  let secret: string;
  try {
    secret = secretFromEnv(cli.secretEnv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  const events = loadEventLog(cli.file);
  if (events.length === 0) {
    console.error(`no events in ${cli.file}`);
    return 2;
  }
  const results = await replayAll(events, { ...cli.options, secret });
  for (const result of results) {
    const label = result.ok ? "ok" : "fail";
    const suffix = result.error ? ` error=${result.error}` : "";
    console.log(`${label} ${result.id} status=${result.status} attempts=${result.attempts}${suffix}`);
  }
  return results.every((result) => result.ok) ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
