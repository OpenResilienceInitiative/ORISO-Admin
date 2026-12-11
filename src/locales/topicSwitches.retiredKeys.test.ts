import { describe, expect, it } from 'vite-plus/test';
import translationDe from './de/translation.json';
import translationEn from './en/translation.json';
import enManual from '../../scripts/en-translations-manual.json';

const de = translationDe as Record<string, string>;
const en = translationEn as Record<string, string>;
const manual = enManual as Record<string, string>;

/**
 * ORISO-Frontend#2926 (Frank, 2026-12-11): topics are always on. The switches "Themen nutzen" and
 * "Themen in der Registrierung" left the Träger admin, and a centre without a topic can no longer be
 * activated "anyway". Their texts must not come back through the locale files or the English manual
 * file that the sync script copies from.
 */
const retiredKeys = [
    'tenants.appSettings.otherFunctions.allowTopicCreation.title',
    'tenants.appSettings.otherFunctions.allowTopicCreation.description',
    'tenants.appSettings.otherFunctions.mtsd.allowTopicCreation.title',
    'tenants.appSettings.otherFunctions.mtsd.allowTopicCreation.description',
    'topics.featureToggle',
    'topics.featureToggle.off.title',
    'topics.featureToggle.off.description',
    'topics.featureToggle.on.title',
    'topics.featureToggle.on.description',
    'topicCatalogue.registrationSwitch',
    'topicCatalogue.registrationTitle',
    'agency.form.registrationSettings.noTopicConfirm.title',
    'agency.form.registrationSettings.noTopicConfirm.text',
    'agency.form.registrationSettings.noTopicConfirm.cancel',
    'agency.form.registrationSettings.noTopicConfirm.confirm',
    'entityStatus.activationTopicsLoading',
    'entityStatus.activationTopicsError',
] as const;

describe('retired topic switch keys (ORISO-Frontend#2926)', () => {
    it.each(retiredKeys)('drops %s from de, en, and the English manual file', (key) => {
        expect(de[key]).toBeUndefined();
        expect(en[key]).toBeUndefined();
        expect(manual[key]).toBeUndefined();
    });

    it('carries the block that replaces the "activate anyway" dialog in de and en', () => {
        expect(de['entityStatus.activationNoTopic']).toContain('mindestens ein Thema');
        expect(en['entityStatus.activationNoTopic']).toContain('at least one topic');
    });
});
