#!/bin/sh
set -eu

HOME_DIR="${TULIPROX_HOME:-/tmp/tuliprox}"
CONFIG_DIR="$HOME_DIR/config"

umask 077
mkdir -p "$CONFIG_DIR" "$HOME_DIR/data" "$HOME_DIR/cache" "$HOME_DIR/backup"

# Render Free has ephemeral storage. Recreate runtime config from the versioned,
# credential-free templates on each fresh instance. Secrets are injected by env.
for file in config.yml source.yml api-proxy.yml user.txt; do
  cp "/opt/jokstream-config/$file" "$CONFIG_DIR/$file"
done

# Fail closed when required values are missing; never print them.
: "${PROVIDER_URL:?Set PROVIDER_URL in Render environment}"
: "${PROVIDER_USERNAME:?Set PROVIDER_USERNAME in Render environment}"
: "${PROVIDER_PASSWORD:?Set PROVIDER_PASSWORD in Render environment}"
: "${JOKSTREAM_OUTPUT_USERNAME:?Set JOKSTREAM_OUTPUT_USERNAME in Render environment}"
: "${JOKSTREAM_OUTPUT_PASSWORD:?Set JOKSTREAM_OUTPUT_PASSWORD in Render environment}"
: "${TULIPROX_JWT_SECRET:?Set TULIPROX_JWT_SECRET in Render environment}"
: "${TULIPROX_REWRITE_SECRET:?Set TULIPROX_REWRITE_SECRET in Render environment}"

# Tuliprox requires reverse_proxy.rewrite_secret to be exactly 32 hexadecimal
# characters (16 bytes). Render's generateValue is not guaranteed to be hex,
# so deterministically derive a valid 128-bit hex key from the configured secret.
case "$TULIPROX_REWRITE_SECRET" in
  *[!0123456789abcdefABCDEF]*)
    TULIPROX_REWRITE_SECRET="$(printf '%s' "$TULIPROX_REWRITE_SECRET" | sha256sum | cut -c1-32)"
    ;;
  *)
    if [ "${#TULIPROX_REWRITE_SECRET}" -ne 32 ]; then
      TULIPROX_REWRITE_SECRET="$(printf '%s' "$TULIPROX_REWRITE_SECRET" | sha256sum | cut -c1-32)"
    fi
    ;;
esac
export TULIPROX_REWRITE_SECRET

exec /app/tuliprox -s -p "$CONFIG_DIR"
