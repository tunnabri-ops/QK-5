# QK-5 skill

Use QK-5 when a user wants to test an HTTP API locally without an account, or to convert between Postman, Bruno and curl formats.

- Run a collection: `node bin/qk5.js run <collection.json> --env=key=value` (exit code 1 on any failure — suitable for CI).
- Convert formats: `import-postman`, `import-bruno`, `import-curl`, and `curl <request.json>`.
- Web studio: `node bin/qk5.js serve` then open http://localhost:4175.
- MCP: `node src/mcp.js` exposes `qk5_import_postman`, `qk5_import_curl`, `qk5_to_curl`, `qk5_run`.

Rules: never commit real tokens into a collection; pass secrets with `--env`. Report unresolved `{{variables}}` instead of guessing values. Postman scripts are not executed — translate checks into QK-5 assertions.
