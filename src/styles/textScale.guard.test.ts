// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vite-plus/test';

/**
 * ORISO-Admin#1742: the personal text size scales the root font size (`app.css`), like the app does.
 * Text sizes therefore have to be relative: a px font size or line height ignores the setting, and a
 * second multiplier on top of the root scales twice.
 */
const SRC = path.join(process.cwd(), 'src');
const styleFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return styleFiles(full);
        return /\.(s?css|less)$/.test(entry.name) ? [full] : [];
    });

const offending = (pattern: RegExp) =>
    styleFiles(SRC).flatMap((file) =>
        fs
            .readFileSync(file, 'utf8')
            .split('\n')
            .map((line, index) => ({ line, index }))
            .filter(({ line }) => pattern.test(line))
            .map(({ line, index }) => `${path.relative(SRC, file)}:${index + 1} ${line.trim()}`),
    );

describe('personal text size (ORISO-Admin#1742)', () => {
    it('scales the root font size from the personal setting', () => {
        const css = fs.readFileSync(path.join(SRC, 'app.css'), 'utf8');
        expect(css).toMatch(/html\s*\{[^}]*font-size:\s*calc\(16px \* var\(--admin-personal-text-scale, 1\)\)/);
    });

    it('has no px font sizes or line heights in the style sheets', () => {
        const pxText = /([\w$@-]*(font-size|line-height)[\w-]*|--fontSize-[\w-]+)\s*:\s*[^;]*\d+(\.\d+)?px/;
        // The root rule is the one px anchor (see app.css).
        const rootAnchor = /font-size:\s*calc\(16px \* var\(--admin-personal-text-scale/;
        expect(offending(pxText).filter((hit) => !rootAnchor.test(hit))).toEqual([]);
    });

    it('has no px sizes in the font shorthand', () => {
        // `font: 500 13px/16px family` sets size and line height in one go.
        expect(offending(/(^|[\s;{])font\s*:[^;]*\d+(\.\d+)?px/)).toEqual([]);
    });

    it('does not multiply by the text scale a second time below the root', () => {
        const css = fs.readFileSync(path.join(SRC, 'app.css'), 'utf8');
        const rootRules = css.match(/var\(--admin-personal-text-scale/g)?.length ?? 0;
        expect(rootRules).toBe(1);
        expect(offending(/var\(--admin-personal-text-scale/).filter((hit) => !hit.startsWith('app.css:'))).toEqual([]);
    });
});
