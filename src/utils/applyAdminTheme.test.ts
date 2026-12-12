// @vitest-environment oriso-jsdom
import { describe, expect, it, vi } from 'vite-plus/test';
import {
    DEFAULT_ADMIN_SEED,
    applyAdminInvertedTheme,
    applyAdminTheme,
    clearAdminInvertedThemeTokens,
} from './applyAdminTheme';
import { computeOrisoPalette } from './theme/orisoScheme';
import { contrastRatio, relativeLuminance } from './contrastRatio';

const BENCHMARK_SEED = '#a5000a';

describe('applyAdminTheme', () => {
    it('overrides the --m3-* tokens with the light theme output', () => {
        const root = document.createElement('div');
        const applied = applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'light');

        expect(applied).toBe(true);
        Object.entries(tokens)
            .filter(([name]) => name.startsWith('--m3-'))
            .forEach(([name, value]) => {
                expect(root.style.getPropertyValue(name), name).toBe(value);
            });
    });

    // #1168: the dialog card draws its focus ring in the scheme colour (--m3-primary); a pale Träger seed
    // must not take the ring below 3:1 on the card surface.
    it.each(['#b4ddee', '#f2d16b', '#1e88e5'])('keeps the card focus ring at 3:1 for the seed %s', (seed) => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: seed }, root);
        const ring = root.style.getPropertyValue('--admin-focus-ring-on-surface');
        const surface = root.style.getPropertyValue('--admin-form-card-surface');

        expect(contrastRatio(ring, surface)).toBeGreaterThanOrEqual(3);
    });

    it('keeps the tenant colour as card focus ring when it reads, so the default look is unchanged', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        expect(root.style.getPropertyValue('--admin-focus-ring-on-surface')).toBe(BENCHMARK_SEED);
    });

    it('renders a light surface with a light on-primary switch thumb', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        // Light surfaces (matches Storybook), not the inverted dark shell.
        expect(root.style.getPropertyValue('--m3-surface')).toBe('#fcf9f9');
        // M3Switch thumb (fill=var(--m3-on-primary)) stays white on the red track.
        expect(root.style.getPropertyValue('--m3-on-primary')).toBe('#ffffff');
    });

    it.each(['#a5000a', '#b4ddee', '#f2c200'])('applies a personal dark shell for %s and restores light', (seed) => {
        const root = document.createElement('div');
        const text = (name: string) => root.style.getPropertyValue(name);
        const theming = { primaryColor: seed };
        const inverted = computeOrisoPalette({ primary: seed }, 'inverted').tokens;
        expect(applyAdminTheme(theming, root, 'dark')).toBe(true);
        expect(text('--admin-workspace-background')).toBe('#1f1f20');
        expect(text('--admin-form-card-surface')).not.toBe(inverted['--admin-form-card-surface']);
        expect(text('--admin-stage-surface')).toBe(inverted['--admin-stage-surface']);
        // Brand-coloured text reaches the root and reads on the dark cards (ORISO-Frontend#2618).
        expect(contrastRatio(text('--oriso-primary-text'), text('--admin-form-card-surface'))).toBeGreaterThanOrEqual(
            4.5,
        );
        expect(contrastRatio(text('--m3-on-surface'), text('--admin-form-card-surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(text('--admin-form-field-text'), text('--admin-field-surface'))).toBeGreaterThanOrEqual(
            4.5,
        );
        expect(
            contrastRatio(text('--admin-focus-ring-on-surface'), text('--admin-form-card-surface')),
        ).toBeGreaterThanOrEqual(3);
        expect(applyAdminTheme(theming, root)).toBe(true);
        expect(text('--admin-form-card-surface')).toBe('#eae7e8');
        expect(text('--admin-dialog-scrim')).toBe('');
        expect(text('--admin-form-field-text')).toBe('');
    });

    it('only clears palette-owned variables when changing schemes or leaving the profile', () => {
        const root = document.createElement('div');
        root.style.setProperty('--admin-personal-text-scale', '2');
        root.style.setProperty('--m3-external-preview', '#ddd');

        applyAdminTheme({}, root, 'dark');
        expect(root.style.getPropertyValue('--admin-dialog-scrim')).not.toBe('');
        expect(root.style.getPropertyValue('--admin-personal-text-scale')).toBe('2');
        expect(root.style.getPropertyValue('--m3-external-preview')).toBe('#ddd');

        applyAdminInvertedTheme({}, root);
        expect(root.style.getPropertyValue('--admin-dialog-scrim')).toBe('');
        expect(root.style.getPropertyValue('--admin-focus-ring-on-surface')).toBe('');

        clearAdminInvertedThemeTokens(root);
        expect(root.style.getPropertyValue('--m3-surface')).toBe('');
        expect(root.style.getPropertyValue('--admin-personal-text-scale')).toBe('2');
        expect(root.style.getPropertyValue('--m3-external-preview')).toBe('#ddd');
    });

    it.each([
        ['light', 'standard'],
        ['dark', 'standard'],
        ['light', 'high'],
        ['dark', 'high'],
    ] as const)('falls back to the ORISO seed for an invalid stored primary (%s/%s)', (scheme, contrast) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const root = document.createElement('div');
        const applied = applyAdminTheme({ primaryColor: 'not-a-hex' }, root, scheme, contrast);
        const { tokens } = computeOrisoPalette(
            { accentDark: DEFAULT_ADMIN_SEED, primary: DEFAULT_ADMIN_SEED },
            scheme,
            contrast,
        );

        expect(applied).toBe(false);
        expect(root.style.getPropertyValue('--m3-surface')).toBe(tokens['--m3-surface']);
        expect(root.style.getPropertyValue('--m3-primary')).toBe(tokens['--m3-primary']);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('writes the field anatomy tokens for the default seed (#313)', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        expect(root.style.getPropertyValue('--admin-field-surface')).toBe('#fcf9f9');
        expect(root.style.getPropertyValue('--admin-field-outline')).toBe('#c4c7c8');
        expect(root.style.getPropertyValue('--admin-field-surface-hover')).toBe('#f6f3f3');
        expect(root.style.getPropertyValue('--admin-field-selected-surface')).toBe('#ffe2de');
        expect(root.style.getPropertyValue('--admin-field-selected-text')).toBe('#930008');
        // Legacy alias consumed by --input-bg/--input-label-bg must not drift.
        expect(root.style.getPropertyValue('--admin-form-field-surface')).toBe(
            root.style.getPropertyValue('--admin-field-surface'),
        );
    });

    it('renders field surfaces one step lighter than the card surface they sit on', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        const card = root.style.getPropertyValue('--admin-form-card-surface');
        const field = root.style.getPropertyValue('--admin-field-surface');
        const hover = root.style.getPropertyValue('--admin-field-surface-hover');

        expect(relativeLuminance(field)).toBeGreaterThan(relativeLuminance(card));
        expect(relativeLuminance(hover)).toBeGreaterThan(relativeLuminance(card));
    });

    it('sets tiles and dialogs darker than the workspace, like the M3 dialog on its light scrim', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        const workspace = root.style.getPropertyValue('--admin-workspace-background');
        const card = root.style.getPropertyValue('--admin-form-card-surface');

        expect(workspace).toBe('#fcf9f9');
        expect(card).toBe('#eae7e8');
        expect(relativeLuminance(card)).toBeLessThan(relativeLuminance(workspace));
    });

    it('derives the tonal selection tokens from the tenant seed', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: '#336699' }, root);
        const { tokens } = computeOrisoPalette({ accentDark: '#336699' }, 'light');

        expect(root.style.getPropertyValue('--admin-field-selected-surface')).toBe(tokens['--m3-primary-container']);
        expect(root.style.getPropertyValue('--admin-field-selected-text')).toBe(
            tokens['--m3-on-primary-fixed-variant'],
        );
    });

    it('keeps the selected text readable on the tonal selection surface', () => {
        const root = document.createElement('div');
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        const surface = root.style.getPropertyValue('--admin-field-selected-surface');
        const text = root.style.getPropertyValue('--admin-field-selected-text');

        expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(4.5);
    });
});

describe('applyAdminInvertedTheme', () => {
    it('overrides the --m3-* tokens with the inverted theme output', () => {
        const root = document.createElement('div');
        const applied = applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED }, root);
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'inverted');

        expect(applied).toBe(true);
        Object.entries(tokens)
            .filter(([name]) => name.startsWith('--m3-'))
            .forEach(([name, value]) => {
                expect(root.style.getPropertyValue(name), name).toBe(value);
            });
        expect(root.style.getPropertyValue('--m3-surface')).not.toBe('#fcf9f9');
    });

    it('keeps tile pictures as drawn in both schemes, because tiles and dialogs stay light', () => {
        const root = document.createElement('div');

        applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED }, root);
        expect(root.style.getPropertyValue('--admin-picture-filter')).toBe('none');
        expect(root.style.getPropertyValue('--admin-form-card-surface')).toBe('#eae7e8');

        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);
        expect(root.style.getPropertyValue('--admin-picture-filter')).toBe('none');
    });

    it('uses the same stored seeds without writing a separate admin palette', () => {
        const root = document.createElement('div');
        applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED, accent: '#646d78' }, root);
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED, accentLight: '#646d78' }, 'inverted');

        expect(root.style.getPropertyValue('--m3-primary')).toBe(tokens['--m3-primary']);
        expect(root.style.getPropertyValue('--m3-primary-container')).toBe(tokens['--m3-primary-container']);
    });

    it('uses the benchmark admin seed when the tenant has no stored seed', () => {
        const root = document.createElement('div');
        const applied = applyAdminInvertedTheme({}, root);
        const { tokens } = computeOrisoPalette({ accentDark: DEFAULT_ADMIN_SEED }, 'inverted');

        expect(applied).toBe(true);
        expect(root.style.getPropertyValue('--m3-surface')).toBe(tokens['--m3-surface']);
    });

    it('writes stable light admin workspace tokens alongside the inverted shell tokens', () => {
        const root = document.createElement('div');
        const applied = applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED }, root);
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'inverted');

        expect(applied).toBe(true);
        expect(root.style.getPropertyValue('--m3-surface')).toBe(tokens['--m3-surface']);
        expect(root.style.getPropertyValue('--admin-workspace-background')).toBe('#fcf9f9');
        expect(root.style.getPropertyValue('--admin-search-surface')).toBe('#eae7e8');
        expect(root.style.getPropertyValue('--admin-search-text')).toBe('#444748');
        expect(root.style.getPropertyValue('--admin-table-surface')).toBe('#f6f3f3');
        expect(root.style.getPropertyValue('--admin-table-header-surface')).toBe('#e4e2e2');
        expect(root.style.getPropertyValue('--admin-table-text')).toBe('#444748');
        expect(root.style.getPropertyValue('--admin-form-field-surface')).toBe('#fcf9f9');
        expect(root.style.getPropertyValue('--admin-form-card-surface')).toBe('#eae7e8');
        expect(root.style.getPropertyValue('--admin-form-label-text')).toBe('#444748');
    });

    it('ignores an invalid accent seed when the primary seed is valid', () => {
        const root = document.createElement('div');
        const applied = applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED, accent: 'not-a-hex' }, root);
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'inverted');

        expect(applied).toBe(true);
        expect(root.style.getPropertyValue('--m3-primary')).toBe(tokens['--m3-primary']);
        expect(root.style.getPropertyValue('--m3-primary-container')).toBe(tokens['--m3-primary-container']);
    });

    it('falls back to the ORISO seed for an invalid stored primary', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const root = document.createElement('div');
        const applied = applyAdminInvertedTheme({ primaryColor: 'not-a-hex' }, root);
        const { tokens } = computeOrisoPalette(
            { accentDark: DEFAULT_ADMIN_SEED, primary: DEFAULT_ADMIN_SEED },
            'inverted',
        );

        expect(applied).toBe(false);
        expect(root.style.getPropertyValue('--m3-surface')).toBe(tokens['--m3-surface']);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('clears applied admin tokens from the root element', () => {
        const root = document.createElement('div');
        applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED }, root);
        expect(root.style.getPropertyValue('--m3-surface')).not.toBe('');

        clearAdminInvertedThemeTokens(root);

        expect(root.style.getPropertyValue('--m3-surface')).toBe('');
        expect(root.style.getPropertyValue('--m3-primary')).toBe('');
        expect(root.style.getPropertyValue('--admin-workspace-background')).toBe('');
        expect(root.style.getPropertyValue('--admin-search-surface')).toBe('');
        expect(root.style.getPropertyValue('--admin-table-surface')).toBe('');
        expect(root.style.getPropertyValue('--admin-form-field-surface')).toBe('');
        expect(root.style.getPropertyValue('--admin-field-surface')).toBe('');
        expect(root.style.getPropertyValue('--admin-field-selected-surface')).toBe('');
    });

    it('replaces previously applied tenant tokens when a later seed is invalid', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const root = document.createElement('div');
        const tenantSeed = '#1f6f8b';

        applyAdminInvertedTheme({ primaryColor: tenantSeed }, root);
        const tenantPrimary = root.style.getPropertyValue('--m3-primary');

        const applied = applyAdminInvertedTheme({ primaryColor: 'not-a-hex' }, root);
        const { tokens } = computeOrisoPalette(
            { accentDark: DEFAULT_ADMIN_SEED, primary: DEFAULT_ADMIN_SEED },
            'inverted',
        );

        expect(applied).toBe(false);
        expect(root.style.getPropertyValue('--m3-primary')).toBe(tokens['--m3-primary']);
        expect(root.style.getPropertyValue('--m3-primary')).not.toBe(tenantPrimary);
        warn.mockRestore();
    });

    it.each([
        ['--m3-on-surface', '--m3-surface'],
        ['--m3-on-surface', '--m3-surface-container-lowest'],
        ['--m3-on-surface', '--m3-surface-container-low'],
        ['--m3-on-surface', '--m3-surface-container'],
        ['--m3-on-surface', '--m3-surface-container-high'],
        ['--m3-on-surface', '--m3-surface-container-highest'],
        ['--m3-on-surface-variant', '--m3-surface-variant'],
        ['--m3-on-primary', '--m3-primary'],
        ['--m3-on-primary-container', '--m3-primary-container'],
        ['--m3-on-secondary', '--m3-secondary'],
        ['--m3-on-secondary-container', '--m3-secondary-container'],
        ['--m3-on-error', '--m3-error'],
        ['--m3-on-error-container', '--m3-error-container'],
        ['--admin-nav-indicator-icon', '--admin-nav-indicator-surface'],
    ])('%s on %s meets WCAG-AA body contrast', (onRole, surface) => {
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'inverted');
        const ratio = contrastRatio(tokens[onRole], tokens[surface]);

        expect(
            ratio,
            `${onRole} (${tokens[onRole]}) on ${surface} (${tokens[surface]}) = ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps the inverted nav indicator icon readable on a saturated custom accent (#00cc00)', () => {
        // Regression for readableOn() using a raw-sRGB luminance shortcut: a
        // saturated green reads as "light" under that shortcut even though its
        // true WCAG luminance is low, so white text was picked and only cleared
        // ~2.18:1 against the pill instead of the required 4.5:1.
        const { tokens } = computeOrisoPalette({ accentDark: BENCHMARK_SEED, accentLight: '#00cc00' }, 'inverted');
        const onRole = '--admin-nav-indicator-icon';
        const surface = '--admin-nav-indicator-surface';
        const ratio = contrastRatio(tokens[onRole], tokens[surface]);

        expect(
            ratio,
            `${onRole} (${tokens[onRole]}) on ${surface} (${tokens[surface]}) = ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(4.5);
    });
});

describe('switching scheme on the same root', () => {
    it('leaves no inverted-only token behind when the light scheme is applied afterwards', () => {
        const root = document.createElement('div');
        applyAdminInvertedTheme({ primaryColor: BENCHMARK_SEED }, root);
        applyAdminTheme({ primaryColor: BENCHMARK_SEED }, root);

        const light = computeOrisoPalette({ accentDark: BENCHMARK_SEED }, 'light').tokens;
        const onRoot = Array.from(root.style).filter((name) => name.startsWith('--m3-') || name.startsWith('--admin-'));
        // The light shell also derives the contrast-checked card ring (#1168); it is not a palette token.
        expect(onRoot.filter((name) => !(name in light) && name !== '--admin-focus-ring-on-surface')).toEqual([]);
        Object.entries(light)
            .filter(([name]) => name.startsWith('--m3-'))
            .forEach(([name, value]) => expect(root.style.getPropertyValue(name), name).toBe(value));
    });
});
