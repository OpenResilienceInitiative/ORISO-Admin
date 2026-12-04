import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DepartmentDataProtectionCard } from './index';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: unknown) => (typeof options === 'string' ? options : key),
        i18n: { language: 'de' },
    }),
}));

// The M3 shell is heavy; this stub renders what the draft state needs: the help slot (status
// tags), the snackbar slot (draft notice) and the two save actions.
vi.mock('../../../../FormPluginEditor/M3RichTextEditor', () => ({
    M3RichTextEditor: ({
        value,
        onPublish,
        onSaveDraft,
        helpSlot,
        snackbarSlot,
    }: {
        value?: string;
        onPublish?: () => void;
        onSaveDraft?: () => void;
        helpSlot?: React.ReactNode;
        snackbarSlot?: React.ReactNode;
    }) => (
        <div data-testid="editor" data-value={value}>
            {helpSlot}
            {snackbarSlot}
            {onPublish && (
                <button type="button" onClick={onPublish}>
                    legal.m3Editor.publish
                </button>
            )}
            {onSaveDraft && (
                <button type="button" onClick={onSaveDraft}>
                    legal.m3Editor.saveDraft
                </button>
            )}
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
});

/**
 * ORISO-Admin#1724: a Fachbereich draft is stored beside its published text. The card has to say
 * both things at once — the text is live, and what is in the editor is an unpublished draft.
 */
describe('DepartmentDataProtectionCard — pending draft on a published Fachbereich', () => {
    it('keeps the published tag and adds a draft tag and notice while a draft is pending', () => {
        render(
            <DepartmentDataProtectionCard
                publicationStatus="PUBLISHED"
                draftSavedAt="2026-12-04T10:15:30"
                onDiscardDraft={() => undefined}
                initialContentByLanguage={{ de: '<p>Entwurf</p>' }}
                onSave={() => undefined}
            />,
        );

        expect(screen.getByTestId('legal-publication-status')).toHaveTextContent(
            'tenants.legal.departmentDataProtection.status.published',
        );
        expect(screen.getByTestId('legal-draft-status')).toHaveTextContent(
            'tenants.legal.departmentDataProtection.status.draft',
        );
        expect(screen.getByText('legal.draftSnackbar.saved')).toBeInTheDocument();
    });

    it('shows neither the draft tag nor the notice without a pending draft', () => {
        render(<DepartmentDataProtectionCard publicationStatus="PUBLISHED" onSave={() => undefined} />);

        expect(screen.queryByTestId('legal-draft-status')).not.toBeInTheDocument();
        expect(screen.queryByText('legal.draftSnackbar.saved')).not.toBeInTheDocument();
    });

    it('does not add a second draft tag to a Fachbereich that only has a draft', () => {
        render(
            <DepartmentDataProtectionCard
                publicationStatus="DRAFT"
                draftSavedAt="2026-12-04T10:15:30"
                onDiscardDraft={() => undefined}
                onSave={() => undefined}
            />,
        );

        expect(screen.getByTestId('legal-publication-status')).toHaveTextContent(
            'tenants.legal.departmentDataProtection.status.draft',
        );
        expect(screen.queryByTestId('legal-draft-status')).not.toBeInTheDocument();
        expect(screen.getByText('legal.draftSnackbar.saved')).toBeInTheDocument();
    });

    it('discards the draft through the notice', async () => {
        const onDiscardDraft = vi.fn();
        render(
            <DepartmentDataProtectionCard
                publicationStatus="PUBLISHED"
                draftSavedAt="2026-12-04T10:15:30"
                onDiscardDraft={onDiscardDraft}
                onSave={() => undefined}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));
        // Opening the confirmation discards nothing yet.
        expect(onDiscardDraft).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole('button', { name: 'legal.draftSnackbar.confirmDiscard' }));

        expect(onDiscardDraft).toHaveBeenCalledTimes(1);
    });

    it('keeps the draft when the discard confirmation is cancelled', async () => {
        const onDiscardDraft = vi.fn();
        render(
            <DepartmentDataProtectionCard
                publicationStatus="PUBLISHED"
                draftSavedAt="2026-12-04T10:15:30"
                onDiscardDraft={onDiscardDraft}
                onSave={() => undefined}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'legal.draftSnackbar.discard' }));
        await userEvent.click(await screen.findByRole('button', { name: 'legal.draftSnackbar.confirmCancel' }));

        expect(onDiscardDraft).not.toHaveBeenCalled();
        expect(await screen.findByRole('button', { name: 'legal.draftSnackbar.discard' })).toBeInTheDocument();
    });

    it('offers no discard action on a read-only card', () => {
        render(
            <DepartmentDataProtectionCard
                publicationStatus="PUBLISHED"
                draftSavedAt="2026-12-04T10:15:30"
                onDiscardDraft={() => undefined}
                readOnly
                onSave={() => undefined}
            />,
        );

        expect(screen.queryByRole('button', { name: 'legal.draftSnackbar.discard' })).not.toBeInTheDocument();
    });

    it('still saves a draft with publish=false', async () => {
        const onSave = vi.fn();
        render(
            <DepartmentDataProtectionCard
                publicationStatus="PUBLISHED"
                initialContentByLanguage={{ de: '<p>Live</p>' }}
                onSave={onSave}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'legal.m3Editor.saveDraft' }));

        expect(onSave).toHaveBeenCalledWith({ de: '<p>Live</p>' }, false);
    });
});
