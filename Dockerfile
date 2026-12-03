FROM ghcr.io/euzu/tuliprox-alpine:3.3.216

WORKDIR /app
COPY config/ /opt/jokstream-config/
COPY docker/entrypoint.sh /usr/local/bin/jokstream-entrypoint
RUN chmod +x /usr/local/bin/jokstream-entrypoint

ENV TULIPROX_HOME=/var/data
ENTRYPOINT ["/usr/local/bin/jokstream-entrypoint"]
