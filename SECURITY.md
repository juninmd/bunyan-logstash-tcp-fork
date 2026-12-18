# Security Policy

## Supported Versions

| Version | Supported | Notes |
| ------- | :-------: | ----- |
| 3.x     | :white_check_mark: | Latest stable, includes all security fixes |
| 2.x     | :x: | End-of-life, CBuffer 2.2.0 dependency vulnerability |
| < 2.0   | :x: | Known vulnerabilities in CBuffer and TLS handling |

## Reporting Vulnerabilities

Please report security vulnerabilities via GitHub Issues with the `security` label, or email security@juninmd.dev with a detailed description.

## Security Best Practices

### TLS/SSL Configuration

- Always enable `ssl_enable: true` when transmitting sensitive data.
- Provide valid `ssl_key`, `ssl_cert`, and optionally `ca` paths.
- The library enforces `rejectUnauthorized: true` by default when TLS is enabled.
- Do not disable certificate verification in production.

### Log Redaction

- Sensitive fields (password, token, secret) are automatically redacted to `[REDACTED]` in log output.
- See `utils.ts` `redactLog()` for the redaction logic.
- When creating log entries, avoid including credentials in the `msg` or arbitrary fields.

### Rate Limiting / DoS Protection

- Connection rate limiting is enforced with a minimum interval of 1000ms between connection attempts (configurable via `connection_rate_limit_min`).
- This prevents resource exhaustion from rapid connection retries.

### Dependency Management

- The project uses CBuffer 3.x which addresses known vulnerabilities in 2.2.0.
- Run `yarn audit` or `pnpm audit` regularly to check for vulnerabilities.

### Logging Sensitive Data

- Never log passwords, API tokens, or secrets directly.
- Use the `redactLog()` utility to sanitize log entries before they are sent.
- The library redacts known sensitive keys automatically.

## Dependencies

- `CBuffer` 3.2.0 - patched version addressing known CVEs in 2.2.0
- `fast-safe-stringify` - used for safe JSON serialization

## Auditing

- Run `yarn test` to verify all existing tests pass.
- Run `yarn lint` to ensure code quality standards.
- Run `yarn security` to check for secrets in source code.