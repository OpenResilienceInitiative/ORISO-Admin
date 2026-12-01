// @vitest-environment node
import path from 'node:path';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vite-plus/test';

const plugin = path.join(process.cwd(), 'scripts/stylelint/scheme-ink.cjs');
const errors = async (code: string, syntax: 'postcss-scss' | 'postcss-less' = 'postcss-scss') =>
    (
        await stylelint.lint({
            code,
            codeFilename: path.join(
                process.cwd(),
                `src/components/x/x.module.${syntax === 'postcss-less' ? 'less' : 'scss'}`,
            ),
            customSyntax: syntax,
            config: { plugins: [plugin], rules: { 'oriso/scheme-ink': true } },
        })
    ).results[0].warnings.map((w) => w.text);

/** ORISO-Admin#1685: text and icon colours are scheme roles, never literals or retired fixed inks. */
describe('scheme ink lint rule', () => {
    it.each([
        // The SMTP colour headings that read 1.67:1 on the dark card.
        '.a h4 { color: #2c3a4b; }',
        '.a { color: white; }',
        '.a { fill: #000000; }',
        '.a { color: rgb(0 0 0 / 60%); }',
        '.a { stroke: rgba(68, 71, 72, 0.8); }',
        // The legacy black that had no dark value (FormSwitchField, users Edit, LegalSettings).
        '.a { color: var(--black-87); }',
        '.a { color: var(--black-60, #666); }',
        '.a { color: var(--text-color); }',
        // The retired navy.
        '.a { color: var(--info-color); }',
        // A literal hidden in a preprocessor variable.
        '$ink: #1f1f1f; .a { color: $ink; }',
        '.a:hover { color: color-mix(in srgb, var(--oriso-primary-text) 84%, #000000); }',
        // Any fixed named colour, not only white and black.
        '.a { color: navy; }',
        '.a { fill: RebeccaPurple; }',
        // The outer variable at its own scope, although a later block shadows it.
        '$ink: #fff; .a { color: $ink; } .b { $ink: var(--m3-on-surface); color: $ink; }',
    ])('rejects a fixed ink: %s', async (code) => {
        expect(await errors(code)).toHaveLength(1);
    });

    it('resolves LESS @variables too', async () => {
        expect(await errors('@ink: #2c3a4b; .a { color: @ink; }', 'postcss-less')).toHaveLength(1);
    });

    it.each([
        '.a { color: var(--m3-on-surface); }',
        '.a { color: var(--m3-on-surface-variant, #444748); }',
        '.a { color: var(--oriso-primary-text, var(--m3-primary, #a5000a)); }',
        '.a { background: #ffffff; color: var(--m3-on-primary); }',
        '.a { color: currentColor; fill: none; stroke: transparent; }',
        '.a { color: color-mix(in srgb, var(--m3-on-surface) 38%, transparent); }',
        '.a { border-color: #c4c7c8; }',
        '.a { color: inherit; fill: currentcolor; stroke: none; }',
    ])('accepts scheme roles and non-ink literals: %s', async (code) => {
        expect(await errors(code)).toEqual([]);
    });

    it('is registered in the repository config, which lists its file exceptions with reasons', async () => {
        const result = await stylelint.lint({
            code: '.a { color: #2c3a4b; }',
            codeFilename: path.join(process.cwd(), 'src/components/x/x.module.scss'),
            configFile: path.join(process.cwd(), 'stylelint.config.js'),
        });
        expect(result.results[0].warnings.map((w) => w.rule)).toContain('oriso/scheme-ink');
    });

    it('honours a reasoned disable comment for a deliberate fixed pair', async () => {
        const code = [
            '.tooltip {',
            '    background: #000000;',
            '    // stylelint-disable-next-line oriso/scheme-ink -- every tooltip is black with white text (#1299)',
            '    color: #ffffff;',
            '}',
        ].join('\n');
        expect(await errors(code)).toEqual([]);
    });
});
