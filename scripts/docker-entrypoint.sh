#!/bin/sh
set -eu

TARGET="${RUNTIME_ENV_FILE:-/usr/share/nginx/html/admin/env.js}"

pick() {
    for key in "$@"; do
        value=$(eval "printf '%s' \"\${$key:-}\"")
        if [ -n "$value" ]; then
            printf '%s' "$value"
            return 0
        fi
    done
    return 1
}

json_escape() {
    printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

emit_config_value() {
    key="$1"
    value="$2"
    if [ -n "$value" ]; then
        printf '  "%s": "%s",\n' "$key" "$(json_escape "$value")"
    fi
}

API_URL=$(pick VITE_API_URL REACT_APP_API_URL || true)
APP_URL=$(pick VITE_APP_URL REACT_APP_APP_URL || true)
MATRIX_URL=$(pick VITE_MATRIX_URL REACT_APP_MATRIX_URL || true)
USER_SERVICE_ORIGIN=$(pick VITE_USER_SERVICE_ORIGIN REACT_APP_USER_SERVICE_ORIGIN || true)
AGENCY_SERVICE_ORIGIN=$(pick VITE_AGENCY_SERVICE_ORIGIN REACT_APP_AGENCY_SERVICE_ORIGIN || true)
TENANT_SERVICE_ORIGIN=$(pick VITE_TENANT_SERVICE_ORIGIN REACT_APP_TENANT_SERVICE_ORIGIN || true)
CONSULTING_TYPE_SERVICE_ORIGIN=$(pick VITE_CONSULTING_TYPE_SERVICE_ORIGIN REACT_APP_CONSULTING_TYPE_SERVICE_ORIGIN || true)
ADDON_SERVICE_ORIGIN=$(pick VITE_ADDON_SERVICE_ORIGIN REACT_APP_ADDON_SERVICE_ORIGIN || true)
KEYCLOAK_ORIGIN=$(pick VITE_KEYCLOAK_ORIGIN REACT_APP_KEYCLOAK_ORIGIN || true)
KEYCLOAK_URL=$(pick VITE_KEYCLOAK_URL REACT_APP_KEYCLOAK_URL || true)
KEYCLOAK_REALM=$(pick VITE_KEYCLOAK_REALM REACT_APP_KEYCLOAK_REALM || true)
KEYCLOAK_CLIENT_ID=$(pick VITE_KEYCLOAK_CLIENT_ID REACT_APP_KEYCLOAK_CLIENT_ID || true)
USE_API_URL=$(pick VITE_USE_API_URL REACT_APP_USE_API_URL || true)
USE_HTTPS=$(pick VITE_USE_HTTPS REACT_APP_USE_HTTPS || true)
COOKIE_DOMAIN=$(pick VITE_COOKIE_DOMAIN REACT_APP_COOKIE_DOMAIN || true)
COOKIE_SECURE=$(pick VITE_COOKIE_SECURE REACT_APP_COOKIE_SECURE || true)
CSRF_WHITELIST_HEADER=$(pick VITE_CSRF_WHITELIST_HEADER VITE_CSRF_WHITELIST_HEADER_FOR_LOCAL_DEVELOPMENT REACT_APP_CSRF_WHITELIST_HEADER || true)
COOKIES_ALLOWEDLIST=$(pick VITE_COOKIES_ALLOWEDLIST REACT_APP_COOKIES_ALLOWEDLIST || true)
OBSERVABILITY_ENABLED=$(pick VITE_OBSERVABILITY_ENABLED REACT_APP_OBSERVABILITY_ENABLED || true)
# Opt-in: set only where a content scanner runs and the AI sub-processor
# agreement is signed (ADR-019, ORISO-Admin#734).
MEDIA_AI_SCAN_AVAILABLE=$(pick VITE_MEDIA_AI_SCAN_AVAILABLE REACT_APP_MEDIA_AI_SCAN_AVAILABLE || true)
JOURNEYS_ENABLED=$(pick VITE_JOURNEYS_ENABLED REACT_APP_JOURNEYS_ENABLED || true)
OTEL_METRICS_URL=$(pick VITE_OTEL_METRICS_URL REACT_APP_OTEL_METRICS_URL || true)
UNDERSTAND_URL=$(pick VITE_UNDERSTAND_URL REACT_APP_UNDERSTAND_URL || true)
OTEL_EXPORT_INTERVAL_MS=$(pick VITE_OTEL_EXPORT_INTERVAL_MS REACT_APP_OTEL_EXPORT_INTERVAL_MS || true)
PLATFORM_VERSION=$(pick VITE_PLATFORM_VERSION REACT_APP_PLATFORM_VERSION || true)

# ORISO-Helm#368: never guess the API host. Without it the browser would fall back to its own
# origin and the auth BFF would have no login endpoint, so stop here and name the variable.
if [ -z "$(printf '%s' "$API_URL" | tr -d '[:space:]')" ]; then
    echo "ERROR: VITE_API_URL (or REACT_APP_API_URL) is not set. Refusing to start the Admin without an API URL." >&2
    exit 1
fi

mkdir -p "$(dirname "$TARGET")"

{
    printf '%s\n' 'window.__APP_CONFIG__ = {'
    emit_config_value "API_URL" "$API_URL"
    emit_config_value "APP_URL" "$APP_URL"
    emit_config_value "MATRIX_URL" "$MATRIX_URL"
    emit_config_value "USER_SERVICE_ORIGIN" "$USER_SERVICE_ORIGIN"
    emit_config_value "AGENCY_SERVICE_ORIGIN" "$AGENCY_SERVICE_ORIGIN"
    emit_config_value "TENANT_SERVICE_ORIGIN" "$TENANT_SERVICE_ORIGIN"
    emit_config_value "CONSULTING_TYPE_SERVICE_ORIGIN" "$CONSULTING_TYPE_SERVICE_ORIGIN"
    emit_config_value "ADDON_SERVICE_ORIGIN" "$ADDON_SERVICE_ORIGIN"
    emit_config_value "KEYCLOAK_ORIGIN" "$KEYCLOAK_ORIGIN"
    emit_config_value "KEYCLOAK_URL" "$KEYCLOAK_URL"
    emit_config_value "KEYCLOAK_REALM" "$KEYCLOAK_REALM"
    emit_config_value "KEYCLOAK_CLIENT_ID" "$KEYCLOAK_CLIENT_ID"
    emit_config_value "USE_API_URL" "$USE_API_URL"
    emit_config_value "USE_HTTPS" "$USE_HTTPS"
    emit_config_value "COOKIE_DOMAIN" "$COOKIE_DOMAIN"
    emit_config_value "COOKIE_SECURE" "$COOKIE_SECURE"
    emit_config_value "CSRF_WHITELIST_HEADER" "$CSRF_WHITELIST_HEADER"
    emit_config_value "COOKIES_ALLOWEDLIST" "$COOKIES_ALLOWEDLIST"
    emit_config_value "OBSERVABILITY_ENABLED" "$OBSERVABILITY_ENABLED"
    emit_config_value "MEDIA_AI_SCAN_AVAILABLE" "$MEDIA_AI_SCAN_AVAILABLE"
    emit_config_value "JOURNEYS_ENABLED" "$JOURNEYS_ENABLED"
    emit_config_value "OTEL_METRICS_URL" "$OTEL_METRICS_URL"
    emit_config_value "UNDERSTAND_URL" "$UNDERSTAND_URL"
    emit_config_value "OTEL_EXPORT_INTERVAL_MS" "$OTEL_EXPORT_INTERVAL_MS"
    emit_config_value "PLATFORM_VERSION" "$PLATFORM_VERSION"
    printf '%s\n' '};'
} > "$TARGET"

# ORISO-Admin#1607: a Content-Security-Policy in report-only mode, built from the same origins as
# env.js because each installation sets its own. The browser only reports what it would block.
CSP_FILE="${CSP_REPORT_ONLY_FILE:-/etc/nginx/admin-csp-report-only.conf}"
INDEX_HTML="${ADMIN_INDEX_HTML:-/usr/share/nginx/html/admin/index.html}"

# Prints scheme://host[:port] of a URL, or nothing when it is not a plain http(s) URL. This also
# keeps quotes and semicolons out of the nginx header below.
url_origin() {
    printf '%s' "$1" | sed -n -E 's#^(https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?)([/?#].*)?$#\1#p'
}

connect_src="'self'"
for url in "$API_URL" "$MATRIX_URL" "$USER_SERVICE_ORIGIN" "$AGENCY_SERVICE_ORIGIN" "$TENANT_SERVICE_ORIGIN" \
    "$CONSULTING_TYPE_SERVICE_ORIGIN" "$ADDON_SERVICE_ORIGIN" "$KEYCLOAK_ORIGIN" "$KEYCLOAK_URL" "$OTEL_METRICS_URL"; do
    origin=$(url_origin "$url")
    case " $connect_src " in *" $origin "*) ;; *) [ -n "$origin" ] && connect_src="$connect_src $origin" ;; esac
done
frame_src="'self'"
# The Theme Builder frames APP_URL, or the API URL when APP_URL is unset (src/config/runtimeConfig.ts).
app_origin=$(url_origin "${APP_URL:-$API_URL}")
[ -n "$app_origin" ] && frame_src="$frame_src $app_origin"

# Hashes of the inline <script> blocks in the built index.html (the env.js loader is external).
script_hashes=""
if [ -f "$INDEX_HTML" ] && command -v node >/dev/null 2>&1; then
    script_hashes=$(node -e "
const html = require('fs').readFileSync(process.argv[1], 'utf8');
const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const out = [];
for (const m of html.matchAll(re)) out.push(\"'sha256-\" + require('crypto').createHash('sha256').update(m[1]).digest('base64') + \"'\");
process.stdout.write(out.join(' '));
" "$INDEX_HTML") || script_hashes="" # a report-only header must not stop the container
fi

csp="default-src 'self'; script-src 'self'${script_hashes:+ $script_hashes}; style-src 'self' 'unsafe-inline'"
csp="$csp; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src $connect_src"
csp="$csp; frame-src $frame_src; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'"
mkdir -p "$(dirname "$CSP_FILE")"
printf 'add_header Content-Security-Policy-Report-Only "%s" always;\n' "$csp" > "$CSP_FILE"

AUTH_BFF_PORT="${AUTH_BFF_PORT:-3001}"

if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: node is required for auth BFF but was not found in PATH" >&2
    exit 1
fi

node /opt/oriso/admin-auth-bff/auth-bff-server.mjs &
AUTH_BFF_PID=$!

i=0
while [ "$i" -lt 50 ]; do
    if node -e "const n=require('net');const c=n.connect(${AUTH_BFF_PORT},'127.0.0.1',()=>{c.end();process.exit(0)});c.on('error',()=>process.exit(1));" 2>/dev/null; then
        break
    fi
    if ! kill -0 "$AUTH_BFF_PID" 2>/dev/null; then
        echo "ERROR: Auth BFF exited before becoming ready on port ${AUTH_BFF_PORT}" >&2
        exit 1
    fi
    i=$((i + 1))
    sleep 0.1
done

if [ "$i" -ge 50 ]; then
    echo "ERROR: Auth BFF did not start listening on port ${AUTH_BFF_PORT} within 5s" >&2
    kill "$AUTH_BFF_PID" 2>/dev/null || true
    exit 1
fi

exec nginx -g 'daemon off;'
