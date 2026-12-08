import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves in Storybook/Vite
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { DataProcessingAgreementCard } from './index';

const initialContentByLanguage = {
    de: '<p>Auftragsverarbeitungsvertrag (Beispieltext für Storybook).</p>',
    en: '<p>Data processing agreement (example for Storybook).</p>',
};

const meta = {
    title: 'Settings/Einstellungen/Rechtliches/DataProcessingAgreementCard/Editor-Aufschlag',
    id: 'organisms-legal-dpa-editor-layout',
    component: DataProcessingAgreementCard,
    parameters: { layout: 'padded' },
    globals: { scheme: 'dark', contrast: 'standard', seed: 'default' },
    args: {
        initialContentByLanguage,
        languages: ['de', 'en'],
        defaultLanguage: 'de',
        versions: [
            {
                id: '2026-11-24T11:00:00Z',
                label: '24. Nov. 2026 – 12:00',
                content: JSON.stringify(initialContentByLanguage),
            },
        ],
        helpRole: 'platform',
        collapsible: true,
        defaultOpen: true,
        signingDeadlineAt: '2026-12-31T11:00:00Z',
        dpaStatus: 'VALID',
        onPublish: () => undefined,
    },
} satisfies Meta<typeof DataProcessingAgreementCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Vorschlag: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const toolbar = await canvas.findByTestId('m3-toolbar');
        const openLabel = /^(Im Vollbild öffnen|Open in full screen)$/;
        const open = within(toolbar).getByRole('button', { name: openLabel });
        const formats = within(toolbar).getByRole('region', { name: /Format/ });
        await expect(open.getBoundingClientRect().left).toBeGreaterThanOrEqual(formats.getBoundingClientRect().right);

        // The guidance stands inline like the imprint's: no lone (i) that unfolds it (#1724).
        const statusText = /Den Status der Bestätigung für jeden Träger finden Sie in der Seitenleiste/;
        await expect(canvas.queryByRole('button', { name: /^(Hinweis anzeigen|Show hint)$/ })).toBeNull();
        await expect(canvas.getByText(/Neue Träger müssen diese Vertragsunterlagen zuerst bestätigen/)).toBeVisible();
        await expect(canvas.getByText(statusText)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: /^(Hinweis ausblenden|Hide hint)$/ }));
        await expect(canvas.queryByText(statusText)).not.toBeInTheDocument();

        await userEvent.click(open);
        const fullscreen = await within(document.body).findByRole('dialog', {
            name: /Vertragsunterlagen|Auftragsverarbeitungsvertrag/,
        });
        await expect(within(fullscreen).getByTestId('m3-editor-surface')).toHaveTextContent(
            'Beispieltext für Storybook',
        );
        await userEvent.click(
            within(fullscreen)
                .getAllByRole('button', { name: /Vollbild schließen/ })
                .find((button) => button.checkVisibility())!,
        );
        await waitFor(() => expect(canvas.getByRole('button', { name: openLabel })).toHaveFocus());
        await expect(canvas.getByTestId('m3-toolbar')).toContainElement(
            canvas.getByRole('button', { name: openLabel }),
        );
    },
};

export const Mobil: Story = {
    ...Vorschlag,
    globals: { viewport: { value: 'phone', isRotated: false } },
};

/** The tile at rest, dark: hint (i), deadline (clock) and the explanation (?) each with its own glyph (#1724). */
export const Hinweise: Story = {};

/** The same in light. */
export const HinweiseHell: Story = { globals: { scheme: 'light' } };
