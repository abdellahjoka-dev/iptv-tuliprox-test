# JOKSTREAM Tuliprox Engine

Isolated Tuliprox gateway package for JOKSTREAM.

- Pinned image: `ghcr.io/euzu/tuliprox-alpine:3.3.216`.
- Render target: Free plan, ephemeral runtime state, no persistent disk.
- Runtime configuration is rebuilt from Git-tracked templates and Render environment variables.
- Original provider credentials are consumed only by Tuliprox and never committed.
- Cloudflare Worker is the site's only upstream; D1/KV/R2 hold the durable website catalogue and snapshots.
- This package is not deployed or runtime-validated yet.

Read [JOKSTREAM_SETUP.md](JOKSTREAM_SETUP.md) before applying the Render Blueprint.
