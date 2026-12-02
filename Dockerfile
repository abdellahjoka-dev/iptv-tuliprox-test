FROM ghcr.io/euzu/tuliprox-alpine:3.3.83
COPY config/ /app/config/
COPY player/ /app/web/player/
