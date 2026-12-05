# Roadmap

## Phase 1 — MVP (this repository)

A monorepo that runs with Docker Compose. The web chat talks to the agent. The agent, on the fake model by default, checks stock, creates an order, and books an appointment. Those show up in the owner panel. RabbitMQ retries and a dead-letter queue sit on the inbound path. PostgreSQL holds the demo shop. CI lints, typechecks, and tests.

WhatsApp is a verified webhook skeleton. The LLM port already accepts an OpenAI-compatible key.

## Phase 2 — AI engineering

Make the model the thing we measure, not only the thing we call. Retrieval, embeddings, and evaluation live in their own process. The NestJS API stays the system of record for orders, stock, and appointments, and calls that process over HTTP or RabbitMQ.

- **Python AI service.** A FastAPI app, planned as `apps/ai`, owns embeddings, RAG over the catalog and the shop's FAQs, and the evaluation suite. Nest calls it over HTTP when a reply needs retrieved context in the request, and over RabbitMQ when the work can wait: re-indexing the catalog, embedding new FAQs, or running an eval batch. Prices and stock stay Nest tools, not retrieved prose. Policies (warranties, how to get there, what a service includes) come back as notes with citations.
- **Real tool calling in the demo path.** Keep the fake adapter for CI. Run the same loop against a configured model and record the tool trace next to the reply.
- **MCP as a session.** Promote the JSON-RPC endpoint to the streamable HTTP transport so an external client can hold a conversation, not only fire `tools/call`.
- **Evaluation suite.** The suite runs inside the Python service: a fixed set of rioplatense conversations with expected tool calls and facts that must appear. Score answer quality and hallucinations (a price or a slot the tools did not return is a failure). Run it in CI against the fake adapter and, on demand, against a live model. Nest does not score itself.
- **Cost and latency per conversation.** Store token usage, model name, and the time spent in the LLM, in retrieval, and in each tool. Show it on the conversation in the panel.
- **Guardrails.** Refuse to invent payment links, cap order quantities, and force a handoff when the model is unsure or the customer asks for a person. Log the guardrail that fired.

## Phase 3 — Channel and operations

- **WhatsApp for real.** Verify `X-Hub-Signature-256`, enqueue the parsed message, and send the assistant reply with the Cloud API. Map the test number from Meta's API Setup onto Bicicletería Sur, then a shop's own number.
- **Deploy.** One container for the API, one for the web, managed PostgreSQL, and a managed queue. Health checks already exist. No Terraform in the current repo; add it only when there is an account to point it at.
- **Analytics for the owner.** Conversations handled, orders taken, appointments booked, handoff rate, and the questions the agent could not answer.
- **A real owner login.** Replace `x-owner-key` before any shop other than the demo uses the panel.
