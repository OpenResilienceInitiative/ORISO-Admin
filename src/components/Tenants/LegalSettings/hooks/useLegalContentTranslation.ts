import { useEffect, useMemo, useState } from 'react';
import { TranslateRequest, TranslateResponse } from '../../../../types/translation';
import { isEmptyHtml, mergeLegalContentMap } from '../utils/legalContentLanguages';
import {
    LEGAL_SOURCE_LANGUAGE,
    LEGAL_TRANSLATION_FIELD_KEY,
    buildTranslationMeta,
    metaKeyFor,
} from '../utils/translationMeta';
import { TRANSLATION_DEFAULT_ERROR_KEY, getTranslationErrorKey } from '../utils/translationErrors';

/**
 * Parallel translate calls on publish. One call per language keeps each request within
 * the provider's per-call time (the backend translates the languages of one call one
 * after another, so six languages in one call outlived the request, #1721); two at a
 * time keeps the provider's rate limit out of reach.
 */
export const TRANSLATION_CONCURRENCY = 2;

type LanguageTranslation = { language: string; html?: string; errorKey?: string };

const translateEach = async (
    languages: string[],
    translateOne: (language: string) => Promise<LanguageTranslation>,
): Promise<LanguageTranslation[]> => {
    const results: LanguageTranslation[] = [];
    let next = 0;
    const worker = async () => {
        while (next < languages.length) {
            const language = languages[next];
            next += 1;
            // eslint-disable-next-line no-await-in-loop
            results.push(await translateOne(language));
        }
    };
    await Promise.all(Array.from({ length: Math.min(TRANSLATION_CONCURRENCY, languages.length) }, worker));
    return results;
};

interface UseLegalContentTranslationArgs {
    /** The complete stored content map (language -> HTML), including keys we do not render. */
    initialContentByLanguage: Record<string, string>;
    /** The languages offered for editing. */
    languages: string[];
    /**
     * Explicit override of the language shown first. Without it the editor opens on the
     * legal source language ("Rechtssprache") — NOT on the admin's UI language: the legal
     * texts are authored in the source language, and an editor that opens elsewhere lets
     * an admin publish into a language their advice seekers never read (#718). When the
     * source language is not offered either, the first offered language is shown.
     */
    defaultLanguage?: string;
    /** Translate call (usually useTranslateLegalContent().translate). Absent = no translation UI. */
    onTranslate?: (request: TranslateRequest) => Promise<TranslateResponse>;
    /** Publishes the complete merged content map. */
    onPublish: (contentByLanguage: Record<string, string>) => void;
}

/**
 * Shared editing + machine-translation state of the legal cards (DPA and department
 * data privacy policy):
 *
 * - tracks per-language edits and the "fresh" `__meta` entries of languages that were
 *   machine-translated in this session (a manual edit of such a language drops its fresh
 *   meta again; stored meta always passes through unchanged — the backend clears it on a
 *   manual save),
 * - drives the translate-on-publish modal: translate the source text into each selected
 *   target language (one call per language, bounded concurrency), merge results + meta into
 *   the complete map, publish — only when every selected language succeeded. Failed
 *   languages are named and retried alone; successful ones stay in the editor. Or publish
 *   without translation (skip / no targets),
 * - drives the per-field "translate this language from the source" button,
 * - maps backend error codes to human i18n message keys (never raw codes).
 */
export const useLegalContentTranslation = ({
    initialContentByLanguage,
    languages,
    defaultLanguage,
    onTranslate,
    onPublish,
}: UseLegalContentTranslationArgs) => {
    // v1: the platform's legal source language ("Rechtssprache") is always German.
    const sourceLanguage = languages.includes(LEGAL_SOURCE_LANGUAGE) ? LEGAL_SOURCE_LANGUAGE : languages[0];
    const preferredLanguage = defaultLanguage && languages.includes(defaultLanguage) ? defaultLanguage : sourceLanguage;

    const [edits, setEdits] = useState<Record<string, string>>({});
    const [freshMeta, setFreshMeta] = useState<Record<string, string>>({});
    const [activeLanguage, setActiveLanguage] = useState(preferredLanguage);
    // Whether the admin engaged with the shown language (picked one or edited it) —
    // only then may a late change of the offered languages not switch it away.
    const [languageEngaged, setLanguageEngaged] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [sourceWarningOpen, setSourceWarningOpen] = useState(false);
    const [translating, setTranslating] = useState(false);
    const [modalErrorKey, setModalErrorKey] = useState<string | null>(null);
    const [failedLanguages, setFailedLanguages] = useState<string[]>([]);
    // Source text each language was machine-translated from this session — a retry
    // only requests the languages that are missing for the current source.
    const [translatedFrom, setTranslatedFrom] = useState<Record<string, string>>({});
    const [fieldTranslating, setFieldTranslating] = useState(false);
    const [fieldErrorKey, setFieldErrorKey] = useState<string | null>(null);
    const targetLanguages = useMemo(
        () => languages.filter((language) => language !== sourceLanguage),
        [languages, sourceLanguage],
    );

    // The offered languages can change after mount (tenant settings and stored content
    // load asynchronously) while useState evaluates its initializer only once. Re-run
    // the automatic selection then — but never switch away from a language the admin
    // engaged with, unless it stopped being offered altogether.
    useEffect(() => {
        if (!languages.includes(activeLanguage)) {
            setActiveLanguage(preferredLanguage);
            setLanguageEngaged(false);
        } else if (!languageEngaged && activeLanguage !== preferredLanguage) {
            setActiveLanguage(preferredLanguage);
        }
    }, [languages, activeLanguage, preferredLanguage, languageEngaged]);

    const currentContent = edits[activeLanguage] ?? initialContentByLanguage[activeLanguage] ?? '';
    const sourceContent = edits[sourceLanguage] ?? initialContentByLanguage[sourceLanguage] ?? '';

    /** Edits plus the fresh `__meta` entries of this session's machine translations. */
    const editsWithMeta = useMemo(() => {
        const withMeta: Record<string, string> = { ...edits };
        Object.entries(freshMeta).forEach(([language, meta]) => {
            withMeta[metaKeyFor(language)] = meta;
        });
        return withMeta;
    }, [edits, freshMeta]);

    /** The complete current map (stored + edited) — also used for the status labels. */
    const contentMapWithEdits = useMemo(
        () => mergeLegalContentMap(initialContentByLanguage, editsWithMeta),
        [initialContentByLanguage, editsWithMeta],
    );

    const selectLanguage = (language: string) => {
        setLanguageEngaged(true);
        setActiveLanguage(language);
    };

    const handleEditorChange = (html: string) => {
        setLanguageEngaged(true);
        setEdits((prev) => ({ ...prev, [activeLanguage]: html }));
        // A manual edit replaces a translation made in this session, so its fresh
        // meta must not be published. Stored meta is untouched (backend clears it).
        setFreshMeta((prev) => {
            if (!(activeLanguage in prev)) {
                return prev;
            }
            const { [activeLanguage]: dropped, ...rest } = prev;
            return rest;
        });
        setFieldErrorKey(null);
    };

    const buildPublishMap = () => mergeLegalContentMap(initialContentByLanguage, editsWithMeta);

    const canTranslate = !!onTranslate && targetLanguages.length > 0 && !isEmptyHtml(sourceContent);

    // Non-source languages the admin authored by hand this session. Machine
    // translations (still carrying their fresh meta) came FROM the source text, so
    // they are no evidence of authoring into the wrong language.
    const editedNonSourceLanguages = useMemo(
        () => Object.keys(edits).filter((language) => language !== sourceLanguage && !(language in freshMeta)),
        [edits, freshMeta, sourceLanguage],
    );
    // The #718 failure shape: translations were edited while the variant the advice
    // seekers actually read stayed untouched. Publishing stays possible — the warning
    // modal only makes the gap explicit before it goes live (#720).
    const sourceUntouchedOnPublish = editedNonSourceLanguages.length > 0 && !(sourceLanguage in edits);

    /** Continues into the regular publish flow (translate modal when possible). */
    const proceedToPublish = () => {
        if (!canTranslate) {
            onPublish(buildPublishMap());
            return;
        }
        setModalErrorKey(null);
        setFailedLanguages([]);
        setModalOpen(true);
    };

    /** Publish entry point: warns first when the source language was left untouched. */
    const requestPublish = () => {
        if (sourceUntouchedOnPublish) {
            setSourceWarningOpen(true);
            return;
        }
        proceedToPublish();
    };

    /** Source-warning confirm: publish anyway. */
    const confirmSourceWarning = () => {
        setSourceWarningOpen(false);
        proceedToPublish();
    };

    /** Source-warning cancel: back to the editor, nothing published. */
    const cancelSourceWarning = () => setSourceWarningOpen(false);

    /** "Publish without translation" (modal skip button) — also used when nothing is selected. */
    const publishWithoutTranslation = () => {
        setModalOpen(false);
        onPublish(buildPublishMap());
    };

    const closeModal = () => {
        if (!translating) {
            setModalOpen(false);
        }
    };

    /**
     * Modal confirm: one translate call per selected language that is not yet translated
     * from the current source text, then merge + publish. Any failed language blocks the
     * publication; the successful translations stay as editor changes for the retry.
     */
    const translateAndPublish = async (selectedLanguages: string[]) => {
        if (!onTranslate || selectedLanguages.length === 0) {
            publishWithoutTranslation();
            return;
        }
        setTranslating(true);
        setModalErrorKey(null);
        setFailedLanguages([]);
        try {
            const pending = selectedLanguages.filter(
                (language) =>
                    !(language in freshMeta && language in edits && translatedFrom[language] === sourceContent),
            );
            const results = await translateEach(pending, async (language) => {
                try {
                    const response = await onTranslate({
                        sourceLang: sourceLanguage,
                        targetLangs: [language],
                        texts: { [LEGAL_TRANSLATION_FIELD_KEY]: sourceContent },
                    });
                    const html = response.translations?.[language]?.[LEGAL_TRANSLATION_FIELD_KEY];
                    // An empty answer is a failure too — never publish an incomplete set.
                    return html ? { language, html } : { language, errorKey: TRANSLATION_DEFAULT_ERROR_KEY };
                } catch (error) {
                    return { language, errorKey: getTranslationErrorKey(error) };
                }
            });
            const at = new Date().toISOString();
            const translatedContent: Record<string, string> = {};
            const translatedMeta: Record<string, string> = {};
            const sources: Record<string, string> = {};
            results.forEach(({ language, html }) => {
                if (html) {
                    translatedContent[language] = html;
                    translatedMeta[language] = buildTranslationMeta(sourceLanguage, at);
                    sources[language] = sourceContent;
                }
            });
            // Generated text is an editor change. Keep it available when a later
            // confirmation is cancelled, a language failed or the publication fails.
            setEdits((current) => ({ ...current, ...translatedContent }));
            setFreshMeta((current) => ({ ...current, ...translatedMeta }));
            setTranslatedFrom((current) => ({ ...current, ...sources }));
            const failed = selectedLanguages.filter((language) =>
                results.some((result) => result.language === language && result.errorKey),
            );
            if (failed.length > 0) {
                setFailedLanguages(failed);
                setModalErrorKey(results.find((result) => result.language === failed[0])?.errorKey ?? null);
                return;
            }
            const additions: Record<string, string> = { ...translatedContent };
            Object.entries(translatedMeta).forEach(([language, meta]) => {
                additions[metaKeyFor(language)] = meta;
            });
            setModalOpen(false);
            // Deselected languages stay untouched (not stored -> user app falls back to the original).
            onPublish({ ...buildPublishMap(), ...additions });
        } finally {
            setTranslating(false);
        }
    };

    /** Per-field button: translate ONLY the active language from the source into the editor. */
    const translateActiveField = async () => {
        if (!onTranslate || activeLanguage === sourceLanguage) {
            return;
        }
        setFieldTranslating(true);
        setFieldErrorKey(null);
        try {
            const response = await onTranslate({
                sourceLang: sourceLanguage,
                targetLangs: [activeLanguage],
                texts: { [LEGAL_TRANSLATION_FIELD_KEY]: sourceContent },
            });
            const html = response.translations?.[activeLanguage]?.[LEGAL_TRANSLATION_FIELD_KEY];
            if (html) {
                const translatedLanguage = activeLanguage;
                setEdits((prev) => ({ ...prev, [translatedLanguage]: html }));
                setFreshMeta((prev) => ({ ...prev, [translatedLanguage]: buildTranslationMeta(sourceLanguage) }));
            }
        } catch (error) {
            setFieldErrorKey(getTranslationErrorKey(error));
        } finally {
            setFieldTranslating(false);
        }
    };

    return {
        activeLanguage,
        setActiveLanguage: selectLanguage,
        currentContent,
        sourceLanguage,
        targetLanguages,
        contentMapWithEdits,
        handleEditorChange,
        buildPublishMap,
        // publish + modal
        requestPublish,
        sourceWarningOpen,
        editedNonSourceLanguages,
        confirmSourceWarning,
        cancelSourceWarning,
        modalOpen,
        closeModal,
        translating,
        modalErrorKey,
        failedLanguages,
        translateAndPublish,
        publishWithoutTranslation,
        // per-field translate
        showFieldTranslate: !!onTranslate && activeLanguage !== sourceLanguage,
        fieldTranslateDisabled: isEmptyHtml(sourceContent),
        fieldTranslating,
        fieldErrorKey,
        translateActiveField,
    };
};
