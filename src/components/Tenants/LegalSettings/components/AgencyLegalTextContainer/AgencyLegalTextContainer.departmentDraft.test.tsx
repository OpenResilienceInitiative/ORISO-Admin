import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const h = vi.hoisted(() => ({
    useDepartmentDpp: vi.fn(),
    refetch: vi.fn(),
    card: vi.fn(),
    canEditLegalText: vi.fn(() => true),
    tenantData: vi.fn((): unknown => undefined),
    discardDepartmentLegalDraft: vi.fn(),
}));

vi.mock('../../../../../api/agency/discardDepartmentLegalDraft', () => ({
    discardDepartmentLegalDraft: h.discardDepartmentLegalDraft,
}));

vi.mock('../../hooks/useAgencyLegalDraft', () => ({
    useAgencyLegalDraft: () => ({
        draft: null,
        isLoading: false,
        isError: false,
        retry: vi.fn(),
        save: vi.fn(),
        discard: vi.fn(),
        hasConflict: false,
        conflict: undefined,
        conflictRefreshFailed: false,
        conflictRefreshing: false,
        retryConflict: vi.fn(),
        clearConflict: vi.fn(),
    }),
}));
vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'de' } }),
}));
vi.mock('../../../../../hooks/useDepartmentDpp.hook', () => ({ useDepartmentDpp: h.useDepartmentDpp }));
vi.mock('../../../../../hooks/useDepartmentImprint.hook', () => ({
    useDepartmentImprint: () => ({ data: undefined, isLoading: false, isError: false, isSuccess: true }),
}));
vi.mock('../../../../../hooks/usePublishDepartmentDpp.hook', () => ({
    usePublishDepartmentDpp: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../../../../hooks/usePublishDepartmentImprint.hook', () => ({
    usePublishDepartmentImprint: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../../../../hooks/useSingleTenantData', () => ({ useSingleTenantData: () => ({ data: h.tenantData() }) }));
vi.mock('../../../../../hooks/useTenantAdminData.hook', () => ({ useTenantAdminData: () => ({ data: undefined }) }));
vi.mock('../../../../../hooks/useTranslateLegalContent.hook', () => ({
    useTranslateLegalContent: () => ({ translate: vi.fn() }),
}));
vi.mock('../../../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({ can: h.canEditLegalText, permissions: {} }),
}));
// The department-scoped history has its own suite (AgencyLegalTextContainer.versions.test.tsx).
vi.mock('../../../../../hooks/useUserData.hook', () => ({
    // The container reads the opaque user id to scope its device-local draft; without
    // this mock the real react-query hook runs and the render dies on "No QueryClient".
    useUserData: () => ({ data: { id: 'user-7' }, isLoading: false }),
    USER_DATA_KEY: 'user-data',
}));
vi.mock('../../../../../hooks/useLegalTextVersions.hook', () => ({
    useLegalTextVersions: () => ({ data: [], isError: false }),
}));
vi.mock('../DepartmentDataProtectionCard', () => ({
    DepartmentDataProtectionCard: (props: any) => {
        h.card(props);
        // The real card renders the slot into the editor's function bar; the stub has to as well,
        // or the switcher the test drives is never in the DOM.
        return <div data-testid="legal-editor">{props.departmentSlot}</div>;
    },
}));

import { AgencyLegalTextContainer } from '.';

const agencyData: any = {
    id: '55',
    tenantId: '1',
    // Two Fachbereiche: with only one it is preselected and "Alle Fachbereiche" is not offered (#1066).
    topics: [
        { id: 3, name: 'U25 Suizidprävention' },
        { id: 4, name: 'Schuldnerberatung' },
    ],
    content: { privacy: { de: '<p>agency wide</p>' } },
};

const renderContainer = () => render(<AgencyLegalTextContainer agencyData={agencyData} field="privacy" />);

/** Drives the real DepartmentSelect, so the test exercises the switcher the admin actually uses. */
const selectDepartment = async (name: string) => {
    await userEvent.click(screen.getByRole('button', { name: /agency.legal.department.choose/i }));
    await userEvent.click(await screen.findByText(name));
};

/**
 * ORISO-Admin#1724: a Fachbereich draft is stored beside its published text. The container hands
 * the card the draft timestamp and a discard that removes only the draft and re-reads the text.
 */
describe('AgencyLegalTextContainer — Fachbereich draft beside the published text', () => {
    beforeEach(() => {
        h.useDepartmentDpp.mockReset();
        h.card.mockReset();
        h.refetch.mockReset().mockResolvedValue(undefined);
        h.discardDepartmentLegalDraft.mockReset().mockResolvedValue(undefined);
        h.canEditLegalText.mockReset().mockReturnValue(true);
        h.tenantData.mockReset().mockReturnValue(undefined);
    });

    const publishedWithDraft = () =>
        h.useDepartmentDpp.mockReturnValue({
            data: {
                content: '{"de":"<p>Entwurf</p>"}',
                publicationStatus: 'PUBLISHED',
                hasDraft: true,
                draftSavedAt: '2026-12-04T10:15:30',
            },
            isLoading: false,
            isError: false,
            isSuccess: true,
            refetch: h.refetch,
        });

    it('keeps the Fachbereich published and hands the card its pending draft', async () => {
        publishedWithDraft();

        renderContainer();
        await selectDepartment('U25 Suizidprävention');

        const props = h.card.mock.calls.at(-1)?.[0];
        expect(props.publicationStatus).toBe('PUBLISHED');
        expect(props.draftSavedAt).toBe('2026-12-04T10:15:30');
        expect(props.initialContentByLanguage).toEqual({ de: '<p>Entwurf</p>' });
        expect(props.onDiscardDraft).toEqual(expect.any(Function));
    });

    it('discards only the draft of that Fachbereich and re-reads its text', async () => {
        publishedWithDraft();

        renderContainer();
        await selectDepartment('U25 Suizidprävention');
        await act(async () => {
            await h.card.mock.calls.at(-1)?.[0].onDiscardDraft();
        });

        expect(h.discardDepartmentLegalDraft).toHaveBeenCalledWith(55, 3, 'privacy');
        expect(h.refetch).toHaveBeenCalled();
    });

    it('reports a failed discard and keeps the draft', async () => {
        publishedWithDraft();
        h.discardDepartmentLegalDraft.mockRejectedValue(new Error('boom'));

        renderContainer();
        await selectDepartment('U25 Suizidprävention');
        await act(async () => {
            await h.card.mock.calls.at(-1)?.[0].onDiscardDraft();
        });

        expect(h.refetch).not.toHaveBeenCalled();
        expect(h.card.mock.calls.at(-1)?.[0].errorMessage).toBe('legal.serverDraft.discardError');
    });

    it('clears the earlier error when a retried discard succeeds', async () => {
        publishedWithDraft();
        h.discardDepartmentLegalDraft.mockRejectedValueOnce(new Error('boom'));

        renderContainer();
        await selectDepartment('U25 Suizidprävention');
        await act(async () => {
            await h.card.mock.calls.at(-1)?.[0].onDiscardDraft();
        });
        expect(h.card.mock.calls.at(-1)?.[0].errorMessage).toBe('legal.serverDraft.discardError');
        await act(async () => {
            await h.card.mock.calls.at(-1)?.[0].onDiscardDraft();
        });

        expect(h.card.mock.calls.at(-1)?.[0].errorMessage).toBeUndefined();
    });

    it('keeps Save and Publish busy until the discard has finished', async () => {
        publishedWithDraft();
        let finishDiscard: () => void = () => undefined;
        h.discardDepartmentLegalDraft.mockReturnValue(
            new Promise<void>((resolve) => {
                finishDiscard = resolve;
            }),
        );

        renderContainer();
        await selectDepartment('U25 Suizidprävention');
        let discard: Promise<void> | undefined;
        act(() => {
            discard = h.card.mock.calls.at(-1)?.[0].onDiscardDraft();
        });
        expect(h.card.mock.calls.at(-1)?.[0].saving).toBe(true);
        await act(async () => {
            finishDiscard();
            await discard;
        });

        expect(h.card.mock.calls.at(-1)?.[0].saving).toBe(false);
    });

    it('shows no department draft for a published Fachbereich without one', async () => {
        h.useDepartmentDpp.mockReturnValue({
            data: {
                content: '{"de":"<p>Live</p>"}',
                publicationStatus: 'PUBLISHED',
                hasDraft: false,
                draftSavedAt: null,
            },
            isLoading: false,
            isError: false,
            isSuccess: true,
        });

        renderContainer();
        await selectDepartment('U25 Suizidprävention');

        expect(h.card.mock.calls.at(-1)?.[0].draftSavedAt).toBeUndefined();
    });

    it('offers no department discard on the agency-wide text', () => {
        h.useDepartmentDpp.mockReturnValue({ data: undefined, isLoading: false, isError: false, isSuccess: false });

        renderContainer();

        expect(h.card.mock.calls.at(-1)?.[0].onDiscardDraft).toBeUndefined();
        expect(h.card.mock.calls.at(-1)?.[0].draftSavedAt).toBeUndefined();
    });
});
