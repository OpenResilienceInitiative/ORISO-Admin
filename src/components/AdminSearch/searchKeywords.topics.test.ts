import { describe, expect, it } from 'vite-plus/test';
import { keywordsFor } from './searchKeywords';

/**
 * ORISO-Frontend#2926: topics are always on. "Weitere" no longer has a topics switch and the topic
 * pages no longer have a registration switch, so search must not send anyone there for one.
 */
describe('search keywords after the topic switches left (ORISO-Frontend#2926)', () => {
    it.each(['app:other', 'settings:app-settings'])('does not lead topic searches to "Weitere" (%s)', (id) => {
        const words = keywordsFor(id).join(' | ');
        ['themen', 'topics', 'fachbereiche', 'themen aktivieren', 'use topics'].forEach((word) =>
            expect(keywordsFor(id), `${word} in ${words}`).not.toContain(word),
        );
    });

    it('names the agency-link label the tile still holds', () => {
        expect(keywordsFor('app:other')).toContain('beratungsstellen-link');
    });

    it('no longer offers a registration switch on the topic page', () => {
        expect(keywordsFor('page:topics')).not.toContain('themen aktivieren');
        expect(keywordsFor('page:topics')).not.toContain('topics in registration');
    });
});
