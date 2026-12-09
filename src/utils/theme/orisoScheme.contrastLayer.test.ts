import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { computeOrisoPalette, type AdminContrast } from './orisoScheme';

/*
 * ORISO-Admin#1742 / ORISO-Frontend#1134 (Frank, 4 Dec 2026): contrast is a LAYER, the same as in
 * the app. Medium and High draw a visible edge around every card, tile, dialog and table; High also
 * flattens the surfaces (white / near black), drops the card elevation and underlines links.
 * Standard keeps today's look; the calm grey dark stays the default dark.
 */
const seeds = ['#a5000a', '#0b66c3', '#f2c200', '#2e7d32', '#9ed2ee'];
const schemes = ['light', 'dark'] as const;
const fills = [
    '--m3-surface',
    '--m3-surface-container-lowest',
    '--m3-surface-container-low',
    '--m3-surface-container',
    '--m3-surface-container-high',
    '--m3-surface-container-highest',
    '--admin-workspace-background',
    '--admin-form-card-surface',
    '--admin-table-surface',
    '--admin-field-surface',
    '--admin-table-footer-surface',
];
const layer = (primary: string, scheme: (typeof schemes)[number], level: AdminContrast) =>
    computeOrisoPalette({ primary }, scheme, level).tokens;

describe('contrast layer (ORISO-Admin#1742)', () => {
    it.each(schemes)('adds no layer colour in %s standard', (scheme) => {
        const tokens = layer('#a5000a', scheme, 'standard');
        expect(tokens).not.toHaveProperty('--admin-layer-edge');
        expect(tokens).not.toHaveProperty('--admin-card-outline');
    });

    it.each(schemes)('draws card and table edges of at least 3:1 in %s medium', (scheme) => {
        seeds.forEach((primary) => {
            const tokens = layer(primary, scheme, 'medium');
            expect(tokens['--admin-card-outline']).toBe(tokens['--admin-layer-edge']);
            expect(tokens['--admin-table-border']).toBe(tokens['--admin-layer-edge']);
            // Light Medium leaves the M3 ladder to app.css (its lightest to darkest static fills).
            const surfaces = fills
                .map((fill) => tokens[fill])
                .filter(Boolean)
                .concat(scheme === 'light' ? ['#ffffff', '#fcf9f9', '#f0edee', '#eae7e8', '#e4e2e2'] : []);
            surfaces.forEach((surface) =>
                expect(
                    contrastRatio(tokens['--admin-layer-edge'], surface),
                    `${primary} ${scheme} edge on ${surface}`,
                ).toBeGreaterThanOrEqual(3),
            );
        });
    });

    it.each(schemes)('draws edges of at least 7:1 on one flat surface in %s high', (scheme) => {
        seeds.forEach((primary) => {
            const tokens = layer(primary, scheme, 'high');
            expect(new Set(fills.map((fill) => tokens[fill])).size).toBe(1);
            fills.forEach((fill) =>
                expect(
                    contrastRatio(tokens['--admin-layer-edge'], tokens[fill]),
                    `${primary} ${scheme} edge on ${fill}`,
                ).toBeGreaterThanOrEqual(7),
            );
        });
    });

    it('keeps the role containers distinct on the flat high surface, even with grey accents', () => {
        schemes.forEach((scheme) => {
            const { tokens } = computeOrisoPalette(
                { primary: '#5f6368', secondary: '#5f6368', tertiary: '#5f6368' },
                scheme,
                'high',
            );
            ['--m3-primary-container', '--m3-secondary-container'].forEach((fill) =>
                expect(tokens[fill], `${scheme} ${fill}`).not.toBe(tokens['--admin-workspace-background']),
            );
        });
    });

    it('is white in light high and near black in dark high', () => {
        expect(layer('#a5000a', 'light', 'high')['--admin-workspace-background']).toBe('#ffffff');
        expect(layer('#a5000a', 'dark', 'high')['--admin-workspace-background']).toBe('#131314');
    });

    it('keeps the calm grey dark for standard and medium', () => {
        (['standard', 'medium'] as const).forEach((level) =>
            expect(layer('#a5000a', 'dark', level)['--admin-workspace-background']).toBe('#1f1f20'),
        );
    });

    it('keeps every text ink at 7:1 on the flat high surfaces', () => {
        seeds.forEach((primary) =>
            schemes.forEach((scheme) => {
                const tokens = layer(primary, scheme, 'high');
                [
                    '--m3-on-surface',
                    '--m3-on-surface-variant',
                    '--admin-form-label-text',
                    '--admin-table-text',
                    '--oriso-primary-text',
                ].forEach((ink) =>
                    expect(
                        contrastRatio(tokens[ink], tokens['--admin-workspace-background']),
                        `${primary} ${scheme} ${ink}`,
                    ).toBeGreaterThanOrEqual(7),
                );
            }),
        );
    });

    describe('the layer style rules', () => {
        const css = fs.readFileSync(path.join(process.cwd(), 'src', 'app.css'), 'utf8');

        it('drops the card elevation and underlines links in high', () => {
            const high = css.match(/html\[data-admin-personal-contrast='high'\]\s*\{([^}]*)\}/)?.[1] ?? '';
            expect(high).toMatch(/--admin-card-elevation:\s*0 0 0 transparent/);
            expect(css).toMatch(
                /html\[data-admin-personal-contrast='high'\][^{]*a\[href\][^{]*\{[^}]*text-decoration:\s*underline/,
            );
        });
    });
});
