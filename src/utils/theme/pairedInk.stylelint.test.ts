// @vitest-environment node
import path from 'node:path';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vite-plus/test';

const plugin = path.join(process.cwd(), 'scripts/stylelint/paired-ink.cjs');
const errors = async (code: string, syntax: 'postcss-scss' | 'postcss-less' = 'postcss-scss') =>
    (
        await stylelint.lint({
            code,
            codeFilename: path.join(process.cwd(), `src/components/x/x.${syntax === 'postcss-less' ? 'less' : 'scss'}`),
            customSyntax: syntax,
            config: { plugins: [plugin], rules: { 'oriso/paired-ink': true } },
        })
    ).results[0].warnings.map((w) => w.text);

/** ORISO-Admin#1685: every fill carries its own ink (port of the Frontend rule, FE#1134). */
describe('every fill carries its own ink', () => {
    it.each([
        // The mobile "add" pill: on-primary ink on the grey secondary fill.
        '.a { background: var(--m3-secondary, #4c555f); color: var(--m3-on-primary, #fff); }',
        '$fill: var(--m3-error-container); $ink: var(--m3-on-primary); .a { background: $fill; color: $ink; }',
        '.a { background-color: var(--m3-primary); color: var(--m3-on-primary-container); }',
        '.a { background: var(--m3-primary-container); color: var(--m3-on-primary); }',
        '.a { background: var(--m3-secondary-container); color: var(--m3-on-surface-variant); }',
    ])('rejects a borrowed ink: %s', async (code) => {
        expect(await errors(code)).toHaveLength(1);
    });

    it('resolves LESS @variables', async () => {
        expect(
            await errors(
                '@fill: var(--m3-secondary); .a { background: @fill; color: var(--m3-on-primary); }',
                'postcss-less',
            ),
        ).toHaveLength(1);
    });

    it.each([
        '.a { background: var(--m3-secondary); color: var(--m3-on-secondary); }',
        '.a { background: var(--m3-error-container); color: var(--m3-on-error-container); }',
        '.a { background: var(--m3-primary-fixed); color: var(--m3-on-primary-fixed-variant); }',
        '.a { background: var(--m3-surface-container-high); color: var(--m3-on-surface-variant); }',
        '.a { background: color-mix(in srgb, var(--m3-primary) 12%, var(--m3-surface)); color: var(--m3-on-surface); }',
        '.a { color: var(--m3-on-primary); }',
        '.a { background: var(--m3-primary); }',
        // A later mixed background replaces the plain fill, so there is no single fill left to pair with.
        '.a { background: var(--m3-primary); background: color-mix(in srgb, var(--m3-primary) 12%, var(--m3-surface)); color: var(--m3-on-surface); }',
    ])('accepts a matching pair: %s', async (code) => {
        expect(await errors(code)).toEqual([]);
    });

    it('names the right ink in the message', async () => {
        const [text] = await errors('.a { background: var(--m3-secondary); color: var(--m3-on-primary); }');
        expect(text).toContain('var(--m3-on-secondary)');
    });

    it('recommends an ink the rule then accepts, also for a -fixed-dim fill', async () => {
        const [text] = await errors('.a { background: var(--m3-primary-fixed-dim); color: var(--m3-on-secondary); }');
        const recommended = /Use var\((--[\w-]+)\)/.exec(text)?.[1];
        expect(recommended).toBe('--m3-on-primary-fixed');
        expect(await errors(`.a { background: var(--m3-primary-fixed-dim); color: var(${recommended}); }`)).toEqual([]);
    });

    it('recommends the defined inverse-on-surface ink for an inverse-surface fill', async () => {
        const [text] = await errors('.a { background: var(--m3-inverse-surface); color: var(--m3-on-primary); }');
        expect(text).toContain('var(--m3-inverse-on-surface)');
        expect(
            await errors('.a { background: var(--m3-inverse-surface); color: var(--m3-inverse-on-surface); }'),
        ).toEqual([]);
    });

    it('resolves a two-level SCSS alias', async () => {
        expect(
            await errors(
                '$fill: var(--m3-secondary); $alias: $fill; .a { background: $alias; color: var(--m3-on-primary); }',
            ),
        ).toHaveLength(1);
    });

    it('is registered in the repository config', async () => {
        const result = await stylelint.lint({
            code: '.a { background: var(--m3-secondary); color: var(--m3-on-primary); }',
            codeFilename: path.join(process.cwd(), 'src/components/x/x.module.scss'),
            configFile: path.join(process.cwd(), 'stylelint.config.js'),
        });
        expect(result.results[0].warnings.map((w) => w.rule)).toContain('oriso/paired-ink');
    });
});
