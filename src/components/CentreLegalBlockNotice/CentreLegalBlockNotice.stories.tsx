import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import i18n from '../../i18n';
import { CentreLegalBlockNotice } from '.';

/** The notice on a counselling centre that advice seekers cannot see because its own legal texts are missing. */
const meta = {
    component: CentreLegalBlockNotice,
    beforeEach: async () => {
        await i18n.changeLanguage('de');
    },
} satisfies Meta<typeof CentreLegalBlockNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Blocked: Story = {
    args: {
        centre: { restrictions: ['legal_texts_missing'], missingLegalTexts: ['PRIVACY', 'IMPRINT', 'CONSENT'] },
        onOpenLegalTexts: fn(),
    },
    play: async ({ args, canvas, userEvent }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent(
            'Datenschutzerklärung, Impressum, Einwilligungstext',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Rechtstexte öffnen' }));
        await expect(args.onOpenLegalTexts).toHaveBeenCalledOnce();
    },
};

/** On the legal page itself: no button that leads to where the reader already is. */
export const OnTheLegalPage: Story = {
    args: { centre: { restrictions: ['legal_texts_missing'], missingLegalTexts: ['CONSENT'] } },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

export const SomeTopicsBlocked: Story = {
    args: {
        centre: { restrictions: [], missingLegalTexts: ['IMPRINT'], legallyBlockedTopicIds: [4] },
        onOpenLegalTexts: fn(),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent('Einzelne Themen sind gesperrt');
    },
};

export const Released: Story = {
    args: { centre: { restrictions: [], missingLegalTexts: [], legallyBlockedTopicIds: [] } },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('status')).toBeNull();
    },
};
