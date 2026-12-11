import { TranslateRequest, TranslateResponse } from '../../../../types/translation';
import { isEmptyHtml } from './legalContentLanguages';
import { TRANSLATION_INCOMPLETE_ERROR_KEY, getTranslationErrorKey } from './translationErrors';

/**
 * How many single-language translate requests run at the same time. One request per
 * language keeps each call short (#1721); a small pool keeps six languages from
 * hammering the provider's rate limit.
 */
export const TRANSLATION_CONCURRENCY = 2;

interface TranslateLanguagesArgs {
    translate: (request: TranslateRequest) => Promise<TranslateResponse>;
    sourceLanguage: string;
    fieldKey: string;
    sourceHtml: string;
    languages: string[];
    concurrency?: number;
}

export interface TranslateLanguagesResult {
    /** language -> translated, non-empty HTML. */
    translations: Record<string, string>;
    /** Languages that failed or came back empty, in the requested order. */
    failedLanguages: string[];
    /** i18n key explaining the failure (first request error, else "incomplete"); null when none failed. */
    errorKey: string | null;
}

/**
 * Translates the source text into each language with its own request (never one request
 * for all of them) and reports which languages failed or came back empty. Never throws.
 */
export const translateLanguages = async ({
    translate,
    sourceLanguage,
    fieldKey,
    sourceHtml,
    languages,
    concurrency = TRANSLATION_CONCURRENCY,
}: TranslateLanguagesArgs): Promise<TranslateLanguagesResult> => {
    const translations: Record<string, string> = {};
    const errorKeyByLanguage: Record<string, string> = {};
    const queue = [...languages];

    const worker = async () => {
        for (let language = queue.shift(); language !== undefined; language = queue.shift()) {
            try {
                // Languages are processed one request at a time per worker on purpose.
                // eslint-disable-next-line no-await-in-loop
                const response = await translate({
                    sourceLang: sourceLanguage,
                    targetLangs: [language],
                    texts: { [fieldKey]: sourceHtml },
                });
                const html = response?.translations?.[language]?.[fieldKey];
                if (html === undefined || html === null || isEmptyHtml(html)) {
                    errorKeyByLanguage[language] = TRANSLATION_INCOMPLETE_ERROR_KEY;
                } else {
                    translations[language] = html;
                }
            } catch (error) {
                errorKeyByLanguage[language] = getTranslationErrorKey(error);
            }
        }
    };

    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, languages.length)) }, worker));

    const failedLanguages = languages.filter((language) => language in errorKeyByLanguage);
    const firstRequestError = failedLanguages
        .map((language) => errorKeyByLanguage[language])
        .find((key) => key !== TRANSLATION_INCOMPLETE_ERROR_KEY);
    return {
        translations,
        failedLanguages,
        errorKey: failedLanguages.length > 0 ? firstRequestError ?? TRANSLATION_INCOMPLETE_ERROR_KEY : null,
    };
};
