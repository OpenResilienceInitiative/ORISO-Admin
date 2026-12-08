import { describe, expect, it } from 'vite-plus/test';
import {
    DEFAULT_REGISTRATION_ENTRY,
    isTopicsAddonSkipped,
    registrationEntryProblems,
    type JourneyStep,
} from './journey';

const topicsAddon: JourneyStep = { id: 's', kind: 'addon', addon: 'topics', title: {}, description: {} };

describe('the registration entry rules (ADR-040)', () => {
    it('accepts the default and a complete "multiple" entry', () => {
        expect(registrationEntryProblems(DEFAULT_REGISTRATION_ENTRY)).toEqual([]);
        expect(
            registrationEntryProblems({
                topicSelection: 'multiple',
                topicsTitle: { de: 'Welche Probleme liegen vor?', en: 'Which problems?' },
                topicsDescription: { de: 'Mehrere sind möglich.' },
                mainTitle: { 'de@informal': 'Was ist am wichtigsten?' },
                mainDescription: {},
            }),
        ).toEqual([]);
    });

    it('refuses an unknown topic selection and a missing one', () => {
        expect(registrationEntryProblems({ topicSelection: 'all' })).toEqual([
            { code: 'topicSelection', field: 'topicSelection' },
        ]);
        expect(registrationEntryProblems({})).toEqual([{ code: 'topicSelection', field: 'topicSelection' }]);
    });

    it('refuses unknown keys and anything that is not an object', () => {
        expect(registrationEntryProblems({ topicSelection: 'single', title: { de: 'x' } })).toEqual([
            { code: 'unknownKey', field: 'title' },
        ]);
        expect(registrationEntryProblems(null)).toEqual([{ code: 'unknownKey', field: 'entry' }]);
        expect(registrationEntryProblems([])).toEqual([{ code: 'unknownKey', field: 'entry' }]);
    });

    it('takes texts only per known language, as strings, within the server limits', () => {
        expect(
            registrationEntryProblems({
                topicSelection: 'multiple',
                topicsTitle: { xx: 'Hallo' },
                topicsDescription: 'Hallo',
                mainTitle: { de: 42 },
                mainDescription: { en: 'x'.repeat(2001) },
            }),
        ).toEqual([
            { code: 'unknownLanguage', field: 'topicsTitle.xx' },
            { code: 'notText', field: 'topicsDescription' },
            { code: 'notText', field: 'mainTitle.de' },
            { code: 'tooLong', field: 'mainDescription.en' },
        ]);
        expect(
            registrationEntryProblems({
                topicSelection: 'multiple',
                mainTitle: { de: 'x'.repeat(500) },
                topicsDescription: { de: 'x'.repeat(2000) },
            }),
        ).toEqual([]);
        expect(registrationEntryProblems({ topicSelection: 'multiple', mainTitle: { de: 'x'.repeat(501) } })).toEqual([
            { code: 'tooLong', field: 'mainTitle.de' },
        ]);
    });

    it('skips the "Weitere Themen" step only while several topics are asked', () => {
        expect(isTopicsAddonSkipped(topicsAddon, { topicSelection: 'multiple' })).toBe(true);
        expect(isTopicsAddonSkipped(topicsAddon, { topicSelection: 'single' })).toBe(false);
        expect(isTopicsAddonSkipped(topicsAddon, undefined)).toBe(false);
        expect(isTopicsAddonSkipped({ ...topicsAddon, addon: 'age' }, { topicSelection: 'multiple' })).toBe(false);
    });
});
