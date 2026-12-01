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

const GEOMETRY = 'mask, clipPath, defs';
const SHAPES = 'path, circle, rect, polygon, ellipse';

/** The SVG parsed as XML, so quoting, self-closing elements and nesting are read as the browser reads them. */
const parse = (svg: string): Element => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const error = doc.querySelector('parsererror');
    if (error) throw new Error(`iconInk: cannot parse SVG: ${error.textContent}`);
    return doc.documentElement;
};

/** Elements that are drawn: not mask/clipPath/defs geometry and not inside it. */
const drawnElements = (root: Element): Element[] =>
    [root, ...root.querySelectorAll('*')].filter((element) => !element.closest(GEOMETRY));

/** The element's own fill or stroke: the presentation attribute, or the inline style that overrides it. */
const ownPaint = (element: Element, property: 'fill' | 'stroke'): string | undefined => {
    const style = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`).exec(element.getAttribute('style') ?? '');
    return (style?.[1] ?? element.getAttribute(property) ?? undefined)?.trim();
};

/** Every literal paint (fill/stroke attribute or style) outside mask/clipPath/defs. `var(--token)` without a
 *  literal fallback, currentColor, none and url() are not literals. */
export const literalPaints = (svg: string): string[] => {
    const values = drawnElements(parse(svg)).flatMap((element) => {
        const style = element.getAttribute('style') ?? '';
        return [
            element.getAttribute('fill'),
            element.getAttribute('stroke'),
            ...[...style.matchAll(/(?:^|;)\s*(?:fill|stroke)\s*:\s*([^;]+)/g)].map((m) => m[1]),
        ].filter((value): value is string => value != null);
    });
    return values
        .map((value) => value.trim())
        .filter((value) => !/^(none|currentColor|inherit|url\(.*\)|var\(--[\w-]+\))$/i.test(value));
};

/** A drawn shape with no fill of its own or from an ancestor: the browser paints it black. */
export const paintsDefaultBlack = (svg: string): boolean =>
    drawnElements(parse(svg))
        .filter((element) => element.matches(SHAPES))
        .some((shape) => {
            for (let node: Element | null = shape; node; node = node.parentElement) {
                if (ownPaint(node, 'fill') !== undefined) return false;
            }
            return true;
        });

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

    it('reads the markup structurally (quotes, self-closing definitions, inherited fill)', () => {
        // A self-closing <defs/> must not swallow the painted siblings after it.
        const afterDefs = '<svg><defs/><circle r="1" fill="white"/><defs></defs></svg>';
        expect(literalPaints(afterDefs)).toEqual(['white']);
        // Single-quoted attributes are attributes too.
        expect(literalPaints("<svg><circle r='1' fill='white'/></svg>")).toEqual(['white']);
        expect(paintsDefaultBlack("<svg><circle r='1' fill='currentColor'/></svg>")).toBe(false);
        // A fill on a group is inherited by its shapes.
        expect(paintsDefaultBlack('<svg><g fill="currentColor"><circle r="1"/></g></svg>')).toBe(false);
        expect(paintsDefaultBlack('<svg><g><circle r="1"/></g></svg>')).toBe(true);
        expect(paintsDefaultBlack('<svg><g style="fill: currentColor"><circle r="1"/></g></svg>')).toBe(false);
    });

    it('is anchored in src', () => {
        expect(relative(SRC, SVG_DIR)).toBe('resources/img/svg');
    });
});
