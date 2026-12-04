import { theme as antdTheme } from 'antd';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { buildAdminAntdTheme } from './antdM3Theme';
import { observationStatus } from './appliedTokenInspection';
import { contrastRatio } from '../utils/contrastRatio';
import { computeOrisoPalette } from '../utils/theme/orisoScheme';

// The bridge must stay a pure derivation of the OrisoScheme palette. To test the
// fallback path (palette missing a token) the module is wrapped so single tests
// can override the returned token set while all others use the real palette.
const mocks = vi.hoisted(() => ({
    tokensOverride: null as Record<string, string> | null,
}));

vi.mock('../utils/theme/orisoScheme', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../utils/theme/orisoScheme')>();
    return {
        ...actual,
        computeOrisoPalette: (...args: Parameters<typeof actual.computeOrisoPalette>) =>
            mocks.tokensOverride
                ? { tokens: mocks.tokensOverride, tooPale: false, signalTooClose: false }
                : actual.computeOrisoPalette(...args),
    };
});

describe('buildAdminAntdTheme', () => {
    afterEach(() => {
        mocks.tokensOverride = null;
    });

    it('gives primary buttons the scheme ink in dark, so the label reads on the pale primary', () => {
        const { tokens } = computeOrisoPalette({}, 'dark');
        const { components } = buildAdminAntdTheme({ scheme: 'dark' });

        expect(components?.Button?.primaryColor).toBe(tokens['--m3-on-primary']);
        expect(components?.Button?.dangerColor).toBe(tokens['--m3-on-error']);
    });

    it('keeps the white label on the platform red in light', () => {
        expect(buildAdminAntdTheme().components?.Button?.primaryColor).toBe('#ffffff');
    });

    it('gives a yellow brand fill its own dark label in light, and brand-ink active states (ORISO-Admin#1685)', () => {
        const seeds = { primary: '#f9a825' };
        const { tokens } = computeOrisoPalette(seeds, 'light');
        const { components, token } = buildAdminAntdTheme({ seeds });

        expect(contrastRatio(components!.Button!.primaryColor!, '#f9a825')).toBeGreaterThanOrEqual(4.5);
        // White on yellow read 1.8:1 (active page "1" in the logs).
        const ink = tokens['--oriso-primary-text'];
        expect(contrastRatio(ink, tokens['--m3-surface-container-low'])).toBeGreaterThanOrEqual(4.5);
        expect(components?.Pagination?.itemActiveColor).toBe(tokens['--admin-link-text'] ?? ink);
        expect(components?.Tabs?.itemSelectedColor).toBe(tokens['--admin-link-text'] ?? ink);
        expect(token?.colorPrimaryText).toBe(tokens['--admin-link-text'] ?? ink);
        expect(token?.colorPrimary).toBe('#f9a825');
    });

    it('derives the antd colour tokens from the M3 light palette (single source of truth)', () => {
        const { tokens } = computeOrisoPalette({}, 'light');
        const { token, algorithm } = buildAdminAntdTheme();

        expect(algorithm).toBe(antdTheme.defaultAlgorithm);
        // Brand + semantic colours come straight from the --m3-* token set,
        // not from the legacy hard-coded blue (#273270).
        expect(token?.colorPrimary).toBe(tokens['--m3-primary']);
        expect(token?.colorPrimary).toBe('#a5000a');
        expect(token?.colorLink).toBe(tokens['--m3-primary']);
        expect(token?.colorInfo).toBe(tokens['--m3-primary']);
        expect(token?.colorError).toBe(tokens['--m3-error']);
        // Warning is antd-only fallback — Admin palette no longer emits --m3-warning (#905).
        expect(token?.colorWarning).toBe('#410001');
        expect(tokens['--m3-warning']).toBeUndefined();
        // Surfaces, text and borders follow the M3 surface roles.
        expect(token?.colorTextBase).toBe(tokens['--m3-on-surface']);
        expect(token?.colorBgBase).toBe(tokens['--m3-surface']);
        expect(token?.colorBgContainer).toBe(tokens['--m3-surface-container-low']);
        expect(token?.colorBgElevated).toBe(tokens['--m3-surface-container']);
        expect(token?.colorBorder).toBe(tokens['--m3-outline-variant']);
        expect(token?.colorBorderSecondary).toBe(tokens['--m3-outline-variant']);
    });

    it('propagates tenant colour seeds into the antd primary colour', () => {
        const { token } = buildAdminAntdTheme({ seeds: { accentDark: '#336699' } });

        expect(token?.colorPrimary).toBe('#336699');
        expect(token?.colorLink).toBe('#336699');
    });

    it('uses the dark algorithm and the inverted palette for the inverted scheme', () => {
        const { tokens } = computeOrisoPalette({}, 'inverted');
        const { token, algorithm } = buildAdminAntdTheme({ scheme: 'inverted' });

        expect(algorithm).toBe(antdTheme.darkAlgorithm);
        expect(token?.colorPrimary).toBe(tokens['--m3-primary']);
        expect(token?.colorBgBase).toBe(tokens['--m3-surface']);
        expect(token?.colorTextBase).toBe(tokens['--m3-on-surface']);
    });

    it('falls back to the baked-in M3 defaults when the palette omits a token', () => {
        mocks.tokensOverride = {};

        const { token } = buildAdminAntdTheme();

        expect(token?.colorPrimary).toBe('#a5000a');
        expect(token?.colorError).toBe('#b1005e');
        expect(token?.colorWarning).toBe('#410001');
        expect(token?.colorTextBase).toBe('#1a1c1e');
        expect(token?.colorBgBase).toBe('#fcf9f9');
        expect(token?.colorBorder).toBe('#c4c7c8');
    });

    it('applies the M3 shape, typography and control sizing regardless of scheme', () => {
        (['light', 'inverted'] as const).forEach((scheme) => {
            const { token } = buildAdminAntdTheme({ scheme });

            expect(token?.borderRadius).toBe(8);
            expect(token?.borderRadiusLG).toBe(16);
            expect(token?.borderRadiusSM).toBe(4);
            // 'Inter Variable' must lead: it's the actual @font-face name (Fonts.less);
            // bare 'Inter' isn't a loaded face and silently falls back to the system font.
            expect(token?.fontFamily).toMatch(/^'Inter Variable', 'Inter', 'Roboto'/);
            expect(token?.fontSize).toBe(14);
            // 40px control height = WCAG 2.2 target-size headroom.
            expect(token?.controlHeight).toBe(40);
        });
    });
});

it('keeps the inverted primary seed/derived difference visible as an inspector mismatch', () => {
    const options = { seeds: { accentDark: '#1D4ED8' }, scheme: 'inverted' as const };
    const expected = computeOrisoPalette(options.seeds, options.scheme).tokens['--m3-primary'];
    const config = buildAdminAntdTheme(options);
    const applied = antdTheme.getDesignToken(config).colorPrimary;
    expect(config.algorithm).toBe(antdTheme.darkAlgorithm);
    expect(config.token?.colorPrimary).toBe(expected);
    expect(applied).not.toBe(expected);
    expect(
        observationStatus({
            actual: applied,
            authored: null,
            normalized: { expected, actual: applied, calculated: expected },
        }),
    ).toBe('mismatch');
});
