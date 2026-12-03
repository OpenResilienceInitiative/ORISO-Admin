import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';

/**
 * Drawings follow the platform colour "with one swipe": an accent inside an SVG is painted with the brand role
 * (`var(--m3-primary, #a5000a)`, `--m3-primary-container`, `--m3-primary-fixed-dim`, `--m3-on-primary` for a mark
 * on it), the same convention as the Frontend's illustrations (ORISO-Frontend b13655a26, 53763af34). A literal
 * brand red only survives as the fallback of such a var(). Raster pictures (tile-help/*.webp, sections/*.webp)
 * cannot follow a token; they are listed in PR #1685 for a decision.
 *
 * The avatar sets are out of scope here (ORISO-Admin#1527).
 */
const SRC = resolve(__dirname, '../../..');
const IMG = resolve(__dirname, '..');
const BRAND_REDS = /#(a5000a|cc1e1c|de0077)\b/i;
const EXCLUDED = /(^|\/)(avatars|avatar-sets)(\/|$)/;

const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (EXCLUDED.test(relative(IMG, path))) return [];
        return entry.isDirectory() ? walk(path) : [path];
    });

/** Drops a brand role with its fallback (`var(--m3-primary, #a5000a)`) so only literal paint remains. A Figma
 *  export variable (`var(--fill-0, #a5000a)`) is not a brand role: its literal fallback still counts. */
const withoutVarFallbacks = (svg: string) => {
    let previous = '';
    let current = svg;
    while (current !== previous) {
        previous = current;
        current = current.replace(/var\(--(?:m3|oriso|admin)-[\w-]+(?:,\s*[^()]*)?\)/g, 'TOKEN');
    }
    return current;
};

describe('illustrations follow the brand token, never a hard-coded brand red', () => {
    const svgs = walk(IMG).filter((path) => path.endsWith('.svg'));

    it('finds the drawings', () => {
        expect(svgs.length).toBeGreaterThan(50);
    });

    it('no SVG paints a literal brand red (only as a var() fallback)', () => {
        const offenders = svgs
            .filter((path) => BRAND_REDS.test(withoutVarFallbacks(readFileSync(path, 'utf8'))))
            .map((path) => relative(SRC, path));
        expect(offenders).toEqual([]);
    });

    it('no component draws an inline SVG shape in a literal brand red', () => {
        const offenders = walk(SRC)
            .filter((path) => /\.tsx$/.test(path) && !/\.(stories|test|matrix)\.tsx$|[Ff]ixture/.test(path))
            .filter((path) =>
                /\b(fill|stroke|stopColor)=\{?["']#(a5000a|cc1e1c|de0077)["']/i.test(readFileSync(path, 'utf8')),
            )
            .map((path) => relative(SRC, path));
        expect(offenders).toEqual([]);
    });

    it('the 2FA confirmation check paints its disc with the brand role and the tick with its ink', () => {
        const check = readFileSync(join(IMG, 'illustrations/check.svg'), 'utf8');
        expect(check).toContain('fill="var(--m3-primary, #a5000a)"');
        expect(check).toContain('fill="var(--m3-on-primary, #ffffff)"');
        // The old palette's green accent, and no document-wide <style> block from the Illustrator export.
        expect(check.toLowerCase()).not.toContain('#80dd8a');
        expect(check).not.toContain('<style');
    });

    it('fails on a literal brand red, but not on a var() fallback', () => {
        expect(BRAND_REDS.test(withoutVarFallbacks('<path fill="#A5000A"/>'))).toBe(true);
        expect(BRAND_REDS.test(withoutVarFallbacks('<path fill="var(--fill-0, #A5000A)"/>'))).toBe(true);
        expect(BRAND_REDS.test(withoutVarFallbacks('<path fill="var(--fill-0, var(--m3-primary, #a5000a))"/>'))).toBe(
            false,
        );
    });
});
