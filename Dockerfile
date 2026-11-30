FROM ghcr.io/euzu/tuliprox-alpine:latest
COPY config/ /app/config/
COPY player/ /app/web/player/
