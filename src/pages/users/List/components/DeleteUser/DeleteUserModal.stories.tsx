import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18next';
import { delay, http, HttpResponse } from 'msw';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, fn, screen, waitFor, within } from 'storybook/test';
import type { ConsultantDeletionPreview } from '../../../../../types/ConsultantDeletion';
import { deletionPreviewFixture, nobodyEligible } from './fixtures';
import { DeleteUserModal } from '.';

const PREVIEW = '*/service/useradmin/consultants/:id/deletion';
const serve = (preview: ConsultantDeletionPreview) => http.get(PREVIEW, () => HttpResponse.json(preview));

/**
 * ORISO-Frontend#2974: deletes a staff account. A counsellor goes at once, so the dialog first names
 * every self-help circle ("Gesprächskreis") the person leads and what happens to it. The platform
 * setting "Kontolöschung · Beratende" decides what can be chosen.
 */
const meta = {
    component: DeleteUserModal,
    parameters: { layout: 'fullscreen' },
    args: { typeOfUser: 'consultants', deleteUserId: 'consultant-1', onClose: fn() },
    beforeEach: async ({ msw }) => {
        msw.use(serve(deletionPreviewFixture()));
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
} satisfies Meta<typeof DeleteUserModal>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The dialog fades in: wait until it is shown before asserting or reading text. */
const openDialog = async (text: RegExp) => {
    await waitFor(async () => expect(await screen.findByText(text)).toBeVisible(), { timeout: 5000 });
    return within(screen.getByRole('dialog'));
};

/** Default setting: a colleague is proposed for each circle; the admin can choose otherwise. */
export const TakeoverProposed: Story = {
    play: async () => {
        const dialog = await openDialog(/leitet noch Gesprächskreise/);
        await expect(dialog.getByText('Anna Beispiel')).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeEnabled();
    },
};

/** Nobody is proposed, and nothing is deleted before the admin says so for each circle. */
export const NobodyEligible: Story = {
    beforeEach({ msw }) {
        msw.use(serve(nobodyEligible(deletionPreviewFixture())));
    },
    play: async () => {
        const dialog = await openDialog(/leitet noch Gesprächskreise/);
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeDisabled();
    },
};

export const TakeoverRequired: Story = {
    beforeEach({ msw }) {
        msw.use(serve(deletionPreviewFixture({ rule: 'TAKEOVER_REQUIRED' })));
    },
    play: async () => {
        const dialog = await openDialog(/leitet noch Gesprächskreise/);
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeEnabled();
    },
};

/** The account stays until someone in the counselling centre can take the circles over. */
export const TakeoverRequiredNobodyEligible: Story = {
    beforeEach({ msw }) {
        msw.use(serve(nobodyEligible(deletionPreviewFixture({ rule: 'TAKEOVER_REQUIRED' }))));
    },
    play: async () => {
        const dialog = await openDialog(/Nehmen Sie zuerst eine beratende Person/);
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeDisabled();
    },
};

/** Also without a choice, the admin sees which circles go. */
export const AlwaysDelete: Story = {
    beforeEach({ msw }) {
        msw.use(serve(deletionPreviewFixture({ rule: 'ALWAYS_DELETE' })));
    },
    play: async () => {
        const dialog = await openDialog(/werden sie mit dem Konto gelöscht/);
        await expect(dialog.queryByRole('combobox')).toBeNull();
        await expect(dialog.getByText('Trauergruppe am Montag')).toBeVisible();
    },
};

export const NoCircles: Story = {
    beforeEach({ msw }) {
        msw.use(serve(deletionPreviewFixture({ circles: [] })));
    },
    play: async () => {
        await openDialog(/Das Konto wird sofort gelöscht/);
    },
};

/** Archived circles keep their promised date, and the locked account stays until then. */
export const ArchivedCircles: Story = {
    beforeEach({ msw }) {
        msw.use(
            serve(deletionPreviewFixture({ circles: [], archivedCircles: 2, archivedUntil: '2027-01-06T10:00:00' })),
        );
    },
    play: async () => {
        await openDialog(/2 archivierte Gesprächskreise/);
    },
};

export const Loading: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(PREVIEW, () => delay('infinite')));
    },
    play: async () => {
        const dialog = await openDialog(/Gesprächskreise werden geprüft/);
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeDisabled();
    },
};

/** Without the check nothing can be deleted. */
export const CheckFailed: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(PREVIEW, () => new HttpResponse(null, { status: 500 })));
    },
    play: async () => {
        const dialog = await openDialog(/Ohne diese Prüfung wird nichts gelöscht/);
        await expect(dialog.getByRole('button', { name: 'Erneut laden' })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Löschen' })).toBeDisabled();
    },
};

/** Admin accounts, and counsellors on a UserService without the check, keep the 48 hours. */
export const WaitingPeriod: Story = {
    args: { typeOfUser: 'admins' },
    play: async () => {
        await openDialog(/48 Stunden/);
    },
};
