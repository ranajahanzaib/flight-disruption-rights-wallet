# Disruption Rights Wallet

A post-booking passenger rights workspace and Cloudflare Worker API. The browser starts with explicitly synthetic journeys and works without paid services. Assessments are deterministic and require review of the underlying facts.

![Journey overview with two synthetic journeys and a selected assessment](docs/screenshots/overview.png)

## Screenshots

![Rights calculator with the selected journey's assessment facts](docs/screenshots/assessment.png)

The overview and calculator are captured from the locally running workspace using its synthetic demo data.

## Local setup

Use Node.js 22 and pnpm 10.6.3.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm --filter @wallet/web dev
```

The web server defaults to port 3000. Start the Worker in another terminal with `pnpm --filter @wallet/api dev`. Vite proxies `/api` to port 8787. The browser demo stores its workspace locally. For account access, create `apps/api/.dev.vars` with a strong random `AUTH_SECRET` and `AUTH_URL=http://localhost:8787`. This file must remain private. The account UI is under Settings.

If the test server's default port is occupied, run `PLAYWRIGHT_PORT=3198 pnpm test:e2e` with an available port.

Account synchronization is explicit. Local browser copies remain after signing out or deleting an account. Avoid using shared browser profiles for private passenger data.

## Architecture

```mermaid
flowchart LR
  Web[React workspace] --> Engine[Pure rights engine]
  Web -->|Authenticated requests| Worker[Hono Worker]
  Worker --> Engine
  Worker --> D1[(D1 / Drizzle)]
  Worker --> R2[(Private R2)]
  Cron[Cron] --> Queue[Queue]
  Queue --> D1
  Email[Email routing] --> Worker
```

The packages separate contracts, regulatory references, calculation logic, flight adapters, booking parsing, claim generation, database schemas and UI components. The API reference is available at `/docs` and its OpenAPI document at `/openapi.json` on the Worker origin.

## Workflows

- Add a journey manually, extract fields from pasted text or local PDF/text files, or review a forwarded booking. Extraction is deliberately limited to explicit airport codes, flight numbers and ISO dates.
- Edit itinerary segments, passenger details and scheduled or actual times in the journey workspace. The map is schematic and uses local geographic data.
- Screen jurisdiction using airport countries and the operating carrier’s licence, then review facts in the rights calculator. Unknown facts require evidence. Country screening does not resolve all territorial exceptions.
- Compare refund, rerouting and voucher considerations. Record expenses and deadlines, export an ICS calendar, and schedule account reminders.
- Draft and edit a letter. Export text, JSON, printable HTML, PDF or a ZIP with selected private evidence. PDF uses Noto Sans, so unsupported characters may be replaced. Use HTML or text to preserve all characters.
- Save journeys and claims to an authenticated account. Claim generation stores a versioned assessment snapshot. Create and revoke integration keys under API.

## API example

```sh
curl http://localhost:8787/api/v1/rights/evaluate \
  -H 'Content-Type: application/json' \
  -d '{"distanceKm":1000,"arrivalDelay":190,"departureDelay":130,"regime":"EU","cause":"ordinary","disruption":"delay","noticeDays":null,"passengers":1,"settled":false,"passengerQualified":true,"singleTicket":true,"date":"2026-12-19"}'
```

External integrations can call `POST /api/v1/integrations/rights/evaluate` with an `X-API-Key` header. Keys are shown once and stored as hashes. This endpoint has a per-key minute limit. Account routes require session cookies and same-origin mutation requests. Journey lists accept `limit` and `offset`.

## Cloudflare deployment

1. Create a D1 database, private R2 bucket and Queue. Replace the placeholder D1 ID and resource names in `apps/api/wrangler.jsonc`.
2. Apply migrations to the intended remote database with Wrangler, then import the airport reference data using a reviewed remote seed process. The supplied seed command targets local D1 only.
3. Configure `AUTH_SECRET` as a Worker secret and `AUTH_URL` as the public application origin. Serve the web build and proxy `/api` to the Worker on that origin. Configure HTTPS and restrict access to administrative Cloudflare resources.
4. Configure `INGEST_DOMAIN` only if Cloudflare Email Routing is set up to deliver that domain to this Worker. Use a catch-all Worker route for the generated addresses. Addresses are bearer secrets and can be rotated.
5. Deploy the Worker and web assets, then verify authentication, ownership boundaries, R2 access, queue delivery and Cron behavior in the target environment.

The local provider supplies only a synthetic observation for `DEMO 101` on 2026-12-19. No live flight provider is configured. A real provider must implement the adapter with documented licensing, quotas, caching, backoff and provenance before live monitoring is enabled.

## Security and recovery

Evidence uploads are limited to PDF, PNG and JPEG, 5 MB each, with signature checks. Signature checks do not provide malware scanning. Downloads require an owner session and use attachment headers. Incoming email is treated as untrusted text. Raw messages and attachments are not retained by the email parser.

Back up D1 using the Cloudflare-supported export or recovery facilities and separately back up private R2 objects. Test restoration with a separate environment. Configure retention, incident response, log redaction, secrets rotation and operational alerts before production use. Account deletion removes associated records and R2 objects after authentication. Assess applicable privacy obligations for the deployment.

## Regulatory methodology

The engine screens supplied facts and returns preliminary results with source links and rule versions. EU revisions apply from 23 October 2027 under Article 3 of Regulation 2026/2202. The comparison view is informational. Dates in the engine represent the journey date supplied by the user. A complete legal assessment may require additional evidence and jurisdiction-specific interpretation.

Primary references

- [EU Regulation 261/2004](https://eur-lex.europa.eu/eli/reg/2004/261/oj)
- [EU Regulation 2026/2202](https://eur-lex.europa.eu/eli/reg/2026/2202/oj)
- [UK legislation](https://www.legislation.gov.uk/eur/2004/261/body)
- [UK CAA guidance](https://www.caa.co.uk/air-passengers/travel-problems-and-rights/)
- [EU Your Europe guidance](https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm)
- [CJEU C-474/22](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=ecli:ECLI:EU:C:2024:73)
- [US DOT refund guidance](https://www.transportation.gov/individuals/aviation-consumer-protection/refunds)

The version registry lives in `packages/regulations`. When updating a rule, verify the primary text, effective and application dates, exceptions and transitional provisions. Add boundary fixtures and preserve the previous version for historical assessments. National court limitation periods require separate review.

## Data provenance

Airport reference data is a public-domain subset of [OurAirports](https://ourairports.com/data/). The dataset records its retrieval time. To refresh it, download the official CSV and run `python3 scripts/update-airports.py airports.csv`, then review changes and reseed locally. Airline reference data is from [OpenFlights](https://openflights.org/data.php), provided under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) and [DbCL](https://opendatacommons.org/licenses/dbcl/1-0/). The database is available at `/api/v1/airlines/dataset`; the license is in `data/airlines/LICENSE.txt`. Records may be historical and do not establish operating-carrier jurisdiction. Map geometry is public-domain [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/). Noto Sans is distributed under the license in `packages/claim-generator/OFL.txt`.

## Verification

```sh
pnpm typecheck
pnpm test
pnpm audit --audit-level moderate
pnpm exec playwright install chromium
pnpm test:e2e
pnpm --filter @wallet/web build
pnpm --filter @wallet/api build
```

CI runs the same checks. Playwright includes axe checks and mobile navigation. Local Cron can be triggered through Wrangler’s scheduled endpoint when enabled.

## Known limitations

The engine covers selected delay, cancellation and denied-boarding cases. Full legal verification remains necessary for special territories, complex connections, rerouting, extraordinary circumstances, downgrade pricing and national limitation periods. US screening requires the caller to establish coverage and significant change. The future EU module implements a limited set of compensation rules and selected deadlines. It does not implement every provision of the reform.

Booking email extraction handles text only. Scanned PDFs require manual entry. There is no configured live flight feed or email notification sender. Production deployment, third-party penetration testing and full legal review have not been performed.

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you’re working on: work@withrana.com
