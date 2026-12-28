FROM docker.io/library/caddy:2-builder-alpine AS builder

RUN xcaddy build --with github.com/WeidiDeng/caddy-cloudflare-ip

FROM docker.io/library/caddy:2-alpine

COPY --from=builder /usr/bin/caddy /usr/bin/caddy
