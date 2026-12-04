import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const h = vi.hoisted(() => ({
    cardMounts: 0,
    card: vi.fn(),
    notice: vi.fn(),
    canEdit: vi.fn(() => true),
    serverPublish: vi.fn(),
    localDiscard: vi.fn(() => true),
    serverSave: vi.fn(),
    serverDiscard: vi.fn(),
    clearConflict: vi.fn(),
    retry: vi.fn(),
    retryConflict: vi.fn(),
    departmentDpp: {} as any,
    tenantData: {
        content: {
            privacy: { de: '<p>tenant de</p>', en: '<p>tenant en</p>' },
            privacyConsent: { de: 'tenant consent', en: 'tenant consent en' },
        },
    } as any,
    localDraft: undefined as any,
    localSavedAt: undefined as string | undefined,
    server: {} as any,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'de' } }),
}));
vi.mock('../../../../../hooks/useDepartmentDpp.hook', () => ({
    useDepartmentDpp: () => h.departmentDpp,
}));
vi.mock('../../../../../hooks/useDepartmentImprint.hook', () => ({
    useDepartmentImprint: () => ({ data: undefined, isLoading: false, isError: false, isSuccess: true }),
}));
vi.mock('../../../../../hooks/usePublishDepartmentDpp.hook', () => ({
    usePublishDepartmentDpp: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../../../../hooks/usePublishDepartmentImprint.hook', () => ({
    usePublishDepartmentImprint: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../../../../hooks/useSingleTenantData', () => ({
    useSingleTenantData: () => ({ data: h.tenantData, isLoading: false }),
}));
vi.mock('../../../../../hooks/useTenantAdminData.hook', () => ({
    useTenantAdminData: () => ({ data: { settings: { activeLanguages: ['de', 'en'] } } }),
}));
vi.mock('../../../../../hooks/useTranslateLegalContent.hook', () => ({
    useTranslateLegalContent: () => ({ translate: vi.fn() }),
}));
vi.mock('../../../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({ can: h.canEdit, permissions: {} }),
}));
vi.mock('../../../../../hooks/useLegalTextVersions.hook', () => ({
    useLegalTextVersions: () => ({ data: [], isError: false }),
}));
vi.mock('../../../../../hooks/useUserData.hook', () => ({
    useUserData: () => ({ data: { id: 'user-7' }, isLoading: false }),
}));
vi.mock('../../hooks/useLegalDraft', () => ({
    useLegalDraft: () => ({
        draft: h.localDraft,
        savedAt: h.localSavedAt,
        saveDraft: vi.fn(),
        discardDraft: h.localDiscard,
    }),
}));
vi.mock('../../hooks/useAgencyLegalDraft', () => ({
    useAgencyLegalDraft: (agencyId: number, kind: string, enabled: boolean) => {
        h.server.hookArgs = { agencyId, kind, enabled };
        return h.server;
    },
}));
vi.mock('../TenantLegalDraftNotice', () => ({
    TenantLegalDraftNotice: (props: any) => {
        h.notice(props);
        return (
            <div data-testid="server-draft-notice">
                <button type="button" onClick={props.loadServer}>
                    load-server
                </button>
                <button type="button" onClick={props.keepLocal}>
                    keep-local
                </button>
                <button type="button" onClick={props.reloadConflict}>
                    reload-conflict
                </button>
                <button type="button" onClick={props.keepEditing}>
                    keep-editing
                </button>
            </div>
        );
    },
}));
vi.mock('../DepartmentDataProtectionCard', async () => {
    const { useEffect } = await import('react');
    return {
        DepartmentDataProtectionCard: (props: any) => {
            h.card(props);
            // Counts mounts: a remount would replace the uncontrolled editor and its typing.
            useEffect(() => {
                h.cardMounts += 1;
            }, []);
            return <div data-testid="legal-editor">{props.departmentSlot}</div>;
        },
    };
});

import { AgencyLegalTextContainer } from '.';

// Two Fachbereiche: a single one would be preselected and hide "Alle Fachbereiche" (#1066).
const TWO_TOPICS = [
    { id: 3, name: 'Debt advice' },
    { id: 4, name: 'Pregnancy' },
];

const agencyData: any = {
    id: 0,
    tenantId: 0,
    topics: [],
    content: {
        privacy: { de: '<p>agency de</p>' },
        privacyConsent: { de: 'agency consent' },
    },
};

const defaultServer = () => ({
    draft: null,
    isLoading: false,
    isError: false,
    retry: h.retry,
    save: h.serverSave,
    discard: h.serverDiscard,
    publish: h.serverPublish,
    hasConflict: false,
    conflict: undefined,
    conflictRefreshFailed: false,
    conflictRefreshing: false,
    retryConflict: h.retryConflict,
    clearConflict: h.clearConflict,
});

const renderContainer = (props: Record<string, unknown> = {}) =>
    render(<AgencyLegalTextContainer agencyData={agencyData} field="privacy" {...(props as any)} />);

const cardProps = () => h.card.mock.calls.at(-1)?.[0];
const noticeProps = () => h.notice.mock.calls.at(-1)?.[0];

describe('AgencyLegalTextContainer server drafts', () => {
    beforeEach(() => {
        h.card.mockReset();
        h.notice.mockReset();
        h.canEdit.mockReset().mockReturnValue(true);
        h.serverPublish.mockReset().mockResolvedValue({ releasedTopicIds: [] });
        h.localDiscard.mockReset().mockReturnValue(true);
        h.serverSave.mockReset();
        h.serverDiscard.mockReset().mockResolvedValue(undefined);
        h.clearConflict.mockReset();
        h.retry.mockReset();
        h.retryConflict.mockReset();
        h.localDraft = undefined;
        h.localSavedAt = undefined;
        h.server = defaultServer();
        h.departmentDpp = { data: undefined, isLoading: false, isError: false, isSuccess: true };
    });

    it('enables the agency draft query for a loaded finite id including zero', async () => {
        renderContainer();

        expect(h.server.hookArgs).toEqual({ agencyId: 0, kind: 'DPP', enabled: true });
        // #1724: an agency text of its own is served whole (all-or-nothing), so the editor shows
        // exactly that and no Träger language the public would not get from this level.
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>agency de</p>' });
    });

    it('without an own text it starts from the Träger text and keeps every language when saving (#1724)', async () => {
        h.serverSave.mockResolvedValue({
            kind: 'DPP',
            content: { de: '<p>edited</p>' },
            consentText: {},
            revision: 'draft-id:0',
            savedAt: '2026-09-17T14:00:00',
        });
        renderContainer({ agencyData: { ...agencyData, content: {} } });
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>tenant de</p>', en: '<p>tenant en</p>' });

        await act(async () => cardProps().onSave({ de: '<p>edited</p>', en: '<p>tenant en</p>' }, false));

        // The agency text is served whole, so dropping the untouched English would hide it from visitors.
        expect(h.serverSave).toHaveBeenCalledWith(
            expect.objectContaining({ content: { de: '<p>edited</p>', en: '<p>tenant en</p>' } }),
        );
    });

    it('publishing the untouched Träger text adopts it whole rather than storing nothing (#1724)', async () => {
        renderContainer({ agencyData: { ...agencyData, content: {} } });
        h.serverSave.mockResolvedValue({
            kind: 'DPP',
            content: { de: '<p>tenant de</p>', en: '<p>tenant en</p>' },
            consentText: {},
            revision: 'draft-id:0',
            savedAt: '2026-09-17T14:00:00',
        });

        await act(async () => cardProps().onSave({ de: '<p>tenant de</p>', en: '<p>tenant en</p>' }, true));

        expect(h.serverSave).toHaveBeenCalledWith(
            expect.objectContaining({ content: { de: '<p>tenant de</p>', en: '<p>tenant en</p>' } }),
        );
        expect(h.serverPublish).toHaveBeenCalledWith('draft-id:0');
    });

    it('creates a complete effective DPP snapshot without inventing a revision', async () => {
        h.serverSave.mockResolvedValue({
            kind: 'DPP',
            content: { de: '<p>normalized</p>', en: '<p>normalized en</p>' },
            consentText: { de: 'agency consent', en: 'tenant consent en' },
            revision: 'draft-id:0',
            savedAt: '2026-09-17T14:00:00',
        });
        renderContainer();

        await act(async () => cardProps().onSave({ de: '<p>edited</p>', en: '<p>edited en</p>' }, false));

        expect(h.serverSave).toHaveBeenCalledWith({
            content: { de: '<p>edited</p>', en: '<p>edited en</p>' },
            consentText: { de: 'agency consent', en: 'tenant consent en' },
        });
        expect(h.serverPublish).not.toHaveBeenCalled();
    });

    it('saves and publishes IMPRINT without a consent field', async () => {
        const saved = {
            kind: 'IMPRINT' as const,
            content: { de: '<p>normalized imprint</p>' },
            consentText: {},
            revision: 'imprint-id:0',
            savedAt: '2026-09-17T14:05:00',
        };
        h.serverSave.mockResolvedValue(saved);
        renderContainer({
            field: 'imprint',
            agencyData: { ...agencyData, content: { impressum: { de: '<p>published imprint</p>' } } },
        });

        expect(h.server.hookArgs).toEqual({ agencyId: 0, kind: 'IMPRINT', enabled: true });
        await act(async () => cardProps().onSave({ de: '<p>edited imprint</p>' }, true));

        expect(h.serverSave).toHaveBeenCalledWith({ content: { de: '<p>edited imprint</p>' } });
        // #1724: one server transaction publishes and removes the draft.
        expect(h.serverPublish).toHaveBeenCalledWith(saved.revision);
        expect(h.serverDiscard).not.toHaveBeenCalled();
    });

    it('treats a selected server snapshot as authoritative, including removed languages and empty consent', async () => {
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>server only</p>' },
            consentText: {},
            revision: 'draft-id:2',
            savedAt: '2026-09-17T14:10:00',
        };
        h.serverSave.mockResolvedValue({ ...h.server.draft, revision: 'draft-id:3' });
        renderContainer();

        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>server only</p>' });
        await act(async () => cardProps().onSave({ de: '<p>edited server</p>' }, false));

        expect(h.serverSave).toHaveBeenCalledWith({
            content: { de: '<p>edited server</p>' },
            consentText: {},
            revision: 'draft-id:2',
        });
    });

    it('requires an explicit source choice when local and server drafts collide', async () => {
        h.localDraft = {
            content: { de: '<p>local</p>' },
            consent: { de: 'local consent' },
            savedAt: '2026-09-17T13:00:00Z',
        };
        h.localSavedAt = h.localDraft.savedAt;
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>server</p>' },
            consentText: { de: 'server consent' },
            revision: 'draft-id:1',
            savedAt: '2026-09-17T14:00:00',
        };
        renderContainer();

        expect(noticeProps().collision).toBe(true);
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>agency de</p>' });
        expect(cardProps().readOnly).toBe(true);
        expect(h.localDiscard).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole('button', { name: 'load-server' }));
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>server</p>' });
        expect(noticeProps().collision).toBe(false);
        // The editor holds the server copy now; the browser copy's time must not be shown as its origin.
        expect(noticeProps().localSavedAt).toBeUndefined();
        expect(h.localDiscard).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole('button', { name: 'keep-local' }));
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>local</p>' });
        expect(noticeProps().collision).toBe(false);
        expect(noticeProps().localSavedAt).toBe('2026-09-17T13:00:00Z');
        expect(h.localDiscard).not.toHaveBeenCalled();
    });

    it('publishes the normalized saved snapshot in one server transaction (#1724)', async () => {
        const saved = {
            kind: 'DPP' as const,
            content: { de: '<p>normalized</p>' },
            consentText: { de: 'normalized consent' },
            revision: 'draft-id:4',
            savedAt: '2026-09-17T14:20:00',
        };
        const order: string[] = [];
        h.serverSave.mockImplementation(async () => {
            order.push('save');
            return saved;
        });
        h.serverPublish.mockImplementation(async () => {
            order.push('publish');
            return { releasedTopicIds: [] };
        });
        renderContainer();

        await act(async () => cardProps().onSave({ de: '<script>x</script><p>raw</p>' }, true));

        expect(order).toEqual(['save', 'publish']);
        expect(h.serverPublish).toHaveBeenCalledWith('draft-id:4');
        // The server deletes the draft in the same transaction; no separate cleanup request.
        expect(h.serverDiscard).not.toHaveBeenCalled();
    });

    it('retains the saved draft and says so when publication fails', async () => {
        const saved = {
            kind: 'DPP' as const,
            content: { de: '<p>normalized</p>' },
            consentText: {},
            revision: 'draft-id:5',
            savedAt: '2026-09-17T14:30:00',
        };
        h.serverSave.mockResolvedValue(saved);
        h.serverPublish.mockRejectedValue(new Error('publication failed'));
        renderContainer();

        await act(async () => cardProps().onSave({ de: '<p>raw</p>' }, true));

        expect(h.serverDiscard).not.toHaveBeenCalled();
        expect(noticeProps().savedAt).toBe(saved.savedAt);
        expect(cardProps().errorMessage).toBe('legal.serverDraft.publishError');
    });

    it('keeps unpublished local work until a server save succeeds', async () => {
        h.localDraft = { content: { de: '<p>local</p>' }, consent: {}, savedAt: '2026-09-17T13:00:00Z' };
        h.localSavedAt = h.localDraft.savedAt;
        h.serverSave.mockRejectedValue(new Error('offline'));
        renderContainer();

        await act(async () => cardProps().onSave({ de: '<p>local edited</p>' }, false));

        expect(h.localDiscard).not.toHaveBeenCalled();
    });

    it('disables server access and editing without legal-text permission', () => {
        h.canEdit.mockReturnValue(false);
        renderContainer();

        expect(h.server.hookArgs.enabled).toBe(false);
        expect(cardProps().readOnly).toBe(true);
        expect(screen.queryByTestId('server-draft-notice')).not.toBeInTheDocument();
    });

    it('never seeds a department from an unpublished agency draft', async () => {
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>unpublished agency draft</p>' },
            consentText: {},
            revision: 'draft-id:7',
            savedAt: '2026-09-17T14:50:00',
        };
        h.departmentDpp = {
            data: { content: '{}', publicationStatus: 'DRAFT', consentText: '{}' },
            isLoading: false,
            isError: false,
            isSuccess: true,
        };
        renderContainer({ agencyData: { ...agencyData, topics: TWO_TOPICS } });

        await userEvent.click(screen.getByRole('button', { name: /agency.legal.department.choose/i }));
        await userEvent.click(await screen.findByText('Debt advice'));

        await waitFor(() => expect(cardProps().departmentName).toBe('Debt advice'));
        // What the Fachbereich inherits is the agency text as served: all-or-nothing (#1724).
        expect(cardProps().initialContentByLanguage).toEqual({ de: '<p>agency de</p>' });
    });

    it('locks the Fachbereich switcher while an agency save or publish is in flight', async () => {
        // Switching mid-save left a publish unfinished without a word, or locked the next editor in
        // a draft collision. The switcher now waits for the action to finish.
        let finishSave: (draft: any) => void = () => undefined;
        h.serverSave.mockImplementation(
            () =>
                new Promise((resolve) => {
                    finishSave = resolve;
                }),
        );
        renderContainer({ agencyData: { ...agencyData, topics: TWO_TOPICS } });
        const switcher = () => screen.getByRole('button', { name: /agency.legal.department.choose/i });
        expect(switcher()).toBeEnabled();

        const pendingSave = cardProps().onSave({ de: '<p>A</p>' }, true);
        await waitFor(() => expect(switcher()).toBeDisabled());

        finishSave({
            kind: 'DPP',
            content: { de: '<p>A</p>' },
            consentText: {},
            revision: 'draft-id:8',
            savedAt: '2026-09-22T09:00:00',
        });
        await act(async () => pendingSave);
        await waitFor(() => expect(switcher()).toBeEnabled());
    });

    it('does not let a late save from an earlier visit replace the base of a new visit (agency A→B→A)', async () => {
        let finishOldSave: (draft: any) => void = () => undefined;
        h.serverSave.mockImplementation(
            () =>
                new Promise((resolve) => {
                    finishOldSave = resolve;
                }),
        );
        const view = renderContainer();
        const oldSave = cardProps().onSave({ de: '<p>old A</p>' }, false);

        const otherAgency = { ...agencyData, id: agencyData.id + 1 };
        view.rerender(<AgencyLegalTextContainer agencyData={otherAgency} field="privacy" />);
        view.rerender(<AgencyLegalTextContainer agencyData={agencyData} field="privacy" />);
        const baseOfNewVisit = cardProps().initialContentByLanguage;

        finishOldSave({
            kind: 'DPP',
            content: { de: '<p>late old A</p>' },
            consentText: {},
            revision: 'draft-id:8',
            savedAt: '2026-09-22T09:00:00',
        });
        await act(async () => oldSave);

        expect(cardProps().initialContentByLanguage).toEqual(baseOfNewVisit);
    });

    it('does not show a late publish error in another agency editor', async () => {
        let rejectOldOperation: (error: Error) => void = () => undefined;
        const oldOperation = new Promise<void>((_, reject) => {
            rejectOldOperation = reject;
        });
        h.serverSave.mockResolvedValue({
            kind: 'DPP',
            content: { de: '<p>saved A</p>' },
            consentText: {},
            revision: 'draft-id:20',
            savedAt: '2026-09-30T10:00:00',
        });
        const boundary = h.serverPublish;
        boundary.mockReturnValue(oldOperation);
        const view = renderContainer();
        const oldSave = cardProps().onSave({ de: '<p>old A</p>' }, true);
        await waitFor(() => expect(boundary).toHaveBeenCalled());
        const otherAgency = { ...agencyData, id: agencyData.id + 1 };
        view.rerender(<AgencyLegalTextContainer agencyData={otherAgency} field="privacy" />);
        await act(async () => {
            rejectOldOperation(new Error('late failure from agency A'));
            await oldSave;
        });
        expect(cardProps().errorMessage).toBeUndefined();
    });

    it('locks the Fachbereich switcher while a discard is in flight', async () => {
        let finishDiscard: () => void = () => undefined;
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>server</p>' },
            consentText: {},
            revision: 'draft-id:9',
            savedAt: '2026-09-17T15:10:00',
        };
        h.serverDiscard.mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    finishDiscard = resolve;
                }),
        );
        renderContainer({ agencyData: { ...agencyData, topics: TWO_TOPICS } });
        const switcher = () => screen.getByRole('button', { name: /agency.legal.department.choose/i });

        const pendingDiscard = noticeProps().onDiscard();
        await waitFor(() => expect(switcher()).toBeDisabled());
        finishDiscard();
        await act(async () => pendingDiscard);
        await waitFor(() => expect(switcher()).toBeEnabled());
    });

    it('blocks notice actions while a draft operation is pending', async () => {
        let finishSave: (draft: any) => void = () => undefined;
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>server</p>' },
            consentText: {},
            revision: 'draft-id:10',
            savedAt: '2026-09-17T15:20:00',
        };
        h.serverSave.mockImplementation(
            () =>
                new Promise((resolve) => {
                    finishSave = resolve;
                }),
        );
        renderContainer();
        const save = cardProps().onSave({ de: '<p>edited</p>' }, false);
        await waitFor(() => expect(noticeProps().pending).toBe(true));

        await act(async () => noticeProps().onDiscard());
        expect(h.serverDiscard).not.toHaveBeenCalled();

        finishSave({
            ...h.server.draft,
            content: { de: '<p>edited</p>' },
            revision: 'draft-id:11',
        });
        await act(async () => save);
    });

    it('preserves the edited snapshot and adopts the remote revision after a 409', async () => {
        h.server.draft = {
            kind: 'DPP',
            content: { de: '<p>my edit base</p>' },
            consentText: {},
            revision: 'draft-id:12',
            savedAt: '2026-09-17T15:30:00',
        };
        h.server.hasConflict = true;
        h.server.conflict = {
            ...h.server.draft,
            content: { de: '<p>remote edit</p>' },
            revision: 'draft-id:13',
        };
        h.clearConflict.mockImplementation(() => {
            h.server.hasConflict = false;
        });
        h.serverSave.mockResolvedValue({ ...h.server.draft, revision: 'draft-id:14' });
        renderContainer();
        expect(cardProps().readOnly).toBe(true);

        await userEvent.click(screen.getByRole('button', { name: 'keep-editing' }));
        await act(async () => cardProps().onSave({ de: '<p>my preserved edit</p>' }, false));

        expect(h.serverSave).toHaveBeenCalledWith({
            content: { de: '<p>my preserved edit</p>' },
            consentText: {},
            revision: 'draft-id:13',
        });
    });
});

describe('draft notice opens a collapsed document', () => {
    beforeEach(() => {
        h.card.mockReset();
        h.notice.mockReset();
        h.canEdit.mockReset().mockReturnValue(true);
        h.server = { ...defaultServer(), isError: true };
        h.localDraft = undefined;
        h.localSavedAt = undefined;
        h.departmentDpp = { data: undefined, isLoading: false, isError: false, isSuccess: true };
    });

    it('opens the initial tile and reopens it after the person closes it', () => {
        renderContainer({ collapsible: true });
        expect(cardProps().open).toBe(false);
        const jump = noticeProps().jumpTarget;
        expect(typeof jump.target).toBe('string');
        act(() => jump.onJump());
        expect(cardProps().open).toBe(true);
        act(() => cardProps().onOpenChange(false));
        expect(cardProps().open).toBe(false);
        act(() => noticeProps().jumpTarget.onJump());
        expect(cardProps().open).toBe(true);
        expect(noticeProps().jumpTarget.target).toBe(jump.target);
    });
});
