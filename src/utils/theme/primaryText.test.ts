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
        expect(contrastRatio(t['--oriso-primary-text'], '#eae7e8')).toBeGreaterThanOrEqual(7);
    });
});
