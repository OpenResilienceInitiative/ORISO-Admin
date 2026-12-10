import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataProcessingAgreementCard } from './index';
import { TranslationApiError } from '../../../../../api/tenant/translation';
import { TranslateResponse } from '../../../../../types/translation';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: unknown) => {
            if (typeof options === 'string') {
                return options;
            }
            if (options && typeof options === 'object') {
                return `${key}:${Object.values(options).join(':')}`;
            }
            return key;
        },
        i18n: { language: 'de' },
    }),
}));

// TipTap pulls heavy editor deps; stub the M3 shell to a plain node that mirrors its
// contract: echoes the value, renders the slots, lets the test emit an edit when an
// onChange handler is wired, exposes the publish action unless read-only, and mirrors
// the version select (one node per version; restore hands the version's content back).
vi.mock('../../../../FormPluginEditor/M3RichTextEditor', () => ({
    M3RichTextEditor: ({
        value,
        onChange,
        readOnly,
        publishing,
        onPublish,
        onSaveDraft,
        languageSlot,
        helpSlot,
        headerAction,
        snackbarSlot,
        aboveEditorSlot,
        belowSlot,
        versions,
        onRestoreVersion,
        hideHeader,
    }: {
        value: string;
        onChange?: (html: string) => void;
        readOnly?: boolean;
        publishing?: boolean;
        onPublish?: (html: string) => void;
        onSaveDraft?: (html: string) => void;
        languageSlot?: React.ReactNode;
        helpSlot?: React.ReactNode;
        headerAction?: React.ReactNode;
        snackbarSlot?: React.ReactNode;
        aboveEditorSlot?: React.ReactNode;
        belowSlot?: React.ReactNode;
        versions?: { id: string; label: string; content: string; restorable?: boolean }[];
        onRestoreVersion?: (content: string) => void;
        hideHeader?: boolean;
    }) => (
        <div
            data-testid="editor"
            data-value={value}
            data-readonly={readOnly ? 'true' : 'false'}
            data-hide-header={hideHeader ? 'true' : 'false'}
            data-has-language-slot={languageSlot ? 'true' : 'false'}
        >
            {languageSlot}
            {headerAction}
            {helpSlot}
            {snackbarSlot}
            {aboveEditorSlot}
            {!readOnly && onChange && (
                <button type="button" onClick={() => onChange('<p>edited</p>')}>
                    edit
                </button>
            )}
            {!readOnly && onPublish && (
                <button type="button" disabled={publishing} onClick={() => onPublish(value)}>
                    legal.m3Editor.publish
                </button>
            )}
            {!readOnly && onSaveDraft && (
                <button type="button" onClick={() => onSaveDraft(value)}>
                    legal.m3Editor.saveDraft
                </button>
            )}
            {(versions ?? []).map((version) => (
                <div key={version.id} data-testid={`version-${version.id}`} data-content={version.content}>
                    {version.label}
                    {onRestoreVersion && version.restorable !== false && (
                        <button type="button" onClick={() => onRestoreVersion(version.content)}>
                            restore {version.id}
                        </button>
                    )}
                </div>
            ))}
            {belowSlot}
        </div>
    ),
}));

beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });

    // antd's dropdown portal (rc-util scroll locker) calls the two-arg
    // getComputedStyle(el, pseudoEl) which jsdom does not implement. Drop the
    // pseudo-element so the language menu can open in the test environment.
    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => originalGetComputedStyle(el));
});

const publishButtonName = 'legal.m3Editor.publish';

describe('DataProcessingAgreementCard', () => {
    it('omits the language control entirely when only one content language exists', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={[]}
                onPublish={vi.fn()}
            />,
        );

        expect(screen.getByTestId('editor')).toHaveAttribute('data-has-language-slot', 'false');
    });

    it('keeps the other languages when publishing after editing only one language', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={onPublish}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: publishButtonName }));
        // Only the non-source language was edited — the source warning is confirmed away (#720).
        await user.click(await screen.findByRole('button', { name: 'legal.publishWarning.confirm' }));

        expect(onPublish).toHaveBeenCalledWith({ de: '<p>DE</p>', en: '<p>edited</p>' });
    });

    it('passes unknown keys through untouched on publish', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', de__meta: 'meta', fr: '<p>FR</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: publishButtonName }));

        expect(onPublish).toHaveBeenCalledWith({ de: '<p>edited</p>', de__meta: 'meta', fr: '<p>FR</p>' });
    });

    it('does not add a language the admin never filled', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));

        expect(onPublish).toHaveBeenCalledWith({ de: '<p>DE</p>' });
    });

    it('switches the shown language via the language select', async () => {
        const user = userEvent.setup();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={() => undefined}
            />,
        );

        expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>DE</p>');

        await user.click(screen.getByRole('button', { name: /languages:/ }));
        await user.click(await screen.findByText('en'));

        expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN</p>');
    });

    it('hides the language select when only one language is active', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={[]}
                onPublish={() => undefined}
            />,
        );
        expect(screen.queryByRole('button', { name: /languages:/ })).not.toBeInTheDocument();
    });

    it('labels the source language as original and MT languages as machine translated', async () => {
        const user = userEvent.setup();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{
                    de: '<p>DE</p>',
                    en: '<p>EN</p>',
                    en__meta: '{"mt":true,"src":"de","at":"2026-07-01T10:00:00Z"}',
                }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={() => undefined}
            />,
        );

        // Open the language menu via the split-button's dropdown trigger.
        await user.click(screen.getByRole('button', { name: /languages:/ }));

        // Mocked t(): "key:interpolated-language". The menu lists each language with
        // its translation status (source = original, MT = machine translated).
        expect(await screen.findByText('legal.translation.label.original:de')).toBeInTheDocument();
        expect(screen.getByText('legal.translation.label.machineTranslated:en')).toBeInTheDocument();
    });

    it('renders read-only without a publish button or editable editor', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={[]}
                onPublish={() => undefined}
                readOnly
            />,
        );

        expect(screen.queryByRole('button', { name: publishButtonName })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'edit' })).not.toBeInTheDocument();
        // Without token roles the help texts resolve to the agency view of the published DPA.
        expect(screen.getByText('legal.help.dpa.agency.published.text')).toBeInTheDocument();
        expect(screen.getByText('legal.help.dpa.agency.published.hint')).toBeInTheDocument();
        expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>DE</p>');
    });
});

describe('DataProcessingAgreementCard — version select wiring (#268)', () => {
    const storedVersions = [
        { id: 'v2', label: '1. Jul 2026', content: '{"de":"<p>DE v2</p>","en":"<p>EN v2</p>"}' },
        { id: 'v1', label: '1. Mai 2026', content: '{"de":"<p>DE v1</p>"}' },
    ];

    it('feeds the versions to the editor select in the active language', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={storedVersions}
                onPublish={() => undefined}
            />,
        );

        expect(screen.getByTestId('version-v2')).toHaveAttribute('data-content', '<p>EN v2</p>');
        // v1 was never translated: fall back to its first stored language, never an empty page.
        expect(screen.getByTestId('version-v1')).toHaveAttribute('data-content', '<p>DE v1</p>');
    });

    it('re-picks the version texts when the admin switches the language', async () => {
        const user = userEvent.setup();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={storedVersions}
                onPublish={() => undefined}
            />,
        );

        expect(screen.getByTestId('version-v2')).toHaveAttribute('data-content', '<p>DE v2</p>');

        await user.click(screen.getByRole('button', { name: /languages:/ }));
        await user.click(await screen.findByText('en'));

        expect(screen.getByTestId('version-v2')).toHaveAttribute('data-content', '<p>EN v2</p>');
    });

    it('restore copies the version text into the current draft and publishes it (restore = copy)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={storedVersions}
                onPublish={onPublish}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'restore v2' }));
        expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN v2</p>');

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        // The restore only changed the non-source draft — the source warning is confirmed away (#720).
        await user.click(await screen.findByRole('button', { name: 'legal.publishWarning.confirm' }));
        // Only the active language's draft was replaced — the other languages stay untouched.
        expect(onPublish).toHaveBeenCalledWith({ de: '<p>DE</p>', en: '<p>EN v2</p>' });
    });

    it('does not restore fallback German content into an English draft', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={storedVersions}
                onPublish={vi.fn()}
            />,
        );

        expect(screen.getByTestId('version-v1')).toHaveAttribute('data-content', '<p>DE v1</p>');
        expect(screen.queryByRole('button', { name: 'restore v1' })).not.toBeInTheDocument();
    });
    it('offers no restore in read-only mode (agency page: look, do not edit)', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={storedVersions}
                onPublish={() => undefined}
                readOnly
            />,
        );

        // The versions are still browsable, but nothing offers a restore.
        expect(screen.getByTestId('version-v2')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /restore/ })).not.toBeInTheDocument();
    });

    it('no longer renders the separate look-back viewer below the editor', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={storedVersions}
                onPublish={() => undefined}
            />,
        );

        expect(screen.queryByText('tenants.legal.version.history')).not.toBeInTheDocument();
    });
});

const confirmButtonName = 'legal.translation.modal.confirm';
const skipButtonName = 'legal.translation.modal.skip';
const fieldButtonName = 'legal.translation.field.button';

const translateResponse = (byLanguage: Record<string, string>): TranslateResponse => ({
    translations: Object.fromEntries(Object.entries(byLanguage).map(([lang, html]) => [lang, { content: html }])),
    provider: 'openrouter',
    model: 'test-model',
});

describe('DataProcessingAgreementCard — translate on publish', () => {
    it('translates each selected language with its own request and publishes the merged map incl. __meta (#1721)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn(async ({ targetLangs }: { targetLangs: string[] }) =>
            translateResponse(Object.fromEntries(targetLangs.map((lang) => [lang, `<p>${lang.toUpperCase()}-MT</p>`]))),
        );
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en', 'fr']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));

        await waitFor(() => expect(onPublish).toHaveBeenCalled());
        // No single request carries all languages: one request per target language.
        expect(onTranslate).toHaveBeenCalledTimes(2);
        expect(onTranslate).toHaveBeenCalledWith({
            sourceLang: 'de',
            targetLangs: ['en'],
            texts: { content: '<p>DE</p>' },
        });
        expect(onTranslate).toHaveBeenCalledWith({
            sourceLang: 'de',
            targetLangs: ['fr'],
            texts: { content: '<p>DE</p>' },
        });

        const published = onPublish.mock.calls[0][0];
        expect(published.de).toBe('<p>DE</p>');
        expect(published.en).toBe('<p>EN-MT</p>');
        expect(published.fr).toBe('<p>FR-MT</p>');
        expect(JSON.parse(published.en__meta)).toMatchObject({ mt: true, src: 'de' });
        expect(JSON.parse(published.fr__meta)).toMatchObject({ mt: true, src: 'de' });
        expect(new Date(JSON.parse(published.en__meta).at).toISOString()).toBe(JSON.parse(published.en__meta).at);
    });

    it('never sends more than three translate requests at once for six languages (#1721)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        let inFlight = 0;
        let maxInFlight = 0;
        const onTranslate = vi.fn(async ({ targetLangs }: { targetLangs: string[] }) => {
            inFlight += 1;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await new Promise((resolve) => {
                setTimeout(resolve, 5);
            });
            inFlight -= 1;
            return translateResponse({ [targetLangs[0]]: `<p>${targetLangs[0]}</p>` });
        });
        const sixTargets = ['en', 'ru', 'ti', 'tr', 'fr', 'uk'];
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', ...sixTargets]}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));

        await waitFor(() => expect(onPublish).toHaveBeenCalled());
        expect(onTranslate).toHaveBeenCalledTimes(6);
        onTranslate.mock.calls.forEach(([request]) => expect(request.targetLangs).toHaveLength(1));
        expect(maxInFlight).toBeLessThanOrEqual(3);
        const published = onPublish.mock.calls[0][0];
        sixTargets.forEach((lang) => expect(published[lang]).toBe(`<p>${lang}</p>`));
    });

    it('publishes NOTHING when one language of the batch fails and names the failed language (#1721)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn(async ({ targetLangs }: { targetLangs: string[] }) => {
            if (targetLangs[0] === 'fr') {
                throw new TranslationApiError('TRANSLATION_PROVIDER_UNAVAILABLE');
            }
            return translateResponse({ [targetLangs[0]]: `<p>${targetLangs[0]}</p>` });
        });
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en', 'fr', 'uk']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));

        expect(await screen.findByText('legal.translation.error.providerUnavailable')).toBeInTheDocument();
        expect(screen.getByText('legal.translation.error.failedLanguages:fr')).toBeInTheDocument();
        expect(onPublish).not.toHaveBeenCalled();
        // The modal stays open: retry and the explicit "publish without translation" remain available.
        expect(screen.getByRole('button', { name: confirmButtonName })).toBeEnabled();
        expect(screen.getByRole('button', { name: skipButtonName })).toBeEnabled();
    });

    it('publishes NOTHING when a language comes back empty and reports it as incomplete (#1721)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn(async ({ targetLangs }: { targetLangs: string[] }) =>
            translateResponse({ [targetLangs[0]]: targetLangs[0] === 'en' ? '<p>EN-MT</p>' : '<p> &nbsp; </p>' }),
        );
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en', 'fr']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));

        expect(await screen.findByText('legal.translation.error.incomplete')).toBeInTheDocument();
        expect(screen.getByText('legal.translation.error.failedLanguages:fr')).toBeInTheDocument();
        expect(onPublish).not.toHaveBeenCalled();
    });

    it('retries only the failed language and then publishes the complete set (#1721)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        let frAttempts = 0;
        const onTranslate = vi.fn(async ({ targetLangs }: { targetLangs: string[] }) => {
            if (targetLangs[0] === 'fr') {
                frAttempts += 1;
                if (frAttempts === 1) {
                    throw new TranslationApiError('TRANSLATION_TIMEOUT');
                }
            }
            return translateResponse({ [targetLangs[0]]: `<p>${targetLangs[0]}</p>` });
        });
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en', 'fr']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));
        expect(await screen.findByText('legal.translation.error.timeout')).toBeInTheDocument();
        expect(onPublish).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: confirmButtonName }));

        await waitFor(() => expect(onPublish).toHaveBeenCalled());
        // en succeeded in the first attempt and is not requested again.
        expect(onTranslate.mock.calls.map(([request]) => request.targetLangs[0]).sort()).toEqual(['en', 'fr', 'fr']);
        const published = onPublish.mock.calls[0][0];
        expect(published.en).toBe('<p>en</p>');
        expect(published.fr).toBe('<p>fr</p>');
    });

    it('leaves deselected languages untouched (no content, no meta)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn().mockResolvedValue(translateResponse({ en: '<p>EN-MT</p>' }));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en', 'fr']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('checkbox', { name: 'fr' }));
        await user.click(screen.getByRole('button', { name: confirmButtonName }));

        await waitFor(() => expect(onPublish).toHaveBeenCalled());
        expect(onTranslate).toHaveBeenCalledWith(expect.objectContaining({ targetLangs: ['en'] }));

        const published = onPublish.mock.calls[0][0];
        expect(published).not.toHaveProperty('fr');
        expect(published).not.toHaveProperty('fr__meta');
        expect(published.en).toBe('<p>EN-MT</p>');
    });

    it('publishes WITHOUT translation via the skip button', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: skipButtonName }));

        expect(onTranslate).not.toHaveBeenCalled();
        expect(onPublish).toHaveBeenCalledWith({ de: '<p>DE</p>' });
    });

    it('shows the mapped human error message in the modal and does not publish', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn().mockRejectedValue(new TranslationApiError('TRANSLATION_KEY_INVALID'));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: confirmButtonName }));

        expect(await screen.findByText('legal.translation.error.keyInvalid')).toBeInTheDocument();
        expect(onPublish).not.toHaveBeenCalled();
        // Modal stays open so the admin can skip or retry.
        expect(screen.getByRole('button', { name: skipButtonName })).toBeInTheDocument();
    });

    it('publishes directly without a modal when no translate callback is wired', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
            />,
        );

        await user.click(screen.getByRole('button', { name: publishButtonName }));

        expect(onPublish).toHaveBeenCalledWith({ de: '<p>DE</p>' });
        expect(screen.queryByRole('button', { name: confirmButtonName })).not.toBeInTheDocument();
    });
});

describe('DataProcessingAgreementCard — per-field translate', () => {
    it('translates only the active language from the source and replaces the editor content', async () => {
        const user = userEvent.setup();
        const onTranslate = vi.fn().mockResolvedValue(translateResponse({ en: '<p>EN-MT</p>' }));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={() => undefined}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: fieldButtonName }));

        await waitFor(() => expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN-MT</p>'));
        expect(onTranslate).toHaveBeenCalledWith({
            sourceLang: 'de',
            targetLangs: ['en'],
            texts: { content: '<p>DE</p>' },
        });
    });

    it('includes the translated field and its __meta when publishing afterwards (skip)', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn().mockResolvedValue(translateResponse({ en: '<p>EN-MT</p>' }));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: fieldButtonName }));
        await waitFor(() => expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN-MT</p>'));

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        await user.click(await screen.findByRole('button', { name: skipButtonName }));

        const published = onPublish.mock.calls[0][0];
        expect(published.en).toBe('<p>EN-MT</p>');
        expect(JSON.parse(published.en__meta)).toMatchObject({ mt: true, src: 'de' });
    });

    it('drops the fresh __meta again when the admin manually edits the translated field', async () => {
        const user = userEvent.setup();
        const onPublish = vi.fn();
        const onTranslate = vi.fn().mockResolvedValue(translateResponse({ en: '<p>EN-MT</p>' }));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={onPublish}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: fieldButtonName }));
        await waitFor(() => expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN-MT</p>'));
        await user.click(screen.getByRole('button', { name: 'edit' }));

        await user.click(screen.getByRole('button', { name: publishButtonName }));
        // The manual edit made EN a hand-authored change again → source warning first (#720).
        await user.click(await screen.findByRole('button', { name: 'legal.publishWarning.confirm' }));
        await user.click(await screen.findByRole('button', { name: skipButtonName }));

        const published = onPublish.mock.calls[0][0];
        expect(published.en).toBe('<p>edited</p>');
        expect(published).not.toHaveProperty('en__meta');
    });

    it('shows the mapped human error message next to the button on failure', async () => {
        const user = userEvent.setup();
        const onTranslate = vi.fn().mockRejectedValue(new TranslationApiError('TRANSLATION_NO_CREDIT'));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={() => undefined}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: fieldButtonName }));

        expect(await screen.findByText('legal.translation.error.noCredit')).toBeInTheDocument();
    });

    it('reports an empty per-field translation instead of doing nothing (#1721)', async () => {
        const user = userEvent.setup();
        const onTranslate = vi.fn().mockResolvedValue(translateResponse({ en: '<p> &nbsp; </p>' }));
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN-old</p>' }}
                languages={['de', 'en']}
                defaultLanguage="en"
                versions={[]}
                onPublish={() => undefined}
                onTranslate={onTranslate}
            />,
        );

        await user.click(screen.getByRole('button', { name: fieldButtonName }));

        expect(await screen.findByText('legal.translation.error.incomplete')).toBeInTheDocument();
        expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>EN-old</p>');
    });

    it('offers no per-field translate button on the source language', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={() => undefined}
                onTranslate={vi.fn()}
            />,
        );

        expect(screen.queryByRole('button', { name: fieldButtonName })).not.toBeInTheDocument();
    });
});

describe('DataProcessingAgreementCard — local draft', () => {
    const draftButtonName = 'legal.m3Editor.saveDraft';

    it('offers no draft action when the container wires none', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                versions={[]}
                onPublish={vi.fn()}
            />,
        );

        expect(screen.queryByRole('button', { name: draftButtonName })).not.toBeInTheDocument();
    });

    it('hands the complete edited map to the draft store without publishing', async () => {
        const user = userEvent.setup();
        const onSaveDraft = vi.fn();
        const onPublish = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>', en: '<p>EN</p>' }}
                languages={['de', 'en']}
                defaultLanguage="de"
                versions={[]}
                onPublish={onPublish}
                onSaveDraft={onSaveDraft}
                onDiscardDraft={vi.fn()}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: draftButtonName }));

        expect(onSaveDraft).toHaveBeenCalledWith({ de: '<p>edited</p>', en: '<p>EN</p>' });
        expect(onPublish).not.toHaveBeenCalled();
    });

    it('gives a read-only viewer neither a draft action nor the notice', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                versions={[]}
                onPublish={vi.fn()}
                onSaveDraft={vi.fn()}
                onDiscardDraft={vi.fn()}
                draftSavedAt="2026-08-12T08:30:00.000Z"
                readOnly
            />,
        );

        expect(screen.queryByRole('button', { name: draftButtonName })).not.toBeInTheDocument();
        expect(screen.queryByText('legal.draft.notice.title')).not.toBeInTheDocument();
    });

    it('announces a restored draft as a pop-up and keeps it as tile text', async () => {
        const user = userEvent.setup();
        const onDiscardDraft = vi.fn();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>Entwurf</p>' }}
                versions={[]}
                onPublish={vi.fn()}
                onSaveDraft={vi.fn()}
                draftSavedAt="2026-08-12T08:30:00.000Z"
                onDiscardDraft={onDiscardDraft}
            />,
        );

        const popup = await screen.findByTestId('legal-draft-notice');
        expect(within(popup).getByText('legal.draft.notice.title')).toBeInTheDocument();
        expect(within(popup).queryByText(/legal\.draft\.notice\.stale/)).not.toBeInTheDocument();
        // The state is also quiet text in the tile, so closing the pop-up does not lose it.
        expect(screen.getByTestId('legal-draft-status')).toHaveTextContent(/legal\.draft\.status:.*2026/);

        await user.click(within(popup).getByRole('button', { name: 'legal.draft.discard' }));
        expect(onDiscardDraft).toHaveBeenCalledTimes(1);
    });

    it('keeps the draft state in the tile after the pop-up was closed and can raise it again', async () => {
        const user = userEvent.setup();
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>Entwurf</p>' }}
                versions={[]}
                onPublish={vi.fn()}
                onSaveDraft={vi.fn()}
                draftSavedAt="2026-08-12T08:30:00.000Z"
                onDiscardDraft={vi.fn()}
            />,
        );

        const popup = await screen.findByTestId('legal-draft-notice');
        await user.click(within(popup).getByRole('button', { name: 'snackbar.close' }));
        await waitFor(() => expect(screen.queryByTestId('legal-draft-notice')).not.toBeInTheDocument());
        expect(screen.getByTestId('legal-draft-status')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'legal.draft.notice.show' }));
        expect(await screen.findByTestId('legal-draft-notice')).toHaveTextContent('legal.draft.notice.title');
        expect(screen.queryByRole('button', { name: 'legal.draft.notice.show' })).not.toBeInTheDocument();
    });

    it('warns when a newer version was published after the draft was saved', async () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>Entwurf</p>' }}
                versions={[]}
                onPublish={vi.fn()}
                onSaveDraft={vi.fn()}
                draftSavedAt="2026-08-12T08:30:00.000Z"
                draftStale
                onDiscardDraft={vi.fn()}
            />,
        );

        expect(await screen.findByTestId('legal-draft-notice')).toHaveTextContent('legal.draft.notice.stale');
        expect(screen.getByTestId('legal-draft-status')).toHaveTextContent('legal.draft.notice.stale');
    });

    it('shows no notice while there is no stored draft', () => {
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                versions={[]}
                onPublish={vi.fn()}
                onSaveDraft={vi.fn()}
                onDiscardDraft={vi.fn()}
            />,
        );

        expect(screen.queryByText('legal.draft.notice.title')).not.toBeInTheDocument();
        expect(screen.queryByTestId('legal-draft-status')).not.toBeInTheDocument();
    });
});

describe('DataProcessingAgreementCard as a tile', () => {
    const published = [{ id: 'v1', label: 'v1', content: JSON.stringify({ de: '<p>DE</p>' }) }];
    const renderTile = (props: Partial<React.ComponentProps<typeof DataProcessingAgreementCard>> = {}) =>
        render(
            <DataProcessingAgreementCard
                initialContentByLanguage={{ de: '<p>DE</p>' }}
                languages={['de']}
                versions={[]}
                onPublish={vi.fn()}
                collapsible
                {...props}
            />,
        );
    const header = () => screen.getByRole('button', { name: /^tenants\.legal\.dataProcessingAgreement\.title/ });

    it('is a plain card unless the page asks for a tile', () => {
        renderTile({ collapsible: false });

        expect(document.querySelector('[data-collapsible-tile]')).toBeNull();
        expect(screen.getByTestId('editor')).toHaveAttribute('data-hide-header', 'false');
        // Without a tile the explanation button stays in the editor header, where it always was.
        expect(
            within(screen.getByTestId('editor')).getByRole('button', { name: /tileHelp\.open/ }),
        ).toBeInTheDocument();
    });

    it('folds up to a header and mounts no editor until it is unfolded', async () => {
        renderTile();

        expect(header()).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByTestId('editor')).toBeNull();

        await userEvent.click(header());

        expect(screen.getByTestId('editor')).toHaveAttribute('data-hide-header', 'true');
    });

    it('starts unfolded when asked to, with the explanation button in the tile and not in the editor', () => {
        renderTile({ defaultOpen: true });

        expect(header()).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getAllByRole('button', { name: /tileHelp\.open/ })).toHaveLength(1);
        expect(within(screen.getByTestId('editor')).queryByRole('button', { name: /tileHelp\.open/ })).toBeNull();
    });

    it('says still empty before the first version, published after it', () => {
        const { unmount } = renderTile();
        expect(header()).toHaveTextContent('legal.status.empty');
        unmount();

        renderTile({ versions: published });
        expect(header()).toHaveTextContent('legal.status.published');
    });

    it('lets a stored draft win over the published version', () => {
        renderTile({ versions: published, draftSavedAt: '2026-08-12T08:30:00.000Z' });

        expect(header()).toHaveTextContent('legal.status.draft');
        expect(header()).not.toHaveTextContent('legal.status.published');
    });

    it('says draft as soon as the text is edited, before anything is saved', async () => {
        renderTile({ versions: published, defaultOpen: true });
        expect(header()).toHaveTextContent('legal.status.published');

        await userEvent.click(screen.getByRole('button', { name: 'edit' }));

        expect(header()).toHaveTextContent('legal.status.draft');
        expect(header()).not.toHaveTextContent('legal.status.published');
    });

    it('reports every fold and unfold to the parent', async () => {
        const onOpenChange = vi.fn();
        renderTile({ onOpenChange });

        await userEvent.click(header());
        await userEvent.click(header());

        expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });
});
