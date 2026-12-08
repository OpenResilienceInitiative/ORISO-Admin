import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vite-plus/test';

// ORISO-Helm#368: the Admin container refuses to start without an API URL and names the variable,
// instead of shipping an env.js that makes the browser guess its own origin.

const entrypoint = path.join(path.dirname(fileURLToPath(import.meta.url)), 'docker-entrypoint.sh');

const runEntrypoint = (env, indexHtml) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-entrypoint-'));
    const envFile = path.join(dir, 'env.js');
    const cspFile = path.join(dir, 'csp.conf');
    const indexFile = path.join(dir, 'index.html');
    if (indexHtml !== undefined) fs.writeFileSync(indexFile, indexHtml);
    try {
        const result = spawnSync('sh', [entrypoint], {
            encoding: 'utf8',
            timeout: 20000,
            // AUTH_BFF_PORT 1 cannot be bound, so a run that gets past the config check stops at the BFF.
            env: {
                PATH: process.env.PATH,
                RUNTIME_ENV_FILE: envFile,
                CSP_REPORT_ONLY_FILE: cspFile,
                ADMIN_INDEX_HTML: indexFile,
                AUTH_BFF_PORT: '1',
                ...env,
            },
        });
        return {
            ...result,
            envJs: fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : null,
            csp: fs.existsSync(cspFile) ? fs.readFileSync(cspFile, 'utf8') : null,
        };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
};

describe('Admin image payload', () => {
    it('keeps the two BFF modules outside the document root', () => {
        const dockerfile = fs.readFileSync(path.resolve(path.dirname(entrypoint), '../Dockerfile'), 'utf8');
        expect(dockerfile).not.toMatch(/^COPY\s+scripts\/?\s/m);
        const publicScriptCopies = dockerfile
            .replace(/\\\r?\n/g, ' ')
            .split(/\r?\n/)
            .filter(
                (line) =>
                    /^\s*(?:COPY|ADD)\s/i.test(line) &&
                    /(?:^|[\s",])(?:\.\/)?scripts(?:[\/\s",]|$)/.test(line) &&
                    /\/usr\/share\/nginx\/html(?:[\/\s",]|$)/.test(line),
            );
        expect(publicScriptCopies).toEqual([]);
        expect(dockerfile).toContain(
            'COPY scripts/auth-bff-server.mjs scripts/auth-bff-handlers.mjs /opt/oriso/admin-auth-bff/',
        );
        expect(fs.readFileSync(entrypoint, 'utf8')).toContain('node /opt/oriso/admin-auth-bff/auth-bff-server.mjs');
    });
});

describe('Admin docker-entrypoint runtime config', () => {
    it.each([{}, { VITE_API_URL: '' }, { REACT_APP_API_URL: '   ' }])(
        'fails and names VITE_API_URL when it is missing (%j)',
        (env) => {
            const result = runEntrypoint(env);
            expect(result.status).not.toBe(0);
            expect(result.stderr).toMatch(/VITE_API_URL/);
            expect(result.envJs).toBeNull();
        },
    );

    it('writes env.js when the API URL is set', () => {
        const result = runEntrypoint({ VITE_API_URL: 'https://admin.example.org' });
        expect(result.stderr).not.toMatch(/VITE_API_URL/);
        expect(result.envJs).toContain('"API_URL": "https://admin.example.org"');
    });

    it('writes the add-on service origin when it is set', () => {
        const result = runEntrypoint({
            VITE_API_URL: 'https://admin.example.org',
            VITE_ADDON_SERVICE_ORIGIN: 'https://addons.example.org',
        });
        expect(result.envJs).toContain('"ADDON_SERVICE_ORIGIN": "https://addons.example.org"');
    });
});

// ORISO-Admin#1607: report-only CSP built from the runtime origins.
describe('Admin docker-entrypoint report-only CSP', () => {
    const directive = (csp, name) =>
        csp
            .replace(/^add_header Content-Security-Policy-Report-Only "|" always;\n$/g, '')
            .split('; ')
            .find((d) => d.startsWith(`${name} `));

    it('allows each configured origin once, without paths, and the app origin as a frame', () => {
        const { csp } = runEntrypoint({
            VITE_API_URL: 'https://admin.example.org',
            VITE_MATRIX_URL: 'https://matrix.example.org/_matrix',
            VITE_KEYCLOAK_URL: 'https://admin.example.org/auth',
            VITE_OTEL_METRICS_URL: 'https://admin.example.org:8443/otlp/v1/metrics',
            VITE_APP_URL: 'https://app.example.org/',
        });
        expect(csp).toMatch(/^add_header Content-Security-Policy-Report-Only ".*" always;\n$/);
        expect(directive(csp, 'connect-src')).toBe(
            "connect-src 'self' https://admin.example.org https://matrix.example.org https://admin.example.org:8443",
        );
        expect(directive(csp, 'frame-src')).toBe("frame-src 'self' https://app.example.org");
        expect(directive(csp, 'object-src')).toBe("object-src 'none'");
    });

    it('drops values that are not plain http(s) origins, so nothing can break the nginx header', () => {
        const { csp } = runEntrypoint({
            VITE_API_URL: 'https://admin.example.org',
            VITE_MATRIX_URL: 'https://evil.example.org"; add_header X-Injected 1; #',
            VITE_ADDON_SERVICE_ORIGIN: 'javascript:alert(1)',
            VITE_APP_URL: 'https://app.example.org evil.example.org',
        });
        expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://admin.example.org");
        expect(directive(csp, 'frame-src')).toBe("frame-src 'self'");
        expect(csp.split('"')).toHaveLength(3);
    });

    it('hashes only the inline scripts of index.html', () => {
        const { csp } = runEntrypoint(
            { VITE_API_URL: 'https://admin.example.org' },
            '<script src="/admin/env.js"></script><script>\n    const global = globalThis;\n</script><script type="module" src="/x.js"></script>',
        );
        // sha256 of "\n    const global = globalThis;\n"
        expect(directive(csp, 'script-src')).toBe(
            `script-src 'self' 'sha256-${crypto
                .createHash('sha256')
                .update('\n    const global = globalThis;\n')
                .digest('base64')}'`,
        );
    });

    it("keeps script-src at 'self' when index.html is missing, and frames the API origin without APP_URL", () => {
        const { csp } = runEntrypoint({ VITE_API_URL: 'https://admin.example.org' });
        expect(directive(csp, 'script-src')).toBe("script-src 'self'");
        expect(directive(csp, 'frame-src')).toBe("frame-src 'self' https://admin.example.org");
    });

    it("still writes the header, with script-src 'self', when hashing index.html fails", () => {
        const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-entrypoint-node-'));
        try {
            // A node that always fails stands in for an unreadable index.html or a crashed hash step.
            fs.writeFileSync(path.join(stubDir, 'node'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
            const { csp } = runEntrypoint(
                { VITE_API_URL: 'https://admin.example.org', PATH: `${stubDir}${path.delimiter}${process.env.PATH}` },
                '<script>const global = globalThis;</script>',
            );
            expect(directive(csp, 'script-src')).toBe("script-src 'self'");
        } finally {
            fs.rmSync(stubDir, { recursive: true, force: true });
        }
    });
});
