import { describe, expect, it } from 'vite-plus/test';
import { buildSeedUpdate, getAccentDark, getAccentLight, getSignal, readSeeds } from './themeSeeds';

describe('theme seed helpers', () => {
    it('prefers new seed names while keeping compatibility aliases', () => {
        expect(getAccentDark({ accentDark: '#111111', primary: '#222222' })).toBe('#111111');
        expect(getAccentDark({ primary: '#222222' })).toBe('#222222');
        expect(getAccentLight({ accentLight: '#aaaaaa', accent: '#bbbbbb' })).toBe('#aaaaaa');
        expect(getAccentLight({ accent: '#bbbbbb' })).toBe('#bbbbbb');
        expect(getSignal({ signal: '#b1005e' })).toBe('#b1005e');
    });

    it('reads backend theming fields into seed aliases', () => {
        expect(readSeeds({ primaryColor: '#123456', accent: '#abcdef', signal: '#00aa55' })).toEqual({
            accent: '#abcdef',
            accentDark: '#123456',
            accentLight: '#abcdef',
            primary: '#123456',
            signal: '#00aa55',
        });
    });

    it('builds backend update payloads from seed values including signal', () => {
        expect(buildSeedUpdate({ accentDark: '#111111', accentLight: '#eeeeee', signal: '#00aa55' })).toEqual({
            accent: '#eeeeee',
            primaryColor: '#111111',
            signal: '#00aa55',
        });
    });

    it('omits blank, whitespace, and absent seeds instead of writing empty values', () => {
        expect(buildSeedUpdate({ accentDark: '#111111' })).toEqual({ primaryColor: '#111111' });
        expect(buildSeedUpdate({ accentDark: '#111111', accentLight: '' })).toEqual({ primaryColor: '#111111' });
        expect(buildSeedUpdate({ accentDark: '  ', accentLight: '   ' })).toEqual({});
        expect(buildSeedUpdate({ accentDark: '#111111', accentLight: '#eeeeee', signal: '' })).toEqual({
            accent: '#eeeeee',
            primaryColor: '#111111',
        });
        expect(buildSeedUpdate({})).toEqual({});
    });

    it('never writes secondaryColor or signal as empty placeholders', () => {
        expect(buildSeedUpdate({ accentDark: '#111111', accentLight: '#eeeeee' })).not.toHaveProperty('secondaryColor');
        expect(buildSeedUpdate({ accentDark: '#111111', accentLight: '#eeeeee' })).not.toHaveProperty('signal');
    });

    describe('greyWarmth (Grautonwärme)', () => {
        it('reads an own value, a deliberate 0 included, and null as not set', () => {
            expect(readSeeds({ primaryColor: '#123456', greyWarmth: -4 }).greyWarmth).toBe(-4);
            expect(readSeeds({ primaryColor: '#123456', greyWarmth: 0 }).greyWarmth).toBe(0);
            expect(readSeeds({ primaryColor: '#123456', greyWarmth: null }).greyWarmth).toBeUndefined();
            expect(readSeeds({ primaryColor: '#123456' }).greyWarmth).toBeUndefined();
        });

        it('writes an integer in range, 0 and negatives included', () => {
            expect(buildSeedUpdate({ accentDark: '#111111', greyWarmth: 7 })).toEqual({
                primaryColor: '#111111',
                greyWarmth: 7,
            });
            expect(buildSeedUpdate({ greyWarmth: 0 })).toEqual({ greyWarmth: 0 });
            expect(buildSeedUpdate({ greyWarmth: -12 })).toEqual({ greyWarmth: -12 });
        });

        // null means "keep" on the server: it is never sent, and nothing invalid is either.
        it.each([undefined, null, 13, -13, 1.5, Number.NaN])('never writes %s', (value) => {
            expect(buildSeedUpdate({ accentDark: '#111111', greyWarmth: value as number })).toEqual({
                primaryColor: '#111111',
            });
        });
    });
});
