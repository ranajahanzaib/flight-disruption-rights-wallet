# Contributing

Contributions are welcome. Please open an issue to discuss substantial changes before submitting a pull request.

## Development

Follow the local setup in [README.md](README.md). Run the checks before opening a pull request.

```sh
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm --filter @wallet/web build
pnpm --filter @wallet/api build
```

Install the Playwright browser with `pnpm exec playwright install chromium` before running browser tests.

## Changes

- Include tests for changed behavior and regulatory boundaries.
- Link primary sources for legal rules and document uncertainty.
- Keep example journeys synthetic and remove private information from reports.
- Do not commit credentials, private booking data or local environment files.
- Use clear, descriptive commit messages and explain the purpose of each pull request.
- Preserve third-party license notices when updating bundled data or fonts.

Report security vulnerabilities through the private channel described in [SECURITY.md](.github/SECURITY.md).
