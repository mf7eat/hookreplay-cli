# hookreplay-cli

Replay signed webhook payloads against a local endpoint. Events are read from
a JSONL file, re-encoded, signed with HMAC-SHA256 and posted to the target.

```
HOOK_SECRET=devsecret node --experimental-strip-types src/cli.ts events.jsonl --secret-env HOOK_SECRET
```
