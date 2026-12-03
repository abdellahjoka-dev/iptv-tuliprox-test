# JOKSTREAM Tuliprox setup

This branch is an isolated deployment package. It does not change JOKSTREAM production or Cloudflare production Workers.

## Responsibility boundary

- Tuliprox is the only service that connects to the original Xtream provider.
- The public JOKSTREAM site never receives original provider credentials or direct provider URLs.
- The isolated Cloudflare Engine consumes only the stable Tuliprox Xtream output.
- Cloudflare D1/KV/R2 own durable website catalogue data, cache entries, and verified backups.
- Tuliprox uses a local embedded working database while running. On Render Free this is ephemeral working state, not the durable catalogue source of truth.

## Runtime model

The Render deployment is configured for the Free plan with no persistent disk. Its runtime home is `/tmp/tuliprox`. This is intentional and keeps the Render service within the free tier, but a restart or redeploy can erase Tuliprox's embedded B+Tree working database.

The container reconstructs its credential-free configuration from Git-tracked templates at every start. Provider and output credentials are injected as Render environment variables and expanded by Tuliprox at runtime. No provider credentials are committed to GitHub.

Required Render environment variables:
- `PROVIDER_URL`
- `PROVIDER_USERNAME`
- `PROVIDER_PASSWORD`
- `JOKSTREAM_OUTPUT_USERNAME` (Blueprint-generated)
- `JOKSTREAM_OUTPUT_PASSWORD` (Blueprint-generated)
- `TULIPROX_JWT_SECRET` (Blueprint-generated)
- `TULIPROX_REWRITE_SECRET` (Blueprint-generated)

The generated output credentials are copied as Cloudflare Worker secrets only after the Tuliprox output is verified. The original provider credentials remain in Render's environment and are consumed only by Tuliprox.

## Port and health

- Render provides `PORT=10000`; Tuliprox binds to `0.0.0.0:${env:PORT}`.
- Render health check: `/healthcheck`.
- Docker image pinned to Tuliprox `3.3.216`.
- `update_on_boot: true` rebuilds the working catalogue after a fresh runtime start.

## First-run and operation

1. Apply the Render Blueprint only after reviewing its Free plan and environment variables.
2. Enter the original provider URL, username, and password in Render Environment (never in chat or GitHub).
3. Wait for Tuliprox health to return healthy and for its initial source update to complete.
4. Verify the Xtream output API and test one live channel, one movie, and one series episode where available.
5. Copy the generated output username/password into the isolated Cloudflare Worker secrets.
6. Only then enable the Cloudflare Worker keep-alive target and public catalog integration.

The Tuliprox Web UI may be used for diagnostics, but because Render Free has ephemeral storage, changes made only in the UI are not the source of truth and can be lost on restart. Runtime provider configuration is restored from Render environment variables and versioned templates.

## Cloudflare responsibilities

- D1: normalized catalogue records and sync history.
- KV: short-lived catalogue/page cache and health cache.
- R2: versioned compressed catalogue snapshots and permitted artwork/backups.
- Worker: public API, catalogue cache, and stream proxy to Tuliprox.
- Cron: lightweight health request every ten minutes; daily catalogue refresh is separate.

The current Worker source is a compatibility proxy baseline. It does not yet claim durable D1 catalogue import or R2 snapshot restore. Those remain gated on verification of the actual Tuliprox output, pagination behavior, and representative payload sizes.

## Important limits

- Render Free can sleep after inactivity; the ten-minute Cloudflare ping is best-effort and can reduce sleep, not guarantee uptime.
- Render Free has ephemeral storage and limited memory/CPU. A large import may exceed its memory or startup budget. Measure with the real provider before relying on it for public traffic.
- The Free service allocation is shared across services in the Render workspace. A ten-minute ping uses nearly the full monthly 750-hour allowance in a 31-day month; other free services can consume the remaining hours.
- Cloudflare Free has product-specific limits. D1/KV/R2 are not unlimited storage.
- Do not copy full movie/episode video files into R2 unless the user has rights and provider terms allow durable copies. Stream live media through; do not cache live segments in R2.

## Current status (2026-12-03)

- Tuliprox branch configuration has been changed to a reconstructible Free/ephemeral deployment.
- No Render service has been provisioned yet. The earlier paid Blueprint plan failed before creating resources; it must be replanned against this revised `render.yaml`.
- No original provider credentials have been entered.
- No production Cloudflare Worker or public website has been changed.
- The isolated Cloudflare test D1 schema has been applied; the D1 database is still empty of catalogue records.
