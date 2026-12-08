import { describe, expect, it } from 'vite-plus/test';
import {
    DEFAULT_REGISTRATION_ENTRY,
    isTopicsAddonSkipped,
    registrationEntryProblems,
    showsTopicIcons,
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

    it('takes the topic pictures only as "show" or "hide", with either selection', () => {
        expect(registrationEntryProblems({ topicSelection: 'single', topicIcons: 'hide' })).toEqual([]);
        expect(registrationEntryProblems({ topicSelection: 'multiple', topicIcons: 'show' })).toEqual([]);
        ['hidden', '', true, null].forEach((topicIcons) =>
            expect(registrationEntryProblems({ topicSelection: 'single', topicIcons })).toEqual([
                { code: 'topicIcons', field: 'topicIcons' },
            ]),
        );
    });

    it('shows the topic pictures unless the entry hides them', () => {
        expect(showsTopicIcons(undefined)).toBe(true);
        expect(showsTopicIcons(DEFAULT_REGISTRATION_ENTRY)).toBe(true);
        expect(showsTopicIcons({ topicSelection: 'single', topicIcons: 'show' })).toBe(true);
        expect(showsTopicIcons({ topicSelection: 'multiple', topicIcons: 'hide' })).toBe(false);
    });

    it('skips the "Weitere Themen" step only while several topics are asked', () => {
        expect(isTopicsAddonSkipped(topicsAddon, { topicSelection: 'multiple' })).toBe(true);
        expect(isTopicsAddonSkipped(topicsAddon, { topicSelection: 'single' })).toBe(false);
        expect(isTopicsAddonSkipped(topicsAddon, undefined)).toBe(false);
        expect(isTopicsAddonSkipped({ ...topicsAddon, addon: 'age' }, { topicSelection: 'multiple' })).toBe(false);
    });
});
