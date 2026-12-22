import { describe, expect, it } from 'vite-plus/test';
import { berlinDayEnd, berlinDayStart } from './berlinDay';

describe('berlinDayStart / berlinDayEnd', () => {
    it('reads a plain day as the whole calendar day in Europe/Berlin, in winter', () => {
        expect(berlinDayStart('2026-12-01')).toBe('2026-11-30T23:00:00.000Z');
        expect(berlinDayEnd('2026-12-01')).toBe('2026-12-01T23:00:00.000Z');
    });

    it('follows summer time', () => {
        expect(berlinDayStart('2026-07-01')).toBe('2026-06-30T22:00:00.000Z');
        expect(berlinDayEnd('2026-07-01')).toBe('2026-07-01T22:00:00.000Z');
    });

    it('spans the switch days with their real length', () => {
        // 29 March 2026 has 23 hours in Berlin, 25 October 2026 has 25.
        expect(berlinDayEnd('2026-03-29')).toBe('2026-03-29T22:00:00.000Z');
        expect(berlinDayStart('2026-10-25')).toBe('2026-10-24T22:00:00.000Z');
        expect(berlinDayEnd('2026-10-25')).toBe('2026-10-25T23:00:00.000Z');
    });

    it('crosses month and year ends', () => {
        expect(berlinDayEnd('2026-12-31')).toBe('2026-12-31T23:00:00.000Z');
    });
});
