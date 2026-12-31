import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import assistant0 from './locales/en/assistant.json';
import assistant1 from './locales/de/assistant.json';
import assistant2 from './locales/de@informal/assistant.json';
import assistant3 from './locales/fr/assistant.json';
import assistant4 from './locales/ru/assistant.json';
import assistant5 from './locales/tr/assistant.json';
import assistant6 from './locales/ti/assistant.json';

import translationDe from './locales/de/translation.json';
import translationEn from './locales/en/translation.json';
import { directInviteLocaleKeys } from './locales/directInviteKeys';
import directInviteInformal from './locales/de@informal/directInvite.json';
import directInviteFr from './locales/fr/directInvite.json';
import directInviteRu from './locales/ru/directInvite.json';
import directInviteTr from './locales/tr/directInvite.json';
import directInviteTi from './locales/ti/directInvite.json';
import permissionsIntroInformal from './locales/de@informal/permissionsIntro.json';
import permissionsIntroFr from './locales/fr/permissionsIntro.json';
import permissionsIntroRu from './locales/ru/permissionsIntro.json';
import permissionsIntroTr from './locales/tr/permissionsIntro.json';
import permissionsIntroTi from './locales/ti/permissionsIntro.json';
import productTourInformal from './locales/de@informal/productTour.json';
import productTourFr from './locales/fr/productTour.json';
import productTourRu from './locales/ru/productTour.json';
import productTourTr from './locales/tr/productTour.json';
import productTourTi from './locales/ti/productTour.json';
import { registrationJourneyTranslations } from './locales/registrationJourneyTranslations';
import { journeysSuggestionTranslations } from './locales/journeysSuggestionTranslations';
import { sessionPolicyLocaleKeys } from './locales/sessionPolicyKeys';
import sessionPolicyFr from './locales/fr/sessionPolicy.json';
import sessionPolicyRu from './locales/ru/sessionPolicy.json';
import sessionPolicyTr from './locales/tr/sessionPolicy.json';
import sessionPolicyTi from './locales/ti/sessionPolicy.json';
import { centreLegalBlockLocaleKeys } from './locales/centreLegalBlockKeys';
import centreLegalBlockFr from './locales/fr/centreLegalBlock.json';
import centreLegalBlockRu from './locales/ru/centreLegalBlock.json';
import centreLegalBlockTr from './locales/tr/centreLegalBlock.json';
import centreLegalBlockTi from './locales/ti/centreLegalBlock.json';
import dpaConfirmationInformal from './locales/de@informal/dpaConfirmation.json';
import dpaConfirmationFr from './locales/fr/dpaConfirmation.json';
import dpaConfirmationRu from './locales/ru/dpaConfirmation.json';
import dpaConfirmationTr from './locales/tr/dpaConfirmation.json';
import dpaConfirmationTi from './locales/ti/dpaConfirmation.json';
import { staffDeletionLocaleKeys } from './locales/staffDeletionKeys';
import staffDeletionInformal from './locales/de@informal/staffDeletion.json';
import staffDeletionFr from './locales/fr/staffDeletion.json';
import staffDeletionRu from './locales/ru/staffDeletion.json';
import staffDeletionTr from './locales/tr/staffDeletion.json';
import staffDeletionTi from './locales/ti/staffDeletion.json';
import deletionSettingsFr from './locales/fr/deletionSettings.json';
import deletionSettingsRu from './locales/ru/deletionSettings.json';
import deletionSettingsTr from './locales/tr/deletionSettings.json';
import deletionSettingsTi from './locales/ti/deletionSettings.json';
import {
    DEFAULT_LANGUAGE,
    getInitialLanguage,
    normalizeLanguage,
    SUPPORTED_LANGUAGES,
    updateDocumentLanguage,
} from './utils/language';

const initialLanguage = getInitialLanguage();
updateDocumentLanguage(initialLanguage);

i18n.use(initReactI18next).init({
    debug: false, // set to true for debugging
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    keySeparator: false, // we do not use keys in form messages.welcome

    interpolation: {
        escapeValue: false, // react already safes from xss
    },

    resources: {
        'de@informal': {
            translations: {
                ...Object.fromEntries(directInviteLocaleKeys.map((key) => [key, translationDe[key]])),
                // The sign-out card addresses nobody, so the formal German texts serve both forms.
                ...Object.fromEntries(sessionPolicyLocaleKeys.map((key) => [key, translationDe[key]])),
                // The deletion card holds the sign-out card, so it must not fall back to English around it.
                ...Object.fromEntries(
                    Object.entries(translationDe).filter(([key]) => key.startsWith('globalSettings.deletion.')),
                ),
                // Received legal templates (#1024): the Admin legal texts exist only in formal German.
                // Formal German beats the English fallback for an informal-German Träger admin.
                ...Object.fromEntries(
                    Object.entries(translationDe).filter(([key]) => key.startsWith('legal.proposal.')),
                ),
                ...Object.fromEntries(centreLegalBlockLocaleKeys.map((key) => [key, translationDe[key]])),
                ...Object.fromEntries(staffDeletionLocaleKeys.map((key) => [key, translationDe[key]])),
                ...assistant2,
                ...directInviteInformal,
                ...dpaConfirmationInformal,
                ...permissionsIntroInformal,
                ...productTourInformal,
                ...staffDeletionInformal,
                ...registrationJourneyTranslations('de@informal'),
                ...journeysSuggestionTranslations('de@informal'),
            },
        },
        fr: {
            translations: {
                ...assistant3,
                ...directInviteFr,
                ...sessionPolicyFr,
                ...centreLegalBlockFr,
                ...dpaConfirmationFr,
                ...permissionsIntroFr,
                ...productTourFr,
                ...staffDeletionFr,
                ...deletionSettingsFr,
                ...registrationJourneyTranslations('fr'),
                ...journeysSuggestionTranslations('fr'),
            },
        },
        ru: {
            translations: {
                ...assistant4,
                ...directInviteRu,
                ...sessionPolicyRu,
                ...centreLegalBlockRu,
                ...dpaConfirmationRu,
                ...permissionsIntroRu,
                ...productTourRu,
                ...staffDeletionRu,
                ...deletionSettingsRu,
                ...registrationJourneyTranslations('ru'),
                ...journeysSuggestionTranslations('ru'),
            },
        },
        tr: {
            translations: {
                ...assistant5,
                ...directInviteTr,
                ...sessionPolicyTr,
                ...centreLegalBlockTr,
                ...dpaConfirmationTr,
                ...permissionsIntroTr,
                ...productTourTr,
                ...staffDeletionTr,
                ...deletionSettingsTr,
                ...registrationJourneyTranslations('tr'),
                ...journeysSuggestionTranslations('tr'),
            },
        },
        ti: {
            translations: {
                ...assistant6,
                ...directInviteTi,
                ...sessionPolicyTi,
                ...centreLegalBlockTi,
                ...dpaConfirmationTi,
                ...permissionsIntroTi,
                ...productTourTi,
                ...staffDeletionTi,
                ...deletionSettingsTi,
                ...registrationJourneyTranslations('ti'),
                ...journeysSuggestionTranslations('ti'),
            },
        },

        en: {
            translations: {
                ...translationEn,
                ...assistant0,
                ...registrationJourneyTranslations('en'),
                ...journeysSuggestionTranslations('en'),
            },
        },
        de: {
            translations: {
                ...translationDe,
                ...assistant1,
                ...registrationJourneyTranslations('de'),
                ...journeysSuggestionTranslations('de'),
            },
        },
    },
    // have a common namespace used around the full app
    ns: ['translations'],
    defaultNS: 'translations',
    // allow an empty value to count as invalid (by default is true)
    returnEmptyString: false,
});

i18n.on('languageChanged', (nextLanguage) => {
    const language = normalizeLanguage(nextLanguage) || DEFAULT_LANGUAGE;
    updateDocumentLanguage(language);
});

export default i18n;
