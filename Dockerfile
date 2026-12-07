# Registry mirrors can override the full digest-pinned Alpine image reference.
ARG ADMIN_RUNTIME_IMAGE=docker.io/library/nginx:1.30.7-alpine3.24@sha256:bef154735288bc38d99fac41ae63730684bcc661503673a04a0f9bc526ba8598
FROM ${ADMIN_RUNTIME_IMAGE}

# nginx proxies Admin authentication to the Node.js BFF.
# libxml2 2.13.9-r5 fixes CVE-2026-86144 (r3) and CVE-2026-11979, -86138,
# -86139, -86140, -86142, -86143 (r5). Naming the floor here also misses a
# cached upgrade layer that still contains an older libxml2.
# libssl3/libcrypto3 3.5.10-r0 fix CVE-2026-107494 (OpenSSL QUIC frame DoS,
# HIGH) and CVE-2026-124709 (3.5.9-r2). Same floor as ORISO-Frontend;
# raise it with the next OpenSSL CVE.
RUN apk upgrade --no-cache \
    && apk add --no-cache nodejs 'libxml2>=2.13.9-r5' \
        'libssl3>=3.5.10-r0' 'libcrypto3>=3.5.10-r0' \
    && node --version

COPY build /usr/share/nginx/html/admin
COPY scripts/auth-bff-server.mjs scripts/auth-bff-handlers.mjs /opt/oriso/admin-auth-bff/
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-headers.conf /etc/nginx/admin-response-headers.conf
# Empty until docker-entrypoint.sh writes the report-only CSP, so nginx -t also passes without it.
RUN : > /etc/nginx/admin-csp-report-only.conf
COPY scripts/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh
ENTRYPOINT ["/docker-entrypoint.sh"]
