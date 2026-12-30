# QK-5

A local API client with **no account and no cloud sync**. Import the collections you already have — Postman or Bruno — or paste a curl command, then run requests and assertions from a CLI, a local web studio, or an MCP server for your coding agent.

Zero dependencies. Node.js 18 or newer. Everything runs on your machine; the only network traffic is the requests you send.

Inspired by [s-kris/transfuse](https://github.com/s-kris/transfuse), a lightweight API client that imports Postman and Bruno collections with no account. QK-5 is an original implementation of that idea.

## Features

- **Postman import** — collection v2.1 JSON, nested folders, collection variables, bearer / basic / API-key auth, raw, URL-encoded, form-data and GraphQL bodies.
- **Bruno import** — `.bru` files: meta name, method block, headers, `body:json` / `body:text`, bearer and basic auth.
- **curl import and export** — paste a curl command to get an editable request; render any request back to a shareable curl command.
- **Variables** — `{{baseUrl}}`, `{{token}}` and friends in the URL, headers, body and auth, resolved from collection variables plus `--env` overrides. Unresolved names are reported, never silently dropped.
- **Assertions** — expected status, body contains, JSON-path equals (`data[0].id`), header contains, and a max-response-time budget.
- **Collection runs** — sequential runs with a pass/fail summary and a non-zero exit code for CI. Network errors are recorded per request instead of aborting the run.
- **Three interfaces** — CLI, local web studio, and an MCP stdio server (`qk5_import_postman`, `qk5_import_curl`, `qk5_to_curl`, `qk5_run`).

## Quick start

```bash
git clone https://github.com/tunnabri-ops/QK-5.git
cd QK-5

# Run the bundled demo collection (live requests to a public test API)
node bin/qk5.js run examples/demo-collection.json

# Import what you already have
node bin/qk5.js import-postman my-collection.json
node bin/qk5.js import-bruno examples/request.bru
node bin/qk5.js import-curl "curl https://api.example.com/users -H 'Accept: application/json'"

# Web studio
node bin/qk5.js serve            # http://localhost:4175

# Tests
npm test
```

## Collection format

```json
{
  "name": "Demo API",
  "variables": { "baseUrl": "https://jsonplaceholder.typicode.com" },
  "requests": [
    {
      "name": "Get user 1",
      "method": "GET",
      "url": "{{baseUrl}}/users/1",
      "headers": { "Accept": "application/json" },
      "auth": { "type": "bearer", "token": "{{token}}" },
      "assertions": [
        { "type": "status", "expected": 200 },
        { "type": "jsonEquals", "path": "id", "expected": 1 }
      ]
    }
  ]
}
```

Override variables per run: `node bin/qk5.js run collection.json --env=baseUrl=https://staging.example.com --env=token=...`

Keep real tokens in environment overrides or a local, uncommitted file — never in a collection you share.

## MCP server

```bash
node src/mcp.js
```

Point any MCP client at that command over stdio. Tools: `qk5_import_postman`, `qk5_import_curl`, `qk5_to_curl`, `qk5_run`.

## Honest limits

- QK-5 is a request runner, not a full desktop client: no OAuth2 browser flow, no WebSocket/gRPC, no request history database, and no cloud sync — by design.
- Postman pre-request/test scripts are not executed; assertions are QK-5's declarative format above.
- Bruno environments and `vars` blocks are not imported yet; pass values with `--env`.
- Form-data bodies import as a JSON object of fields; file uploads are not sent as multipart.

## Licence

MIT — see [LICENSE](LICENSE).
