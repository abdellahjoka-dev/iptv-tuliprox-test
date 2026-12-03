#!/bin/sh
set -eu

HOME_DIR="${TULIPROX_HOME:-/var/data}"
CONFIG_DIR="$HOME_DIR/config"

umask 077
mkdir -p "$CONFIG_DIR" "$HOME_DIR/data" "$HOME_DIR/cache" "$HOME_DIR/backup"

# Seed configuration only on first boot; never overwrite settings edited in Tuliprox UI.
for file in config.yml source.yml api-proxy.yml; do
  if [ ! -f "$CONFIG_DIR/$file" ] && [ -f "/opt/jokstream-config/$file" ]; then
    cp "/opt/jokstream-config/$file" "$CONFIG_DIR/$file"
  fi
done

# Stable local secrets are generated once and kept on the persistent volume.
ENV_FILE="$HOME_DIR/.env"
if [ ! -f "$ENV_FILE" ]; then
  JWT_SECRET="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  REWRITE_SECRET="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
  {
    printf 'TULIPROX_JWT_SECRET=%s\n' "$JWT_SECRET"
    printf 'TULIPROX_REWRITE_SECRET=%s\n' "$REWRITE_SECRET"
  } > "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi

# Tuliprox loads .env from its home directory. Never print it to logs.
exec /app/tuliprox -s -p "$CONFIG_DIR"
