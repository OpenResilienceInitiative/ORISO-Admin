import { describe, expect, it } from 'vite-plus/test';
import { isJourneyImageType, JOURNEY_IMAGE_MAX_BYTES, shrunkSize } from './journeyImage';

describe('a picture for the screen after the registration', () => {
    it('takes PNG, JPEG and WebP only', () => {
        expect(['image/png', 'image/jpeg', 'image/webp'].every(isJourneyImageType)).toBe(true);
        expect(isJourneyImageType('image/svg+xml')).toBe(false);
        expect(isJourneyImageType('image/gif')).toBe(false);
    });

    it('sends a small picture as it is', () => {
        expect(shrunkSize(1600, 900, JOURNEY_IMAGE_MAX_BYTES)).toBeUndefined();
        expect(shrunkSize(800, 600, 200_000)).toBeUndefined();
    });

    it('scales the longer side down to 1600 px', () => {
        expect(shrunkSize(4000, 3000, 500_000)).toEqual({ width: 1600, height: 1200 });
        expect(shrunkSize(1000, 3200, 500_000)).toEqual({ width: 500, height: 1600 });
    });

    it('re-encodes a picture too heavy at its size', () => {
        expect(shrunkSize(1200, 900, JOURNEY_IMAGE_MAX_BYTES + 1)).toEqual({ width: 1200, height: 900 });
    });
});
