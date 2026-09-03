# hookreplay-cli

Replay signed webhook payloads against a local endpoint. Each JSONL event is
re-encoded, signed with HMAC-SHA256 and sent with a `t=<ts>,v1=<hex>` header.

```
HOOK_SECRET=devsecret node --experimental-strip-types src/cli.ts events.jsonl --secret-env HOOK_SECRET --endpoint http://127.0.0.1:8080/webhook
```

Dry run prints the header for every event and sends nothing:

```
HOOK_SECRET=devsecret node --experimental-strip-types src/cli.ts events.jsonl --dry-run
```

Events need `id` and `type`; `body` defaults to `{}`. Blank lines and lines
starting with `#` are skipped.

Tests: `node --experimental-strip-types --test tests/`

Exit codes: 0 all delivered, 1 one or more failures, 2 bad input or secret.
