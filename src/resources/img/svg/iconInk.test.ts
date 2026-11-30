import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';

/**
 * Icons paint in `currentColor`, so the surrounding text colour (a scheme role) decides their ink
 * (ORISO-Admin#1685). The sidebar glyphs were `fill="white"`: 1.1:1 on a yellow brand stage, on every screen.
 * A literal fill/stroke inside <mask>, <clipPath> or <defs> is geometry, not paint, and does not count.
 *
 * The avatar sets are out of scope (ORISO-Admin#1527).
 */
const SVG_DIR = resolve(__dirname);
const SRC = resolve(__dirname, '../../..');
const EXCLUDED = /(^|\/)(avatars|avatar-sets)(\/|$)/;

const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (EXCLUDED.test(relative(SVG_DIR, path))) return [];
        return entry.isDirectory() ? walk(path) : [path];
    });

/** Every literal paint (fill/stroke attribute or style) outside mask/clipPath/defs. `var(--token)` without a
 *  literal fallback, currentColor, none and url() are not literals. */
export const literalPaints = (svg: string): string[] => {
    const drawn = svg.replace(/<(mask|clipPath|defs)\b[\s\S]*?<\/\1>/g, '');
    const values = [
        ...[...drawn.matchAll(/\b(?:fill|stroke)="([^"]*)"/g)].map((m) => m[1]),
        ...[...drawn.matchAll(/\b(?:fill|stroke)\s*:\s*([^;"]+)/g)].map((m) => m[1]),
    ].map((value) => value.trim());
    return values.filter((value) => !/^(none|currentColor|inherit|url\(.*\)|var\(--[\w-]+\))$/i.test(value));
};

/** A drawn shape with no fill of its own, under an <svg> with none: the browser paints it black. */
export const paintsDefaultBlack = (svg: string): boolean => {
    const root = /<svg\b[^>]*>/.exec(svg);
    if (!root || /\bfill=/.test(root[0])) return false;
    const drawn = svg.slice(root.index + root[0].length).replace(/<(mask|clipPath|defs)\b[\s\S]*?<\/\1>/g, '');
    return [...drawn.matchAll(/<(path|circle|rect|polygon|ellipse)\b([^>]*)>/g)].some(
        ([, , attributes]) => !/\bfill[=:]/.test(attributes),
    );
};

/**
 * Icons that still carry a literal paint, each with its reason. The list may only shrink: a new icon with a
 * literal colour fails, and so does an entry whose file is clean by now.
 */
const LEGACY_LITERAL_ICONS: Record<string, string> = {
    'info.svg': 'two-tone glyph (navy i on a translucent white disc) of the profile documentation link',
    'onboarding/pw-length.svg':
        'loaded as <img src> by the public onboarding password chips, which cannot take currentColor',
    'onboarding/pw-lower.svg':
        'loaded as <img src> by the public onboarding password chips, which cannot take currentColor',
    'onboarding/pw-number.svg':
        'loaded as <img src> by the public onboarding password chips, which cannot take currentColor',
    'onboarding/pw-special.svg':
        'loaded as <img src> by the public onboarding password chips, which cannot take currentColor',
    'onboarding/pw-upper.svg':
        'loaded as <img src> by the public onboarding password chips, which cannot take currentColor',
    'permissions/appearance.svg': 'not imported by any Admin screen (icon catalogue only)',
    'permissions/arrow_right.svg': 'not imported by any Admin screen (icon catalogue only)',
    'permissions/email_server.svg': 'not imported by any Admin screen (icon catalogue only)',
    'permissions/global_config.svg': 'not imported by any Admin screen (icon catalogue only)',
    'permissions/legal.svg': 'not imported by any Admin screen (icon catalogue only)',
    'permissions/master_data.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/appearance.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/appearance_filled.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/email_server.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/feature_access.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/global_configs.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/legal.svg': 'not imported by any Admin screen (icon catalogue only)',
    'settings-tabs/master_data.svg': 'not imported by any Admin screen (icon catalogue only)',
    'statistics-dashboard/active-agencies.svg':
        'not imported by any Admin screen (icon catalogue only); the dashboard uses MUI icons',
    'statistics-dashboard/conversations.svg':
        'not imported by any Admin screen (icon catalogue only); the dashboard uses MUI icons',
    'statistics-dashboard/phone-calls.svg':
        'not imported by any Admin screen (icon catalogue only); the dashboard uses MUI icons',
    'statistics-dashboard/requests.svg':
        'not imported by any Admin screen (icon catalogue only); the dashboard uses MUI icons',
    'statistics-dashboard/video-calls.svg':
        'not imported by any Admin screen (icon catalogue only); the dashboard uses MUI icons',
};

describe('icons paint in currentColor (ORISO-Admin#1685)', () => {
    const icons = walk(SVG_DIR).filter((path) => path.endsWith('.svg'));
    const name = (path: string) => relative(SVG_DIR, path);

    it('finds the icons', () => {
        expect(icons.length).toBeGreaterThan(100);
    });

    it('sidebar glyphs (navbar/*) paint in currentColor only, so the stage ink decides', () => {
        const offenders = icons
            .filter((path) => name(path).startsWith('navbar/'))
            .filter((path) => literalPaints(readFileSync(path, 'utf8')).length > 0)
            .map(name);
        expect(offenders).toEqual([]);
    });

    it('no other icon gains a literal paint (legacy list may only shrink)', () => {
        const withLiterals = icons
            .filter((path) => literalPaints(readFileSync(path, 'utf8')).length > 0)
            .map(name)
            .sort();
        expect(withLiterals).toEqual(Object.keys(LEGACY_LITERAL_ICONS).sort());
    });

    it('no icon falls back to the browser default black', () => {
        const offenders = icons.filter((path) => paintsDefaultBlack(readFileSync(path, 'utf8'))).map(name);
        expect(offenders).toEqual([]);
    });

    it('an exception "not imported" is really not imported by any screen', () => {
        const code = walk(SRC)
            .filter((path) => /\.tsx?$/.test(path) && !/\.(stories|test|matrix)\.tsx?$/.test(path))
            .map((path) => readFileSync(path, 'utf8'))
            .join('\n');
        const imported = Object.entries(LEGACY_LITERAL_ICONS)
            .filter(([, reason]) => reason.startsWith('not imported'))
            .map(([file]) => file)
            .filter((file) => code.includes(`svg/${file}`));
        expect(imported).toEqual([]);
    });

    it('every exception names its reason', () => {
        expect(Object.values(LEGACY_LITERAL_ICONS).every((reason) => reason.length > 20)).toBe(true);
    });

    it('reads literals, not geometry or tokens', () => {
        expect(literalPaints('<svg><path fill="white"/></svg>')).toEqual(['white']);
        expect(literalPaints('<svg><path style="fill: #000"/></svg>')).toEqual(['#000']);
        expect(literalPaints('<svg><path fill="var(--fill-0, white)"/></svg>')).toEqual(['var(--fill-0, white)']);
        expect(literalPaints('<svg><mask><rect fill="#D9D9D9"/></mask><path fill="currentColor"/></svg>')).toEqual([]);
        expect(literalPaints('<svg><path fill="var(--m3-on-surface)"/></svg>')).toEqual([]);
        expect(paintsDefaultBlack('<svg viewBox="0 0 1 1"><path d="M0"/></svg>')).toBe(true);
        expect(paintsDefaultBlack('<svg fill="currentColor"><path d="M0"/></svg>')).toBe(false);
    });

    it('is anchored in src', () => {
        expect(relative(SRC, SVG_DIR)).toBe('resources/img/svg');
    });
});
