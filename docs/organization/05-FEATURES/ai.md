# AI features

The only AI in Zaltyko is the included assistant, off in every environment. See [`docs/producto/ayudante.md`](../../producto/ayudante.md),
ADR-0035 and `docs/security/ai-assistant-threat-model.md`.

The MiniMax routes and library (`src/app/api/ai`, `src/lib/ai`) and the chat bubble of the old `/dashboard` were removed on
2026-12-24. Production never had their key that day, so the bubble only answered fixed sentences.
