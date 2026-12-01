// @vitest-environment node
import path from 'node:path';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vite-plus/test';

const plugin = path.join(process.cwd(), 'scripts/stylelint/brand-text-contrast.cjs');
const check = (code: string, syntax: 'postcss-scss' | 'postcss-less' = 'postcss-scss') =>
    stylelint.lint({
        code,
        codeFilename: path.join(process.cwd(), `src/components/x/x.${syntax === 'postcss-less' ? 'less' : 'scss'}`),
        customSyntax: syntax,
        config: { plugins: [plugin], rules: { 'oriso/brand-text-contrast': [true, { ignoreFiles: ['legacyLogin'] }] } },
    });
const errors = async (code: string, syntax?: 'postcss-scss' | 'postcss-less') =>
    (await check(code, syntax)).results[0].warnings.map((w) => w.text);

/** ORISO-Admin#1685: brand colours stay legible as text, icon and stroke (port of ORISO-Frontend#2618). */
describe('brand colour as text lint rule', () => {
    it.each([
        '.a { color: var(--m3-primary, #a5000a); }',
        '.a { color: var(--m3-primary-container); }',
        // The radio dot that stayed #a5000a on the dark card (Frank, Settings > Configuration).
        '.a { color: var(--admin-control-selected, var(--oriso-primary-text, #a5000a)); }',
        '.a svg { fill: var(--oriso-app-accent-dark); }',
        '.a { stroke: var(--primary, red) !important; }',
        '.a { outline-color: var(--m3-primary); }',
        // SCSS variable that hides the fill token.
        '$brand: var(--m3-primary, #a5000a); .a { color: $brand; }',
        // Two-level alias.
        '$brand: var(--m3-primary); $alias: $brand; .a { color: $alias; }',
    ])('rejects a brand fill token as ink: %s', async (code) => {
        expect(await errors(code)).toHaveLength(1);
    });

    it('resolves LESS @variables too', async () => {
        expect(await errors('@brand: var(--m3-primary); .a { color: @brand; }', 'postcss-less')).toHaveLength(1);
    });

    it('resolves a LESS alias lazily at the use site, a SCSS alias where it is defined', async () => {
        // LESS: the local @brand shadows the outer one where @alias is used, so the ink is legible.
        expect(
            await errors(
                '@brand: var(--m3-primary); @alias: @brand; .a { @brand: var(--oriso-primary-text); color: @alias; }',
                'postcss-less',
            ),
        ).toEqual([]);
        // SCSS: $alias was fixed to the outer $brand when it was defined, so it stays the fill token.
        expect(
            await errors(
                '$brand: var(--m3-primary); $alias: $brand; .a { $brand: var(--oriso-primary-text); color: $alias; }',
            ),
        ).toHaveLength(1);
    });

    it.each([
        '.a { color: var(--oriso-primary-text, var(--m3-primary)); }',
        '.a { background: var(--m3-primary); color: var(--m3-on-primary); }',
        '.a { background: var(--admin-control-selected, var(--m3-primary)); }',
        '.a { border: 1px solid var(--m3-primary-container); }',
        '.a { color: var(--m3-primary-fixed); }',
        // A local assignment shadows the global variable only inside its own block.
        '$ink: var(--oriso-primary-text); .a { $ink: var(--m3-primary); background: $ink; } .b { color: $ink; }',
        // Self-reference does not loop.
        '$ink: $ink; .a { color: $ink; }',
    ])('accepts legible inks and fills: %s', async (code) => {
        expect(await errors(code)).toEqual([]);
    });

    it('leaves ignored files to their owners', async () => {
        const result = await stylelint.lint({
            code: '.a { color: var(--m3-primary); }',
            codeFilename: path.join(process.cwd(), 'src/legacyLogin/x.scss'),
            customSyntax: 'postcss-scss',
            config: {
                plugins: [plugin],
                rules: { 'oriso/brand-text-contrast': [true, { ignoreFiles: ['legacyLogin'] }] },
            },
        });
        expect(result.errored).toBe(false);
    });

    it('is registered in the repository config', async () => {
        const result = await stylelint.lint({
            code: '.a { color: var(--m3-primary); }',
            codeFilename: path.join(process.cwd(), 'src/components/x/x.module.scss'),
            configFile: path.join(process.cwd(), 'stylelint.config.js'),
        });
        expect(result.results[0].warnings.map((w) => w.rule)).toContain('oriso/brand-text-contrast');
    });
});
