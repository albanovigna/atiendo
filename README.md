# Atiendo

Atiendo answers customers for a small business. It checks stock and prices, takes an order, books a workshop appointment, and hands the chat to a person when it should. The demo shop is **Bicicletería Sur**, a bike shop in Rosario. The product UI and the agent speak Spanish, rioplatense. This README is in English.

A shop owner today answers WhatsApp between customers at the counter. Prices get invented, stock is wrong, and a service slot is promised twice. Atiendo keeps those answers on the catalog and the calendar, and leaves a record the owner can see.

This repository is the first version: a public portfolio project for Full Stack, Product Engineer, and AI Engineer roles. It is meant to be read as much as it is meant to be run.

## Architecture

```mermaid
flowchart LR
  customer[Customer web chat]
  owner[Owner panel]
  web[Next.js]
  api[NestJS HTTP adapters]
  worker[Inbound worker]
  llm[LLM port]
  fake[Fake adapter]
  openai[OpenAI-compatible adapter]
  tools[Business tools]
  db[(PostgreSQL)]
  mq[RabbitMQ]

  customer --> web
  owner --> web
  web --> api
  api --> db
  api --> mq
  mq --> worker
  worker --> llm
  llm --> fake
  llm --> openai
  worker --> tools
  tools --> db
  tools --> mq
```

A customer message is stored, then published to `atiendo.inbound.messages`. The worker runs the agent loop: the model may call tools, the tools go through use cases, and the Spanish reply is stored on the conversation. The browser polls until that reply shows up. Domain events (`order.created`, `appointment.booked`, `conversation.handed_off`, and the cancellations) go to `atiendo.events` and are logged by an audit consumer.

```mermaid
sequenceDiagram
  participant Chat
  participant API
  participant Queue
  participant Agent
  participant DB
  Chat->>API: POST message
  API->>DB: save customer message
  API->>Queue: inbound.message
  API-->>Chat: 202 conversation
  Queue->>Agent: deliver
  Agent->>DB: search / order / book
  Agent->>DB: save assistant reply
  Chat->>API: GET conversation
  API-->>Chat: reply
```

Hexagonal layout in `apps/api/src`:

- `domain` has no framework imports. Products, orders, slots, and conversations enforce their own rules.
- `application` is use cases and ports: repositories, clock, ids, the LLM, the inbound queue, and the event bus.
- `infrastructure` is Prisma, RabbitMQ, the HTTP controllers, the LLM adapters, the WhatsApp webhook skeleton, and a small MCP endpoint.

Phase 2 adds a separate Python service, planned as `apps/ai` (FastAPI). It owns embeddings, RAG over the catalog and FAQs, and the evaluation suite. The NestJS API calls it over HTTP when a reply needs that context, and over RabbitMQ for work that can wait, such as re-indexing or an eval batch. Prices and stock stay in the Nest tools. That service is not in this repository yet. See [ROADMAP.md](ROADMAP.md).

Stock is decremented in the same database transaction as the order insert. The conditional `UPDATE ... WHERE stock >= quantity` is the concurrency boundary. Totals and status transitions stay in the domain. That split is deliberate: an atomic decrement is a persistence concern, a price is not.

## Repository

| Path | What it is |
| --- | --- |
| `apps/api` | NestJS 12, ESM, Vitest |
| `apps/web` | Next.js owner panel and the public demo chat |
| `docker-compose.yml` | API, web, PostgreSQL, RabbitMQ |
| `.github/workflows/ci.yml` | Lint, typecheck, unit tests, and a PostgreSQL integration test |

pnpm workspaces and Turborepo. One demo tenant, selected with `DEMO_BUSINESS_SLUG`.

## Run it

Docker is the path that matches production-shaped wiring.

```bash
docker compose up --build
```

- Demo chat: http://localhost:3000/demo
- Owner panel: http://localhost:3000/panel
- API health: http://localhost:3001/health
- RabbitMQ management: http://localhost:15672 (`guest` / `guest`)

The Compose Postgres user is `atiendo` and the container uses trust authentication, so the local database has no password.

No API key is required. With `LLM_API_KEY` empty, the API logs `LLM fake` and uses the deterministic adapter.

Try this in the demo, then refresh the panel:

1. ¿Tienen cascos?
2. Dale, quiero uno
3. ¿Qué turnos hay para revisión de frenos?
4. Reservame el primero
5. Pasame con una persona

The order and the appointment show up under Pedidos and Turnos. Cancelling an order puts the stock back. A handed-off conversation stops calling the agent; the panel can reply as the shop.

The local owner key is `demo-owner-key`. The browser never sees it: the Next.js server adds `x-owner-key` when it proxies `/api/backend/owner/*`. This is a local demo credential, not authentication. Production requires `OWNER_API_KEY` as a secret of at least 16 characters and will not fall back to the demo value.

## Demo online

Placeholder until the first deploy. The public URLs will look like this:

- Chat: `https://<project>.vercel.app/demo`
- Panel: `https://<project>.vercel.app/panel`
- API health: `https://<service>.onrender.com/health`

The free API sleeps when idle. The demo chat shows a “despertando el servidor” notice while it wakes. Account setup, env vars, and limits are in [docs/DEPLOY.md](docs/DEPLOY.md) (Spanish).

### Without Docker

You need PostgreSQL and RabbitMQ, Node.js 22.12 or newer, and pnpm 10.

```bash
cp .env.example .env
pnpm install
pnpm --filter api prisma:generate
pnpm --filter api exec prisma migrate deploy
pnpm --filter api exec prisma db seed
pnpm --filter api start:dev
pnpm --filter web dev
```

`DATABASE_URL` in `.env` has to match the database you migrated.

## LLM

The agent loop is the same for both adapters. The port is `Llm.complete({ messages, tools })`. Tools are `search_products`, `create_order`, `list_appointment_slots`, `book_appointment`, and `handoff_to_human`.

| `LLM_PROVIDER` | Behavior |
| --- | --- |
| `auto` (default) | OpenAI-compatible if `LLM_API_KEY` is set, otherwise fake |
| `fake` | Always the offline adapter |
| `openai` | Requires `LLM_API_KEY` |

```bash
LLM_PROVIDER=auto
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

`LLM_BASE_URL` is any OpenAI-compatible `/v1` origin (OpenAI, OpenRouter, a local server, an Azure-compatible gateway). The fake adapter does not know prices. It only chooses a tool. The reply is written from the tool JSON, in rioplatense. Orders are idempotent per customer message, so a RabbitMQ redelivery does not sell the same helmet twice.

## MCP

`POST /mcp` speaks a small slice of MCP over JSON-RPC: `initialize`, `tools/list`, and `tools/call`. It uses the same tool executor as the agent. Send `x-owner-key`. `businessSlug` defaults to `bicicleteria-sur`. It is stateless on purpose. It is not the full streamable HTTP session protocol.

```bash
curl -s http://localhost:3001/mcp \
  -H 'content-type: application/json' \
  -H 'x-owner-key: demo-owner-key' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## WhatsApp

The webhook is a skeleton. It is not a working channel in this version.

1. In [Meta for Developers](https://developers.facebook.com/), create an app, add the WhatsApp product, and open API Setup. That page gives you a test number, a phone number id, and a temporary token.
2. Put them in the environment: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, and a `WHATSAPP_VERIFY_TOKEN` you invent.
3. Expose the API with a tunnel. The callback URL is `https://<host>/webhooks/whatsapp`. The verify token is the one you set. Meta sends `GET` with `hub.mode`, `hub.verify_token`, and `hub.challenge`. The controller echoes the challenge when the token matches.
4. Subscribe the app to the `messages` field.
5. `POST` bodies are parsed (`parseWhatsAppWebhook` keeps text messages and drops statuses and media). The handler returns 200, which Meta requires, and then stops. `WHATSAPP_ENABLED` does not send a reply and does not enqueue the agent. Outbound Cloud API calls, signature checks against `WHATSAPP_APP_SECRET`, and mapping a WhatsApp user onto a customer are Phase 3.

Until that phase, use the web chat.

## RabbitMQ

| Name | Role |
| --- | --- |
| `atiendo.inbound` | Direct exchange for customer messages |
| `atiendo.inbound.messages` | Work queue. Dead-letters to `atiendo.inbound.dlx` |
| `atiendo.inbound.messages.dlq` | Poison messages after 3 attempts |
| `atiendo.events` | Topic exchange for domain events |
| `atiendo.events.audit` | Logs every event |

A failed handler is acked and republished with `x-attempts` incremented, after a short backoff (`attempt * 400ms`). The third failure is written to the DLQ. There is no delayed-message plugin. A crash before ack is redelivered by RabbitMQ as-is.

## Tests

```bash
pnpm turbo lint typecheck test
```

Unit tests cover the domain, the retry policy, the WhatsApp parser, and the agent loop against in-memory ports (stock answer, order, appointment, handoff, out of stock, cancel restores stock). `test/order.integration.spec.ts` runs only when `DATABASE_URL` is set. CI starts PostgreSQL, migrates, and runs it. RabbitMQ is not required for the test suite.

## Decisions

- **Fake LLM by default.** Recruiters and CI can run the product without a bill. The real adapter is a fetch to `/chat/completions` with tool calls, behind the same port.
- **Whole pesos, not centavos.** This catalog does not sell fractions of a peso. Amounts are integers.
- **One demo business.** Owner routes are not a multi-tenant auth system. The key is a header injected by the web server.
- **Polling, not websockets.** The queue is the async boundary. The UI waits for the row to exist.
- **Search in the application, not in SQL.** A shop catalog is small. Matching, plurals, and ambiguity live next to the tests.
- **Prisma 7 with the PostgreSQL driver adapter.** The schema has no URL. `prisma.config.ts` holds the connection string, and the client is generated into `src/generated`, which is not committed.

## What is stubbed

- WhatsApp send, signature verification, and joining the agent pipeline.
- Owner authentication beyond the demo header.
- The MCP session protocol beyond `tools/list` and `tools/call`.
- The Python AI service (embeddings, RAG, evaluations) and cloud deploy. See [ROADMAP.md](ROADMAP.md).

## License

MIT. See [LICENSE](LICENSE).
