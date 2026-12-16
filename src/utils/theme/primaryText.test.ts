import { describe, expect, it } from 'vite-plus/test';
import { computeOrisoPalette } from './orisoScheme';
import { contrastRatio } from '../contrastRatio';

/** `--oriso-primary-text`: brand-coloured text, icons and strokes stay legible (ORISO-Frontend#2618). */
describe('primary text ink', () => {
    it('keeps the default seed unchanged in light', () => {
        expect(
            computeOrisoPalette({ accentDark: '#a5000a', primary: '#a5000a' }, 'light').tokens['--oriso-primary-text'],
        ).toBe('#a5000a');
    });

    it('keeps the fill exact while the ink of a pale seed steps down to 4.5:1', () => {
        const t = computeOrisoPalette({ accentDark: '#ffd400', primary: '#ffd400' }, 'light').tokens;
        expect(t['--m3-primary']).toBe('#ffd400');
        expect(t['--oriso-primary-text']).not.toBe('#ffd400');
        ['#ffffff', '#fcf9f9', '#eae7e8'].forEach((surface) =>
            expect(contrastRatio(t['--oriso-primary-text'], surface)).toBeGreaterThanOrEqual(4.5),
        );
    });

    it('reads on the dark surfaces too', () => {
        ['#a5000a', '#1c6b3a', '#2b5797'].forEach((seed) => {
            const t = computeOrisoPalette({ accentDark: seed, primary: seed }, 'dark').tokens;
            expect(contrastRatio(t['--oriso-primary-text'], t['--m3-surface'])).toBeGreaterThanOrEqual(4.5);
        });
    });

    it('follows the personal contrast level', () => {
        const t = computeOrisoPalette({ accentDark: '#2b5797', primary: '#2b5797' }, 'light', 'high').tokens;
        // High is the flat contrast layer (ORISO-Admin#1742): the ink reads on the one white surface.
        expect(t['--admin-workspace-background']).toBe('#ffffff');
        expect(contrastRatio(t['--oriso-primary-text'], t['--admin-workspace-background'])).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(t['--oriso-primary-text'], t['--admin-form-card-surface'])).toBeGreaterThanOrEqual(7);
    });

    it('checks the light ink against the search hover surface (#e4e2e2) too', () => {
        const t = computeOrisoPalette({ accentDark: '#536f96', primary: '#536f96' }, 'light').tokens;
        expect(contrastRatio(t['--oriso-primary-text'], '#e4e2e2')).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t['--oriso-primary-text-hover'], '#e4e2e2')).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps the hover ink at the personal contrast level, too', () => {
        const levels = { medium: 5.5, high: 7 } as const;
        (['light', 'dark'] as const).forEach((scheme) =>
            (Object.keys(levels) as Array<keyof typeof levels>).forEach((level) => {
                const t = computeOrisoPalette({ accentDark: '#808080', primary: '#808080' }, scheme, level).tokens;
                [t['--admin-form-card-surface'], t['--admin-field-surface'], t['--m3-surface-container']]
                    .filter(Boolean)
                    .forEach((surface) =>
                        expect(contrastRatio(t['--oriso-primary-text-hover'], surface)).toBeGreaterThanOrEqual(
                            levels[level],
                        ),
                    );
            }),
        );
    });
});

const SEEDS = ['#a5000a', '#ffd400', '#000000', '#ffffff', '#666666', '#2b5797'];
const LEVELS = { standard: 4.5, medium: 5.5, high: 7 } as const;

/** Inks for surfaces that stay light in every scheme (ORISO-Admin#1685). */
describe('light-surface inks', () => {
    it('keeps brand ink on the always-light editor card readable in every scheme and level', () => {
        SEEDS.forEach((seed) =>
            (['light', 'dark', 'inverted'] as const).forEach((scheme) =>
                (Object.keys(LEVELS) as Array<keyof typeof LEVELS>).forEach((level) => {
                    const t = computeOrisoPalette({ accentDark: seed, primary: seed }, scheme, level).tokens;
                    const minimum = scheme === 'inverted' ? 4.5 : LEVELS[level];
                    expect(contrastRatio(t['--admin-brand-ink-on-light'], '#eae7e8')).toBeGreaterThanOrEqual(minimum);
                }),
            ),
        );
    });

    it('keeps the active field border at 3:1 on the field surface, also on the light fields of inverted', () => {
        SEEDS.forEach((seed) =>
            (['light', 'dark', 'inverted'] as const).forEach((scheme) => {
                const t = computeOrisoPalette(
                    { accentDark: seed, accentLight: '#000000', primary: seed },
                    scheme,
                ).tokens;
                expect(
                    contrastRatio(t['--admin-input-active-border'], t['--admin-field-surface']),
                ).toBeGreaterThanOrEqual(3);
            }),
        );
    });

    it('gives the inverted scheme the light status inks for its dark tag containers', () => {
        const t = computeOrisoPalette({}, 'inverted').tokens;
        expect(contrastRatio(t['--admin-status-success-text'], t['--m3-surface-container-low'])).toBeGreaterThanOrEqual(
            4.5,
        );
        expect(contrastRatio(t['--admin-status-warning-text'], t['--m3-surface-container-low'])).toBeGreaterThanOrEqual(
            4.5,
        );
    });
});
