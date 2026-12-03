# JOKSTREAM Tuliprox Engine

This branch is the isolated Tuliprox service package for JOKSTREAM.

- Pinned Tuliprox image: `3.3.216`.
- Persistent state: `/var/data`.
- Original provider credentials are entered only in Tuliprox Web UI.
- Cloudflare Worker will later consume only the stable Tuliprox Xtream output.
- No production JOKSTREAM website or production Cloudflare Worker is changed.

Read [JOKSTREAM_SETUP.md](JOKSTREAM_SETUP.md) before deploying.

## Important

This branch is prepared for a persistent VPS/container host. It is not deployed or runtime-validated yet. Do not deploy it on ephemeral storage: Tuliprox configuration and its embedded catalogue database must survive restarts.
