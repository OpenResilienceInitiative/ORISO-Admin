import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, fireEvent, screen, waitFor, within } from 'storybook/test';
import i18n from '../../../i18n';
import { M3Button } from '../../M3Button';
import { TourPreviewDialog } from './TourPreviewDialog';
import { tourPreviewKeys } from './tourPreviews';

type LegalPracticeId = 'legal-template-compare' | 'dpa-signature-practice';

const LegalPracticeStory = ({ id }: { id: LegalPracticeId }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    return (
        <>
            <M3Button variant="tonal" onClick={() => setOpen(true)}>
                {t(tourPreviewKeys(id).buttonKey)}
            </M3Button>
            <TourPreviewDialog id={id} open={open} onClose={() => setOpen(false)} />
        </>
    );
};

const meta = {
    title: 'Components/Product Tour/Legal Practices',
    component: LegalPracticeStory,
    args: { id: 'legal-template-compare' },
    async beforeEach() {
        const previous = i18n.language;
        await i18n.changeLanguage('de');
        return async () => {
            await i18n.changeLanguage(previous);
        };
    },
} satisfies Meta<typeof LegalPracticeStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CompareTemplate: Story = {
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Vergleich üben' }));
        const preview = await screen.findByRole('dialog', { name: /^Impressum mit Vorlage vergleichen/ });
        const toggle = within(preview).getByRole('button', { name: 'Vorlage vergleichen' });
        await waitFor(() => expect(toggle).toBeVisible());
        await userEvent.click(toggle);
        const template = await within(preview).findByRole('complementary', { name: 'Erhaltene Vorlage' });
        await expect(template).toHaveTextContent('kontakt@traeger.example');
        await expect(within(preview).getByText('kontakt@beratung.example')).toBeVisible();
    },
};

const openFullTemplate = async (context: Parameters<NonNullable<Story['play']>>[0]) => {
    await CompareTemplate.play?.(context);
    const template = screen.getByRole('complementary', { name: 'Erhaltene Vorlage' });
    const open = within(template).getByRole('button', { name: 'Vorlage im Vollbild ansehen' });
    await waitFor(() => expect(open).toBeVisible());
    await context.userEvent.click(open);

    const heading = await screen.findByRole('heading', { name: 'Erhaltene Vorlage' });
    const dialog = heading.closest<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('The fullscreen template heading must be inside a dialog');
    await waitFor(() => expect(dialog).toBeVisible());
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    // rc-dialog assigns the same generated title ID to both open dialogs in NODE_ENV=test.
    // Check the fullscreen dialog's own referenced title rather than the first match in the document.
    const labelId = dialog.getAttribute('aria-labelledby');
    const label = labelId && dialog.querySelector(`#${CSS.escape(labelId)}`);
    await expect(label).toHaveTextContent('Erhaltene Vorlage');
    return dialog;
};

export const ReadFullTemplate: Story = {
    play: async (context) => {
        const dialog = await openFullTemplate(context);
        await expect(within(dialog).getByText('kontakt@traeger.example')).toBeVisible();
        await context.userEvent.click(within(dialog).getByRole('button', { name: 'Vollbild schließen' }));
        await waitFor(() => expect(dialog).not.toBeVisible());
        await expect(screen.getByText('kontakt@beratung.example')).toBeVisible();
    },
};

export const EscapeClosesOnlyFullTemplate: Story = {
    play: async (context) => {
        const dialog = await openFullTemplate(context);
        const fullscreen = dialog.closest('.ant-modal-wrap');
        if (!fullscreen) throw new Error('Missing fullscreen modal wrapper');
        const close = within(dialog).getByRole('button', { name: 'Vollbild schließen' });
        close.focus();
        // The nested rc-dialog reads keyCode on the browser's Escape event.
        await fireEvent.keyDown(close, { key: 'Escape', code: 'Escape', keyCode: 27 });
        await waitFor(() => expect(fullscreen).not.toBeVisible());

        const preview = screen.getByRole('dialog', { name: /^Impressum mit Vorlage vergleichen/ });
        await expect(preview).toBeVisible();
        await expect(within(preview).getByRole('complementary', { name: 'Erhaltene Vorlage' })).toBeVisible();
        await fireEvent.keyDown(preview, { key: 'Escape', code: 'Escape', keyCode: 27 });
        await waitFor(() => expect(preview).not.toBeVisible());
    },
};

export const AgreementRenewal: Story = {
    args: { id: 'dpa-signature-practice' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'AVV-Ablauf üben' }));
        const preview = await screen.findByRole('dialog', { name: /^Auftragsverarbeitungsvertrag \(AVV\)/ });
        const open = within(preview).getByRole('button', { name: 'Vertragsunterlagen öffnen' });
        await waitFor(() => expect(open).toBeVisible());
        await expect(within(preview).getByText(/pat@example\.test/)).toBeVisible();
        await userEvent.click(open);
        const sign = within(preview).getByRole('button', { name: 'Probeweise unterschreiben' });
        await expect(sign).toBeDisabled();
        await userEvent.click(within(preview).getByRole('checkbox', { name: /Vertragsunterlagen im Beispiel/ }));
        await userEvent.click(sign);
        await expect(within(preview).getByRole('heading', { name: 'Fassung 1 unterschrieben' })).toHaveFocus();
        await userEvent.click(
            within(preview).getByRole('button', { name: 'Neue Fassung im Beispiel veröffentlichen' }),
        );
        await expect(within(preview).getByRole('status')).toHaveTextContent(/Bis zur Unterschriftsfrist/);
        await expect(within(preview).getByText(/Fassung 1 bleibt unterschrieben/)).toBeVisible();
    },
};

export const AgreementResign: Story = {
    ...AgreementRenewal,
    play: async (context) => {
        await AgreementRenewal.play?.(context);
        await context.userEvent.click(screen.getByRole('button', { name: 'Fristablauf simulieren' }));
        const preview = screen.getByRole('dialog', { name: /^Auftragsverarbeitungsvertrag \(AVV\)/ });
        await expect(within(preview).getByRole('status')).toHaveTextContent(/Laufende Beratungen bleiben zugänglich/);
        await context.userEvent.click(screen.getByRole('button', { name: 'Fassung 2 zur Bestätigung öffnen' }));
        await expect(screen.getByText(/Melden eines Datenschutzvorfalls/)).toBeVisible();
        const sign = screen.getByRole('button', { name: 'Probeweise unterschreiben' });
        await expect(sign).toBeDisabled();
        await context.userEvent.click(screen.getByRole('checkbox', { name: /Vertragsunterlagen im Beispiel/ }));
        await context.userEvent.click(sign);
        await expect(screen.getByRole('heading', { name: 'Fassung 2 unterschrieben' })).toBeVisible();
    },
};
