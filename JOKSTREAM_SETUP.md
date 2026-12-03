# JOKSTREAM Tuliprox setup

This branch is an isolated deployment package. It does not change JOKSTREAM production or Cloudflare production Workers.

## What this service does

- Tuliprox is the only service that connects to the original Xtream provider.
- The public JOKSTREAM site must never receive the original provider URL, username, or password.
- Cloudflare's JOKSTREAM Engine will later connect only to this Tuliprox instance.
- Tuliprox's configuration, database, cache, and backups live under the persistent `/var/data` volume.
- The original provider input is intentionally blank. Add it through Tuliprox's Web UI after the admin setup.

## Version and configuration

- Pinned image: `ghcr.io/euzu/tuliprox-alpine:3.3.216`.
- Config follows the Tuliprox 3.3 configuration layout (`storage_dir`, global `inputs`, and mandatory `reverse_proxy.rewrite_secret`).
- On first boot, the entrypoint seeds defaults only when the persistent config files do not exist.
- JWT and rewrite secrets are generated once and stored with mode 0600 in the persistent home directory. They are never printed to logs or committed.
- `update_on_boot` is disabled to avoid a large uncontrolled import before the provider input and target are reviewed.

## Persistent deployment

Use a host with persistent storage. Do not use Render Free ephemeral storage for the Tuliprox data directory.

For a VPS with Docker Compose:

1. Install Docker Engine and the Compose plugin.
2. Clone this branch.
3. Run `docker compose up -d --build`.
4. Check `docker compose ps` and `docker compose logs --tail=100 tuliprox`.
5. The service listens on the host loopback only (`127.0.0.1:8901`). Do not expose port 8901 directly to the public internet.
6. Publish the Web UI and API through an authenticated Cloudflare Tunnel. Use Cloudflare Access for the human Web UI and a separate service token for Worker-to-Tuliprox requests.

The `persistent/` directory is created at runtime and must be backed up. It is intentionally excluded from Git.

## First-run checklist

1. Open the protected Tuliprox Web UI and complete its first-run admin setup.
2. Add one Xtream input in the Tuliprox Source Editor. Enter the rotating provider URL, username, and password there only.
3. Create one stable source and target named `jokstream_output`; enable Xtream output.
4. Configure the output user with reverse-proxy mode. Keep the target name stable when provider credentials rotate.
5. Save, trigger a controlled update, and wait for categories and item counts.
6. Test one live channel, one movie, and one series episode where available.
7. Only after these tests, configure the Cloudflare Worker with the Tuliprox output URL and a dedicated output account/service token.

## Data handling rules

- Never commit provider credentials, output passwords, Cloudflare tokens, or generated secrets.
- Do not upload the original M3U to GitHub or Cloudflare.
- Do not mirror the entire VOD library to R2. Store catalog metadata and permitted artwork only.
- Live TS/HLS bodies are streamed through; do not cache live segments in R2.
- Preserve the active catalogue if a refresh fails. Start with one controlled import before enabling the 24-hour schedule.

## Current limitations

This branch is prepared but not yet deployed or runtime-validated. A persistent host and authenticated public hostname are still required. No provider credentials have been entered, and no production Cloudflare resources have been changed.

## Render deployment status (2026-12-03)

A separate Render Blueprint named `JOKSTREAM Tuliprox Engine` has been created for this branch. Its first planning attempt was blocked by Render with `need_payment_info`; the Blueprint currently has zero provisioned resources. No service URL or admin login exists yet.

The proposed service is in Frankfurt with 1 CPU / 2 GB RAM and a 20 GB persistent disk mounted at `/var/data`. This is a paid configuration. Render requires a paid web service for persistent disks; without the disk, Tuliprox's imported catalogue and configuration would be lost on restarts.

After the workspace billing method is added and the Blueprint sync is approved, verify the live deploy and the first-run Web UI setup wizard. Only then create/confirm the admin login, create the stable Xtream output user, and configure the isolated Cloudflare Worker with that output. Do not enter original provider credentials before these steps are complete.
