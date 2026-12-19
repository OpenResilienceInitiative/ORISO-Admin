import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen } from 'storybook/test';
import { TranslateOnPublishModal } from './index';

const meta = {
    title: 'Settings/Einstellungen/Rechtliches/TranslateOnPublishModal',
    id: 'organisms-legal-translateonpublishmodal',
    component: TranslateOnPublishModal,
    parameters: { layout: 'fullscreen' },
    args: {
        open: true,
        sourceLanguage: 'de',
        targetLanguages: ['en', 'fr', 'uk'],
        onConfirm: () => undefined,
        onSkip: () => undefined,
        onCancel: () => undefined,
    },
} satisfies Meta<typeof TranslateOnPublishModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Translating: Story = {
    args: { translating: true },
};

export const KeyInvalidError: Story = {
    args: { errorKey: 'legal.translation.error.keyInvalid' },
};

export const NotConfiguredError: Story = {
    args: { errorKey: 'legal.translation.error.notConfigured' },
};

/** Some languages failed or came back empty (#1721): nothing was published, they are named, retry stays possible. */
export const FailedLanguagesError: Story = {
    args: {
        targetLanguages: ['en', 'ru', 'ti', 'tr', 'fr', 'uk'],
        errorKey: 'legal.translation.error.incomplete',
        failedLanguages: ['ti', 'uk'],
    },
    // The dialog and its pop-up render in a portal outside the story canvas.
    play: async () => {
        await expect(await screen.findByText(/Not translated|Nicht übersetzt/)).toBeInTheDocument();
        await expect(
            screen.getByRole('button', { name: /Translate & publish|Übersetzen & veröffentlichen/ }),
        ).toBeEnabled();
        await expect(
            screen.getByRole('button', { name: /Publish without translation|Ohne Übersetzung veröffentlichen/ }),
        ).toBeEnabled();
    },
};
