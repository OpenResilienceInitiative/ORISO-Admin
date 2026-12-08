import React from 'react';
import { describe, expect, it, vi, beforeAll, beforeEach } from 'vite-plus/test';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { snackbar } from '../../../../Snackbar';
import { LegalText } from './index';
import { PermissionAction } from '../../../../../enums/PermissionAction';
import { Resource } from '../../../../../enums/Resource';
import type {
    SaveTenantLegalDraft,
    TenantLegalDraft,
    TenantLegalDraftKind,
} from '../../../../../api/tenant/legalDrafts';
import type { TenantTemplateInbox } from '../../hooks/useLegalProposalInbox';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        // The discard confirmation must name its document (#1724), so its keys carry that name.
        t: (key: string, options?: { document?: string }) =>
            key.startsWith('legal.draftSnackbar.confirm') && options?.document ? `${key}:${options.document}` : key,
        i18n: { language: 'de' },
    }),
    Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}));

const DEFAULT_IMPRINT: unknown = { de: '<p>Impressum DE</p>', en: '<p>Imprint EN</p>', fr: '<p>Imprint FR</p>' };

const mocks = vi.hoisted(() => ({
    updateTenant: vi.fn(),
    canEdit: true,
    can: vi.fn((): boolean => mocks.canEdit),
    imprint: undefined as unknown,
    storedConsent: undefined as Record<string, string> | undefined,
    activeLanguages: ['de', 'en'] as string[],
    userId: 'user-1' as string | undefined,
    userLoading: false,
    serverDrafts: {} as Record<string, TenantLegalDraft>,
    serverDraftLoading: false,
    serverDraftError: false,
    serverConflict: undefined as TenantLegalDraft | null | undefined,
    serverConflictOnSave: undefined as TenantLegalDraft | null | undefined,
    serverHasConflict: false,
    conflictRefreshFailed: false,
    conflictRefreshing: false,
    serverSave: vi.fn(),
    serverResponse: undefined as Partial<TenantLegalDraft> | undefined,
    serverDiscard: vi.fn(),
    serverDiscardDeferred: undefined as Promise<void> | undefined,
    serverRetry: vi.fn(),
    clearConflict: vi.fn(),
    versions: [] as unknown[],
    historyState: 'available' as 'available' | 'unsupported' | 'unavailable',
    notifySuccess: vi.fn(),
    readOnlyReason: { key: 'tenants.legal.readOnly.managedByTraeger', platformLock: false },
    // The real hook hands out the same object until the tenant is re-read; the card relies on that.
    dataCache: undefined as { key: unknown[]; value: unknown } | undefined,
}));

vi.mock('../../hooks/useLegalTextReadOnlyReason', () => ({
    useLegalTextReadOnlyReason: () => mocks.readOnlyReason,
}));

const tenantFormData = () => {
    const key = [mocks.imprint, mocks.storedConsent, mocks.activeLanguages];
    if (!mocks.dataCache || mocks.dataCache.key.some((part, index) => part !== key[index])) {
        mocks.dataCache = {
            key,
            value: {
                content: {
                    imprint: mocks.imprint,
                    // Absence is meaningful (ADR-021 decision 4): a backend that cannot store the
                    // consent wording omits the key, and the editor then offers no consent input.
                    ...(mocks.storedConsent === undefined ? {} : { privacyConsent: mocks.storedConsent }),
                },
                settings: { activeLanguages: mocks.activeLanguages },
            },
        };
    }
    return mocks.dataCache.value;
};

// The version history is an independent react-query call; this suite has no client.
vi.mock('../../../../../hooks/useLegalTextVersions.hook', () => ({
    useLegalTextVersions: () => ({ data: mocks.versions, historyState: mocks.historyState, refetch: async () => ({}) }),
}));
vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: tenantFormData(),
        isLoading: false,
        mutate: mocks.updateTenant,
        mutateAsync: mocks.updateTenant,
        isPending: false,
    }),
}));
vi.mock('../../../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({ can: mocks.can }),
}));

vi.mock('../../../../../hooks/useUserData.hook', () => ({
    useUserData: () => ({
        data: mocks.userId ? { id: mocks.userId } : undefined,
        isLoading: mocks.userLoading,
    }),
}));

vi.mock('../../hooks/useLegalTemplateHistory', () => ({
    useLegalTemplateHistory: () => ({ versions: [], state: 'unsupported' }),
}));

vi.mock('../../hooks/useTenantLegalDraft', () => ({
    useTenantLegalDraft: (_tenantId: string | number, kind: TenantLegalDraftKind) => ({
        draft: mocks.serverDrafts[kind] ?? null,
        isLoading: mocks.serverDraftLoading,
        isError: mocks.serverDraftError,
        retry: mocks.serverRetry,
        save: async (next: SaveTenantLegalDraft) => {
            const conflict = mocks.serverConflictOnSave;
            if (conflict !== undefined) {
                mocks.serverConflictOnSave = undefined;
                mocks.serverConflict = conflict;
                mocks.serverSave(next);
                throw new Error('CONFLICT');
            }
            const saved = {
                kind,
                ...next,
                revision: 'saved:1',
                updatedAt: '2026-09-17T10:00:00Z',
                ...mocks.serverResponse,
            };
            mocks.serverDrafts[kind] = saved;
            mocks.serverSave(next);
            return saved;
        },
        discard: async (revision: string) => {
            mocks.serverDiscard(revision);
            await mocks.serverDiscardDeferred;
            delete mocks.serverDrafts[kind];
        },
        hasConflict: mocks.serverHasConflict || mocks.serverConflict !== undefined,
        conflict: mocks.serverConflict,
        conflictRefreshFailed: mocks.conflictRefreshFailed,
        conflictRefreshing: mocks.conflictRefreshing,
        retryConflict: mocks.serverRetry,
        clearConflict: () => {
            mocks.clearConflict();
            mocks.serverConflict = undefined;
        },
    }),
}));

vi.mock('../../../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({
        roles: [],
        hasRole: () => false,
        isSuperAdmin: true,
        isTechnicalAccount: false,
        isTenantScopedAdmin: false,
        tenantId: 0,
    }),
}));

// The M3 editor mock mirrors the real contract: echoes the value, renders the
// slots, emits an edit via onChange and exposes the publish action.
vi.mock('../../../../FormPluginEditor/M3RichTextEditor', () => ({
    M3RichTextEditor: ({
        value,
        onChange,
        readOnly,
        onPublish,
        onSaveDraft,
        helpSlot,
        snackbarSlot,
        aboveEditorSlot,
        actionsLeading,
        belowSlot,
        comparison,
        ...rest
    }: {
        value?: string;
        onChange?: (html: string) => void;
        readOnly?: boolean;
        onPublish?: () => void;
        onSaveDraft?: () => void;
        helpSlot?: React.ReactNode;
        snackbarSlot?: React.ReactNode;
        aboveEditorSlot?: React.ReactNode;
        actionsLeading?: React.ReactNode;
        belowSlot?: React.ReactNode;
        comparison?: { open: boolean; html: string; detail?: React.ReactNode; actions?: React.ReactNode };
        [prop: string]: unknown;
    }) => (
        <div
            data-testid="m3-editor"
            data-value={value}
            data-readonly={readOnly ? 'true' : 'false'}
            data-history-state={String(rest.versionHistoryState)}
            data-history-status-label={String(rest.versionHistoryStatusLabel)}
            // Everything the tenant editor passes beyond the props modelled above.
            // Read by the "consent chooser stays off this level" test below.
            data-extra-props={Object.keys(rest).sort().join(',')}
            data-hide-header={String(rest.hideHeader)}
        >
            {rest.headerAction as React.ReactNode}
            {helpSlot}
            {snackbarSlot}
            {comparison?.open && (
                <aside>
                    <div data-testid="legal-template-reader">{comparison.html.replace(/<[^>]+>/g, '')}</div>
                    {comparison.detail}
                    {comparison.actions}
                </aside>
            )}
            {aboveEditorSlot}
            {actionsLeading}
            {!readOnly && onChange && (
                <button type="button" onClick={() => onChange('<p>edited</p>')}>
                    edit
                </button>
            )}
            {!readOnly && onPublish && (
                <button type="button" onClick={() => onPublish()}>
                    legal.m3Editor.publish
                </button>
            )}
            {!readOnly && onSaveDraft && (
                <button type="button" onClick={() => onSaveDraft()}>
                    legal.m3Editor.saveDraft
                </button>
            )}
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

    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => originalGetComputedStyle(el));
});

beforeEach(() => {
    mocks.imprint = DEFAULT_IMPRINT;
    mocks.storedConsent = undefined;
    mocks.activeLanguages = ['de', 'en'];
    mocks.canEdit = true;
    mocks.userId = 'user-1';
    mocks.userLoading = false;
    mocks.serverDrafts = {};
    mocks.serverDraftLoading = false;
    mocks.serverDraftError = false;
    mocks.serverConflict = undefined;
    mocks.serverConflictOnSave = undefined;
    mocks.serverHasConflict = false;
    mocks.conflictRefreshFailed = false;
    mocks.conflictRefreshing = false;
    mocks.serverSave.mockClear();
    mocks.serverResponse = undefined;
    mocks.serverDiscard.mockClear();
    mocks.serverDiscardDeferred = undefined;
    mocks.serverRetry.mockClear();
    mocks.clearConflict.mockClear();
    mocks.updateTenant.mockReset();
    mocks.versions = [];
    mocks.historyState = 'available';
    mocks.notifySuccess.mockReset();
    vi.spyOn(snackbar, 'success').mockImplementation(mocks.notifySuccess);
    mocks.readOnlyReason = { key: 'tenants.legal.readOnly.managedByTraeger', platformLock: false };
    mocks.dataCache = undefined;
    window.localStorage.clear();
    window.sessionStorage.clear();
});

describe('LegalText (M3 editor)', () => {
    it('passes an unsupported tenant history state instead of an empty version list', () => {
        mocks.historyState = 'unsupported';
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        const editor = screen.getByTestId('m3-editor');
        expect(editor).toHaveAttribute('data-history-state', 'unsupported');
        expect(editor).toHaveAttribute('data-history-status-label', 'legal.versions.unsupported');
    });

    it('passes a failed history request with its unavailable label', () => {
        mocks.historyState = 'unavailable';
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        const editor = screen.getByTestId('m3-editor');
        expect(editor).toHaveAttribute('data-history-state', 'unavailable');
        expect(editor).toHaveAttribute('data-history-status-label', 'legal.versions.unavailable.title');
    });
    it('publishes the complete language map — untouched and unknown languages survive an edit', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockClear();
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        // The editor shows the active (default: de) language content.
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');

        // Edit only German, then publish.
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        expect(mocks.updateTenant).toHaveBeenCalledTimes(1);
        // en (untouched active language) and fr (stored but not even offered) are kept.
        expect(mocks.updateTenant.mock.calls[0][0]).toEqual({
            content: {
                imprint: { de: '<p>edited</p>', en: '<p>Imprint EN</p>', fr: '<p>Imprint FR</p>' },
            },
        });
    });

    it('publishes the normalized content returned by the revision-checked draft save', async () => {
        const user = userEvent.setup();
        mocks.serverResponse = {
            content: { de: '<p>sanitized</p>', en: '<p>normalized</p>' },
            revision: 'saved:normalized',
        };
        mocks.updateTenant.mockResolvedValue(undefined);
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        await waitFor(() =>
            expect(mocks.updateTenant).toHaveBeenCalledWith({
                content: { imprint: { de: '<p>sanitized</p>', en: '<p>normalized</p>' } },
            }),
        );
        expect(mocks.serverDiscard).toHaveBeenCalledWith('saved:normalized');
    });

    it('treats a saved server draft as the whole text: a language it dropped is not published again', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        // Published text still has `en`; the saved server draft dropped it deliberately.
        mocks.imprint = { de: '<p>published de</p>', en: '<p>published en</p>' };
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>server</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-21T10:00:00Z',
        };
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(await screen.findByRole('button', { name: 'legal.m3Editor.publish' }));

        await waitFor(() =>
            expect(mocks.updateTenant).toHaveBeenCalledWith({ content: { imprint: { de: '<p>edited</p>' } } }),
        );
    });

    it('retains the saved server draft when publication fails', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockRejectedValue(new Error('publication failed'));
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        await waitFor(() => expect(mocks.updateTenant).toHaveBeenCalledTimes(1));
        expect(mocks.serverDiscard).not.toHaveBeenCalled();
        expect(mocks.serverDrafts.IMPRINT?.content.de).toBe('<p>edited</p>');
    });

    it('routes publish through the confirmation modal and stamps the confirm field', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockClear();
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="privacy.title"
                subTitle="privacy.subTitle"
                placeHolderKey="settings.privacy.placeholder"
                showConfirmationModal={{
                    titleKey: 'privacy.confirmation.title',
                    contentKey: 'privacy.confirmation.content',
                    cancelLabelKey: 'privacy.confirmation.cancel',
                    okLabelKey: 'privacy.confirmation.confirm',
                    field: ['content', 'confirmPrivacy'],
                }}
            />,
        );

        // Publishing is only offered once there is something new to publish.
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(await screen.findByRole('button', { name: 'legal.m3Editor.publish' }));

        // No save yet — the modal must decide first.
        await screen.findByText('privacy.confirmation.content');
        expect(mocks.updateTenant).not.toHaveBeenCalled();
        expect(mocks.serverSave).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'privacy.confirmation.cancel' }));

        await vi.waitFor(() => expect(mocks.updateTenant).toHaveBeenCalledTimes(1));
        expect(mocks.updateTenant.mock.calls[0][0]).toMatchObject({
            content: {
                confirmPrivacy: false,
                // fr (stored but not even offered) must survive the modal save path too.
                imprint: { de: '<p>edited</p>', en: '<p>Imprint EN</p>', fr: '<p>Imprint FR</p>' },
            },
        });
    });

    it('renders read-only without a publish action when the permission is missing', () => {
        mocks.canEdit = false;
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        expect(screen.getByTestId('m3-editor').dataset.readonly).toBe('true');
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.publish' })).toBeNull();
        // The read-only state must come from the exact legal-text permission contract.
        expect(mocks.can).toHaveBeenCalledWith(PermissionAction.Update, Resource.LegalText);
        mocks.canEdit = true;
    });

    it('preserves legacy plain-string content on load and publish (not dropped to {})', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockClear();
        // Stored content from before the language-map migration is a bare HTML string.
        mocks.imprint = '<p>Legacy Impressum</p>';
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        // The legacy string is shown under the first configured language, not empty.
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Legacy Impressum</p>');

        // Untouched, the legacy string counts as the live text — nothing new to publish,
        // so no action could overwrite it with {}.
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.publish' })).toBeNull();

        // An edit publishes as a language map under the same language.
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(await screen.findByRole('button', { name: 'legal.m3Editor.publish' }));

        expect(mocks.updateTenant).toHaveBeenCalledTimes(1);
        expect(mocks.updateTenant.mock.calls[0][0]).toEqual({
            content: { imprint: { de: '<p>edited</p>' } },
        });
    });

    it('falls back to German when activeLanguages is configured as an empty list', () => {
        mocks.activeLanguages = [];
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');
    });

    it('drops unsaved edits when the tenant identity changes', async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');

        rerender(
            <LegalText
                tenantId="2"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        await vi.waitFor(() =>
            expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>'),
        );
    });
});

describe('LegalText — consent template chooser (deliberately absent)', () => {
    /**
     * The owner settled the consent split button on the AGENCY level ONLY
     * (2026-08-19). `M3RichTextEditor.consentSlot` exists for every host, but the
     * tenant/platform editor must keep the footer it had. This asserts the
     * restriction so it reads as a decision, not as an oversight — do not "finish"
     * the job by wiring it here.
     */
    it('passes no consentSlot to the editor', () => {
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                subTitle="imprint.subTitle"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

        const extraProps = screen.getByTestId('m3-editor').getAttribute('data-extra-props') ?? '';
        expect(extraProps.split(',')).not.toContain('consentSlot');
    });
});

describe('LegalText hint (imprint / privacy)', () => {
    const renderHint = (type: 'imprint' | 'privacy') =>
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey={`${type}.title`}
                legalType={type}
                placeHolderKey={`settings.${type}.placeholder`}
            />,
        );

    it.each(['imprint', 'privacy'] as const)(
        'shows the %s tip as plain tile text with a hide link, never as a pop-up',
        (type) => {
            renderHint(type);

            expect(screen.getByText(`legal.help.${type}.platform.published.text`)).toBeInTheDocument();
            expect(
                screen.getAllByText(new RegExp(`legal\\.help\\.${type}\\.platform\\.published\\.hint`)),
            ).toHaveLength(1);
            expect(screen.getByRole('button', { name: 'legal.help.snackbar.dismiss' })).toBeInTheDocument();
            // Permanent help is not an event: nothing is raised on the pop-up channel.
            expect(screen.queryByTestId('snackbar')).not.toBeInTheDocument();
        },
    );

    it('"nicht mehr anzeigen" hides the tip and persists across remounts', async () => {
        const user = userEvent.setup();
        const { unmount } = renderHint('imprint');

        await user.click(await screen.findByRole('button', { name: 'legal.help.snackbar.dismiss' }));
        expect(screen.queryByText('legal.help.imprint.platform.published.hint')).not.toBeInTheDocument();
        expect(window.localStorage.getItem('oriso-admin.legal.imprint.hint.dismissed.1:user-1')).toBe('true');

        unmount();
        renderHint('imprint');
        expect(screen.queryByText('legal.help.imprint.platform.published.hint')).not.toBeInTheDocument();
        // The description stays: only the tip is hidden.
        expect(screen.getByText('legal.help.imprint.platform.published.text')).toBeInTheDocument();
    });

    it('still honours a session-only close from an earlier version without touching localStorage', async () => {
        window.sessionStorage.setItem('oriso-admin.legal.privacy.hint.closed.1:user-1', 'true');
        renderHint('privacy');

        await screen.findByText('legal.help.privacy.platform.published.text');
        expect(screen.queryByText('legal.help.privacy.platform.published.hint')).not.toBeInTheDocument();
        expect(window.localStorage.getItem('oriso-admin.legal.privacy.hint.dismissed.1:user-1')).toBeNull();
    });
});

describe('LegalText — tenant server draft', () => {
    // Pop-ups share one channel and show one at a time. The permanent help hint would sit in front of
    // the draft notices under test, so these tests start with it dismissed (its own tests are above).
    beforeEach(() => {
        window.localStorage.setItem('oriso-admin.legal.imprint.hint.dismissed.1:user-1', 'true');
        window.localStorage.setItem('oriso-admin.legal.privacy.hint.dismissed.1:user-1', 'true');
    });

    const renderImprint = () =>
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

    it('offers a draft action that does not write to the tenant', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockClear();
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        expect(mocks.updateTenant).not.toHaveBeenCalled();
    });

    it('restores the draft and announces it on the next mount', async () => {
        const user = userEvent.setup();
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        renderImprint();
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        expect(screen.getByText('legal.draftSnackbar.saved')).toBeInTheDocument();
    });

    it('discarding restores the published text and removes the notice', async () => {
        const user = userEvent.setup();
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        renderImprint();
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.confirmDiscard' }));

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');
        expect(screen.queryByText('legal.draftSnackbar.saved')).not.toBeInTheDocument();
    });

    it('asks before discarding and names the document; cancel keeps the draft', async () => {
        const user = userEvent.setup();
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        renderImprint();
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));

        expect(screen.getByText('legal.draftSnackbar.confirmDescription:imprint.title')).toBeInTheDocument();
        expect(screen.getByText('legal.draftSnackbar.confirmTitle:imprint.title')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.confirmCancel' }));

        await waitFor(() =>
            expect(screen.queryByText('legal.draftSnackbar.confirmDescription:imprint.title')).toBeNull(),
        );
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        expect(await screen.findByRole('button', { name: 'legal.draftSnackbar.discard' })).toBeInTheDocument();
    });

    it('keeps the imprint and privacy drafts apart', async () => {
        const user = userEvent.setup();
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="privacy.title"
                legalType="privacy"
                placeHolderKey="settings.privacy.placeholder"
            />,
        );
        expect(screen.queryByText('legal.draftSnackbar.saved')).not.toBeInTheDocument();
    });

    it('publishes the draft text and drops the draft once the tenant write succeeds', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockClear();
        mocks.updateTenant.mockResolvedValue(undefined);
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));
        first.unmount();

        expect(mocks.updateTenant.mock.calls[0][0]).toEqual({
            content: { imprint: { de: '<p>edited</p>', en: '<p>Imprint EN</p>', fr: '<p>Imprint FR</p>' } },
        });

        renderImprint();
        expect(screen.queryByText('legal.draftSnackbar.saved')).not.toBeInTheDocument();
        mocks.updateTenant.mockReset();
    });

    it('gives a viewer without edit permission no draft action', () => {
        mocks.canEdit = false;
        renderImprint();
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.saveDraft' })).not.toBeInTheDocument();
    });

    it('keeps unsaved edits visible when local migration cleanup fails', async () => {
        const user = userEvent.setup();
        // Draft holds the PUBLISHED text, so a later edit is distinguishable from it.
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');

        // Storage refuses the removal — the notice says the draft is still there, so the
        // text typed since the last save must not silently disappear either.
        vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new Error('denied');
        });
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.confirmDiscard' }));

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        vi.restoreAllMocks();
    });

    it('offers no draft action while the opaque user id is still loading', () => {
        mocks.userLoading = true;
        renderImprint();
        // The whole editor waits: mounting it now and remounting it when the draft
        // arrives would throw away whatever was typed in between.
        expect(screen.queryByTestId('m3-editor')).not.toBeInTheDocument();
    });

    it('shows the published text to a viewer without edit permission while the user id loads', () => {
        mocks.canEdit = false;
        mocks.userLoading = true;
        renderImprint();
        // No edit permission means no draft, so the published text must not wait on a
        // query it does not need.
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');
    });

    it('still offers the server draft action when the user id could not be loaded', () => {
        mocks.userId = undefined;
        renderImprint();
        // Server drafts are tenant-scoped and do not depend on a browser-storage scope.
        expect(screen.getByTestId('m3-editor')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' })).toBeInTheDocument();
    });

    it('never hands one account’s unsaved edits or draft to the next', async () => {
        const user = userEvent.setup();
        // A fresh element each time: React bails out of an update when the element is
        // referentially identical, so reusing one would silently skip the re-render.
        const imprint = () => (
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />
        );
        const { rerender } = render(imprint());
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        await user.click(screen.getByRole('button', { name: 'edit' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');

        // The account changes while the editor stays mounted — no unmount to save us.
        mocks.userId = 'user-2';
        rerender(imprint());

        await waitFor(() =>
            expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>'),
        );
        expect(await screen.findByText(/legal\.draftSnackbar\.saved/)).toBeInTheDocument();
    });

    it('never shows a stored draft to a viewer who may not edit', async () => {
        const user = userEvent.setup();
        const first = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        first.unmount();

        // The permission is gone by the next visit: the unpublished text must not
        // surface, and without the notice the viewer could not discard it anyway.
        mocks.canEdit = false;
        renderImprint();

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');
        expect(screen.queryByText('legal.draftSnackbar.saved')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.draftSnackbar.discard' })).not.toBeInTheDocument();
    });

    it('requires an explicit choice when a browser draft and server draft both exist', async () => {
        const user = userEvent.setup();
        const localKey = 'oriso-admin.legal.draft.imprint.1:user-1';
        window.localStorage.setItem(
            localKey,
            JSON.stringify({ content: { de: '<p>local</p>' }, savedAt: '2026-09-16T10:00:00Z' }),
        );
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>server</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };

        renderImprint();
        expect(screen.getByTestId('tenant-draft-source-choice')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.saveDraft' })).not.toBeInTheDocument();
        expect(window.localStorage.getItem(localKey)).not.toBeNull();

        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.collision.local' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>local</p>');
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        expect(mocks.serverSave).toHaveBeenCalledWith(expect.objectContaining({ revision: 'server:2' }));
        expect(window.localStorage.getItem(localKey)).toBeNull();
    });

    it('hides the collision notice once a source is chosen', async () => {
        const user = userEvent.setup();
        window.localStorage.setItem(
            'oriso-admin.legal.draft.imprint.1:user-1',
            JSON.stringify({ content: { de: '<p>local</p>' }, savedAt: '2026-09-16T10:00:00Z' }),
        );
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>server</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };

        renderImprint();
        expect(screen.getByTestId('tenant-draft-source-choice')).toBeInTheDocument();

        // The choice answers the question. Leaving the banner up invites a second
        // click, and both handlers clear the edits typed in between.
        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.collision.server' }));

        expect(screen.queryByTestId('tenant-draft-source-choice')).not.toBeInTheDocument();
        // Discarding stays available — in the draft snackbar, where #1025 moved it.
        expect(await screen.findByRole('button', { name: 'legal.draftSnackbar.discard' })).toBeInTheDocument();
    });

    it('offers no consent input when the deployed backend does not store the wording', () => {
        // ADR-021 decision 4: an absent `content.privacyConsent` means the backend
        // cannot keep it, so an input here would be authored and dropped on publish.
        mocks.storedConsent = undefined;

        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'privacy']}
                titleKey="privacy.title"
                legalType="privacy"
                placeHolderKey="settings.privacy.placeholder"
            />,
        );

        expect(screen.queryByTestId('consent-edit-trigger')).not.toBeInTheDocument();
        expect(screen.queryByTestId('consent-fixed-addendum')).not.toBeInTheDocument();

        // Same card, a backend that does store it: the input is there.
        mocks.storedConsent = { de: 'published {{legal_links}}' };
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'privacy']}
                titleKey="privacy.title"
                legalType="privacy"
                placeHolderKey="settings.privacy.placeholder"
            />,
        );

        expect(screen.getAllByTestId('consent-edit-trigger').length).toBeGreaterThan(0);
    });

    it('disables save and publish after a GET failure and offers retry', async () => {
        const user = userEvent.setup();
        mocks.serverDraftError = true;
        renderImprint();

        expect(screen.getByTestId('tenant-draft-unavailable')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.saveDraft' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.publish' })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.retry' }));
        expect(mocks.serverRetry).toHaveBeenCalledTimes(1);
    });

    it('preserves editor content during a conflict and requires an explicit resolution', async () => {
        const user = userEvent.setup();
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>mine</p>' },
            revision: 'server:1',
            updatedAt: '2026-09-17T09:00:00Z',
        };
        mocks.serverConflict = {
            kind: 'IMPRINT',
            content: { de: '<p>theirs</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };
        renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.saveDraft' })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.conflict.keepEditing' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        expect(mocks.serverSave).toHaveBeenCalledWith(expect.objectContaining({ revision: 'server:2' }));
    });

    it('reloads the exact remote snapshot after a local draft conflicts with a newer server draft', async () => {
        const user = userEvent.setup();
        // This tenant's backend stores the consent wording, so the consent map travels.
        mocks.storedConsent = { de: 'published {{legal_links}}' };
        window.localStorage.setItem(
            'oriso-admin.legal.draft.privacy.1:user-1',
            JSON.stringify({
                content: { de: '<p>local</p>', localOnly: '<p>must disappear</p>' },
                consent: { de: 'local {{legal_links}}', localOnly: 'must disappear {{legal_links}}' },
                savedAt: '2026-09-16T10:00:00Z',
            }),
        );
        mocks.serverDrafts.PRIVACY = {
            kind: 'PRIVACY',
            content: { de: '<p>old server</p>' },
            privacyConsent: { de: 'old server {{legal_links}}' },
            revision: 'server:1',
            updatedAt: '2026-09-17T09:00:00Z',
        };
        mocks.serverConflictOnSave = {
            kind: 'PRIVACY',
            content: { de: '<p>current server</p>' },
            privacyConsent: { de: 'current server {{legal_links}}' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };

        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'privacy']}
                titleKey="privacy.title"
                legalType="privacy"
                placeHolderKey="settings.privacy.placeholder"
            />,
        );
        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.collision.local' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        await user.click(await screen.findByRole('button', { name: 'legal.serverDraft.conflict.reload' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        expect(mocks.serverSave).toHaveBeenLastCalledWith({
            content: { de: '<p>current server</p>' },
            privacyConsent: { de: 'current server {{legal_links}}' },
            revision: 'server:2',
        });
    });

    it('reloads the published baseline when a conflicting server draft was concurrently deleted', async () => {
        const user = userEvent.setup();
        const localKey = 'oriso-admin.legal.draft.imprint.1:user-1';
        window.localStorage.setItem(
            localKey,
            JSON.stringify({
                content: { de: '<p>local</p>', localOnly: '<p>must disappear</p>' },
                savedAt: '2026-09-16T10:00:00Z',
            }),
        );
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>old server</p>' },
            revision: 'server:1',
            updatedAt: '2026-09-17T09:00:00Z',
        };
        mocks.serverConflictOnSave = null;

        renderImprint();
        await user.click(screen.getByRole('button', { name: 'legal.serverDraft.collision.local' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        await user.click(await screen.findByRole('button', { name: 'legal.serverDraft.conflict.reload' }));

        expect(window.localStorage.getItem(localKey)).not.toBeNull();
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>Impressum DE</p>');

        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));
        expect(mocks.serverSave).toHaveBeenLastCalledWith({
            content: DEFAULT_IMPRINT,
            revision: 'new',
        });
        expect(window.localStorage.getItem(localKey)).toBeNull();
    });

    it('keeps the editing base revision pinned across a background query refresh', async () => {
        const user = userEvent.setup();
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>base</p>' },
            revision: 'server:1',
            updatedAt: '2026-09-17T09:00:00Z',
        };
        const view = renderImprint();
        await user.click(screen.getByRole('button', { name: 'edit' }));

        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>background refresh</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };
        view.rerender(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        expect(mocks.serverSave).toHaveBeenCalledWith(
            expect.objectContaining({
                content: expect.objectContaining({ de: '<p>edited</p>' }),
                revision: 'server:1',
            }),
        );
    });

    it('does not offer a conflict decision before the current server revision arrives', () => {
        mocks.serverHasConflict = true;
        mocks.conflictRefreshing = true;
        renderImprint();

        expect(screen.getByTestId('tenant-draft-conflict')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.serverDraft.conflict.reload' })).not.toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'legal.serverDraft.conflict.keepEditing' }),
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.m3Editor.saveDraft' })).not.toBeInTheDocument();
    });

    it('does not clear the new editor when an old-context discard finishes late', async () => {
        const user = userEvent.setup();
        let finishDiscard = () => undefined;
        mocks.serverDiscardDeferred = new Promise<void>((resolve) => {
            finishDiscard = resolve;
        });
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>tenant one</p>' },
            revision: 'server:1',
            updatedAt: '2026-09-17T09:00:00Z',
        };
        const view = renderImprint();
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));
        await user.click(screen.getByRole('button', { name: 'legal.draftSnackbar.confirmDiscard' }));

        mocks.userId = 'user-2';
        view.rerender(
            <LegalText
                tenantId="2"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );
        await user.click(screen.getByRole('button', { name: 'edit' }));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');

        finishDiscard();
        await waitFor(() => expect(mocks.serverDiscard).toHaveBeenCalledWith('server:1'));
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
    });
});

describe('LegalText — publish confirmation and publication state (#1066)', () => {
    const renderPrivacy = () =>
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'privacy']}
                titleKey="privacy.title"
                legalType="privacy"
                placeHolderKey="settings.privacy.placeholder"
                showConfirmationModal={{
                    titleKey: 'privacy.confirmation.title',
                    contentKey: 'privacy.confirmation.content',
                    cancelLabelKey: 'privacy.confirmation.cancel',
                    okLabelKey: 'privacy.confirmation.confirm',
                    field: ['content', 'confirmPrivacy'],
                }}
            />,
        );
    const renderImprint = () =>
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );

    const askToInform = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));
        await screen.findByText('privacy.confirmation.content');
    };

    const expectNothingPublished = async () => {
        await waitFor(() => expect(screen.queryByText('privacy.confirmation.content')).not.toBeInTheDocument());
        expect(mocks.serverSave).not.toHaveBeenCalled();
        expect(mocks.updateTenant).not.toHaveBeenCalled();
        // The admin can still publish: nothing was decided.
        expect(screen.getByRole('button', { name: 'legal.m3Editor.publish' })).toBeInTheDocument();
    };

    it('Escape on "Ratsuchende informieren?" publishes nothing', async () => {
        const user = userEvent.setup();
        renderPrivacy();
        await askToInform(user);

        fireEvent.keyDown(document.querySelector('.ant-modal-wrap') as HTMLElement, { key: 'Escape', keyCode: 27 });

        await expectNothingPublished();
    });

    it('the X on "Ratsuchende informieren?" publishes nothing', async () => {
        const user = userEvent.setup();
        renderPrivacy();
        await askToInform(user);

        await user.click(document.querySelector('.ant-modal-close') as HTMLElement);

        await expectNothingPublished();
    });

    it('a click outside "Ratsuchende informieren?" publishes nothing', async () => {
        const user = userEvent.setup();
        renderPrivacy();
        await askToInform(user);
        const wrap = document.querySelector('.ant-modal-wrap') as HTMLElement;

        fireEvent.mouseDown(wrap);
        fireEvent.mouseUp(wrap);
        fireEvent.click(wrap);

        await expectNothingPublished();
    });

    it('"Ja" publishes and informs the advice seekers', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        renderPrivacy();
        await askToInform(user);

        await user.click(screen.getByRole('button', { name: 'privacy.confirmation.confirm' }));

        await waitFor(() => expect(mocks.updateTenant).toHaveBeenCalledTimes(1));
        expect(mocks.updateTenant.mock.calls[0][0]).toMatchObject({ content: { confirmPrivacy: true } });
        expect(mocks.updateTenant.mock.calls[0][0].content).toHaveProperty('privacy');
        expect(mocks.updateTenant.mock.calls[0][0].content).not.toHaveProperty('imprint');
    });

    it('"Nein" publishes without informing anyone', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        renderPrivacy();
        await askToInform(user);

        await user.click(screen.getByRole('button', { name: 'privacy.confirmation.cancel' }));

        await waitFor(() => expect(mocks.updateTenant).toHaveBeenCalledTimes(1));
        expect(mocks.updateTenant.mock.calls[0][0]).toMatchObject({ content: { confirmPrivacy: false } });
    });

    it('publishes the normalized privacy text, consent and declined notification in one payload', async () => {
        const user = userEvent.setup();
        const content = { de: '<p>Normalized privacy text</p>', en: '<p>Preserved privacy text</p>' };
        const privacyConsent = { de: 'Normalized consent {{legal_links}}' };
        mocks.storedConsent = { de: 'Published consent {{legal_links}}' };
        mocks.serverResponse = { content, privacyConsent, revision: 'privacy:normalized' };
        mocks.updateTenant.mockResolvedValue(undefined);

        renderPrivacy();
        await askToInform(user);
        await user.click(screen.getByRole('button', { name: 'privacy.confirmation.cancel' }));

        await waitFor(() =>
            expect(mocks.updateTenant).toHaveBeenCalledExactlyOnceWith({
                content: { privacy: content, privacyConsent, confirmPrivacy: false },
            }),
        );
        expect(mocks.serverDiscard).toHaveBeenCalledWith('privacy:normalized');
    });

    it('confirms a publish with one "Veröffentlicht" toast instead of two generic ones', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        await waitFor(() =>
            expect(mocks.notifySuccess).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'legal.published.toast' }),
            ),
        );
        expect(mocks.notifySuccess).toHaveBeenCalledTimes(1);
    });

    it('still confirms "Entwurf gespeichert" for a plain draft save', async () => {
        const user = userEvent.setup();
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        await waitFor(() =>
            expect(mocks.notifySuccess).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'legal.serverDraft.saved' }),
            ),
        );
    });

    it('says the live text is published when nothing differs from it', () => {
        renderImprint();

        expect(screen.getByTestId('legal-publication-status')).toHaveTextContent('legal.status.published');
    });

    it('drops the published claim while unpublished changes are on screen', async () => {
        const user = userEvent.setup();
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));

        expect(screen.queryByTestId('legal-publication-status')).not.toBeInTheDocument();
    });

    it('claims nothing for a text that was never published', () => {
        mocks.imprint = {};
        renderImprint();

        expect(screen.queryByTestId('legal-publication-status')).not.toBeInTheDocument();
    });

    it('says since when the text is published right after publishing', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        const status = await screen.findByTestId('legal-publication-status');
        expect(status).toHaveTextContent('legal.status.publishedAt');
        expect(status.querySelector('time')).toHaveAttribute('dateTime');
    });

    it('keeps showing the text it just published while the tenant is still being re-read', async () => {
        const user = userEvent.setup();
        mocks.updateTenant.mockResolvedValue(undefined);
        renderImprint();

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.m3Editor.publish' }));

        await screen.findByTestId('legal-publication-status');
        // The stale tenant read still holds the old text; the card must not flip back to it.
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
    });

    it('names the platform-wide lock as the reason when it is what blocks the Träger', () => {
        mocks.canEdit = false;
        mocks.readOnlyReason = { key: 'tenants.legal.readOnly.lockedPlatformWide', platformLock: true };
        renderImprint();

        expect(screen.getByText('tenants.legal.readOnly.lockedPlatformWide')).toBeInTheDocument();
    });

    it('keeps the role help text when the lock is not what blocks the viewer', () => {
        mocks.canEdit = false;
        renderImprint();

        expect(screen.queryByText('tenants.legal.readOnly.lockedPlatformWide')).not.toBeInTheDocument();
    });
});

// The template pane uses the canonical reader, a full TipTap card; a plain stand-in is enough here.
vi.mock('../../../../DpaLegalForm/DpaLegalReader', () => ({
    DpaLegalReader: ({ html, testId }: { html: string; testId?: string }) => (
        <div data-testid={testId}>{html.replace(/<[^>]+>/g, '')}</div>
    ),
}));

describe('LegalText — received platform template (#1070)', () => {
    const proposal = {
        id: 31,
        status: 'PENDING' as const,
        revision: '31:0',
        createdAt: '2026-09-25T14:31:07',
        content: { de: '<p>Muster-Impressum der Plattform</p>' },
    };
    const inbox = (overrides: Partial<TenantTemplateInbox> = {}): TenantTemplateInbox => ({
        state: 'available',
        current: proposal,
        archives: [],
        dismiss: vi.fn().mockResolvedValue(undefined),
        adopt: vi.fn().mockResolvedValue({
            kind: 'IMPRINT',
            content: { de: '<p>Muster-Impressum der Plattform</p>' },
            revision: 'adopted:1',
            updatedAt: '2026-09-25T14:40:00',
        }),
        ...overrides,
    });
    const renderTraeger = (templateInbox: TenantTemplateInbox) =>
        render(
            <LegalText
                tenantId="7"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
                templateInbox={templateInbox}
            />,
        );

    it('adopts into an empty draft: the editor holds the template, nothing is published', async () => {
        const user = userEvent.setup();
        const templateInbox = inbox();
        renderTraeger(templateInbox);
        await user.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByTestId('legal-template-reader')).toHaveTextContent('Muster-Impressum der Plattform');
        await user.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        await waitFor(() => expect(templateInbox.adopt).toHaveBeenCalledWith(proposal, 'CREATE_IF_EMPTY', undefined));
        await waitFor(() =>
            expect(screen.getByTestId('m3-editor')).toHaveAttribute(
                'data-value',
                '<p>Muster-Impressum der Plattform</p>',
            ),
        );
        expect(mocks.updateTenant).not.toHaveBeenCalled();
        expect(mocks.notifySuccess).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'legal.proposal.adopted' }),
        );
    });

    it('over a saved draft it asks first, then archives and replaces with the pinned draft revision', async () => {
        const user = userEvent.setup();
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>Eigener Entwurf</p>' },
            revision: '12:3',
            updatedAt: '2026-09-24T09:00:00Z',
        };
        const templateInbox = inbox();
        renderTraeger(templateInbox);
        await user.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        await user.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        expect(templateInbox.adopt).not.toHaveBeenCalled();
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('legal.proposal.replace.content')).toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'legal.proposal.replace.confirm' }));
        await waitFor(() => expect(templateInbox.adopt).toHaveBeenCalledWith(proposal, 'ARCHIVE_AND_REPLACE', '12:3'));
        expect(mocks.serverSave).not.toHaveBeenCalled();
    });

    it('saves unsaved typing first, so the archive keeps it', async () => {
        const user = userEvent.setup();
        const templateInbox = inbox();
        renderTraeger(templateInbox);
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        await user.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('button', { name: 'legal.proposal.replace.confirm' }),
        );
        await waitFor(() =>
            expect(templateInbox.adopt).toHaveBeenCalledWith(proposal, 'ARCHIVE_AND_REPLACE', 'saved:1'),
        );
        expect(mocks.serverSave).toHaveBeenCalledWith(
            expect.objectContaining({ content: expect.objectContaining({ de: '<p>edited</p>' }) }),
        );
    });

    it('dismissing keeps the own work untouched', async () => {
        const user = userEvent.setup();
        const templateInbox = inbox();
        renderTraeger(templateInbox);
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        await user.click(screen.getByRole('button', { name: 'legal.proposal.dismiss' }));
        await waitFor(() => expect(templateInbox.dismiss).toHaveBeenCalledWith(proposal));
        expect(templateInbox.adopt).not.toHaveBeenCalled();
        expect(mocks.serverDiscard).not.toHaveBeenCalled();
        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-value', '<p>edited</p>');
    });

    it('read-only Träger admin: the template stays visible with the lock reason, adopting is disabled', async () => {
        mocks.canEdit = false;
        mocks.readOnlyReason = { key: 'tenants.legal.readOnly.lockedPlatformWide', platformLock: true };
        renderTraeger(inbox());
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByTestId('legal-template-reader')).toBeInTheDocument();
        expect(screen.getAllByText('tenants.legal.readOnly.lockedPlatformWide').length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: 'legal.proposal.adopt' })).toBeDisabled();
    });

    it('without an inbox (platform level) there is no compare view', () => {
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                legalType="imprint"
                placeHolderKey="settings.imprint.placeholder"
            />,
        );
        expect(screen.queryByTestId('legal-template-reader')).toBeNull();
        expect(screen.queryByRole('button', { name: 'legal.proposal.adopt' })).toBeNull();
    });
});

describe('LegalText as a tile', () => {
    const tileHelp = { id: 'imprint', titleKey: 'imprint.help.title', essenceKey: 'imprint.help.essence', slides: [] };
    const renderTile = (props: Partial<React.ComponentProps<typeof LegalText>> = {}) =>
        render(
            <LegalText
                tenantId="1"
                fieldName={['content', 'imprint']}
                titleKey="imprint.title"
                placeHolderKey="settings.imprint.placeholder"
                legalType="imprint"
                tileHelp={tileHelp}
                collapsible
                {...props}
            />,
        );
    const header = () => screen.getByRole('button', { name: /imprint\.title/ });

    it('folds up to a header with the title and the live state, and mounts no editor', () => {
        renderTile();

        expect(header()).toHaveAttribute('aria-expanded', 'false');
        expect(header()).toHaveTextContent('legal.status.published');
        expect(screen.queryByTestId('m3-editor')).toBeNull();
    });

    it('moves the explanation button and the publication state out of the editor into the unfolded tile', () => {
        renderTile({ defaultOpen: true });

        const editor = screen.getByTestId('m3-editor');
        expect(editor).toHaveAttribute('data-hide-header', 'true');
        expect(screen.getAllByRole('button', { name: 'tileHelp.open' })).toHaveLength(1);
        expect(within(editor).queryByRole('button', { name: 'tileHelp.open' })).toBeNull();
        expect(screen.getByTestId('legal-publication-status')).toBeInTheDocument();
        expect(within(editor).queryByTestId('legal-publication-status')).toBeNull();
    });

    it('keeps the help slot in the editor when it is not a tile', () => {
        renderTile({ collapsible: false });

        const editor = screen.getByTestId('m3-editor');
        expect(within(editor).getByTestId('legal-publication-status')).toBeInTheDocument();
        // Without a tile the explanation button stays in the editor header, where it always was.
        expect(editor).toHaveAttribute('data-hide-header', 'false');
        expect(within(editor).getByRole('button', { name: 'tileHelp.open' })).toBeInTheDocument();
        expect(document.querySelector('[data-collapsible-tile]')).toBeNull();
    });

    it('says draft in the header as soon as the text differs from the live one', async () => {
        renderTile({ defaultOpen: true });
        expect(header()).toHaveTextContent('legal.status.published');

        await userEvent.click(screen.getByRole('button', { name: 'edit' }));

        expect(header()).toHaveTextContent('legal.status.draft');
        expect(header()).not.toHaveTextContent('legal.status.published');
    });

    it('mounts the editor only when the header is opened', async () => {
        renderTile();
        expect(screen.queryByTestId('m3-editor')).toBeNull();

        await userEvent.click(header());

        expect(header()).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByTestId('m3-editor')).toBeInTheDocument();
    });

    it('shows a read-only viewer the same header state and a read-only editor', async () => {
        mocks.canEdit = false;
        renderTile();
        expect(header()).toHaveTextContent('legal.status.published');

        await userEvent.click(header());

        expect(screen.getByTestId('m3-editor')).toHaveAttribute('data-readonly', 'true');
    });

    it('says draft while a browser draft and a server draft wait for a choice', () => {
        const localKey = 'oriso-admin.legal.draft.imprint.1:user-1';
        window.localStorage.setItem(
            localKey,
            JSON.stringify({ content: { de: '<p>local</p>' }, savedAt: '2026-09-16T10:00:00Z' }),
        );
        mocks.serverDrafts.IMPRINT = {
            kind: 'IMPRINT',
            content: { de: '<p>server</p>' },
            revision: 'server:2',
            updatedAt: '2026-09-17T10:00:00Z',
        };
        try {
            renderTile();

            expect(header()).toHaveTextContent('legal.status.draft');
            expect(header()).not.toHaveTextContent('legal.status.published');
        } finally {
            window.localStorage.removeItem(localKey);
        }
    });

    it('says still empty when nothing is live and nothing is written', () => {
        mocks.imprint = {};
        renderTile();

        expect(header()).toHaveTextContent('legal.status.empty');
    });

    it('says draft, not published, while a draft conflict is open, although the screen equals the live text', () => {
        mocks.serverHasConflict = true;
        renderTile();

        expect(header()).toHaveTextContent('legal.status.draft');
        expect(header()).not.toHaveTextContent('legal.status.published');
    });

    it('keeps the tile with its title while the card loads, without a state yet', () => {
        mocks.serverDraftLoading = true;
        const { container } = renderTile({ defaultOpen: true });

        expect(header()).toHaveTextContent('imprint.title');
        expect(header()).not.toHaveTextContent('legal.status');
        expect(container.querySelector('.ant-spin')).not.toBeNull();
        expect(screen.queryByTestId('m3-editor')).toBeNull();
    });
});
