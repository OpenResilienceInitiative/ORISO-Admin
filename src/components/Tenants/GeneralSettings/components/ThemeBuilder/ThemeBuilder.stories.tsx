import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ThemeEditorModal } from './index';

/**
 * Farben editor in the shared dialog (`Modal`, 1080 px like the other editor
 * sheets; ORISO-Frontend#2926) with all three seed pickers (dark accent, light
 * accent, error/signal). Alert/warning row intentionally absent (#905).
 * Preset circles under the dark accent and a purpose line per colour (#1374).
 * The two phones are a static mock-up of the chat in the stored and the draft colours (product
 * owner, 11 Dec): no iframe, nothing loaded from the app.
 */
const meta = {
    title: 'Settings/Einstellungen/Erscheinungsbild/ThemeBuilder',
    id: 'organisms-tenants-themebuilder',
    component: ThemeEditorModal,
    parameters: { layout: 'fullscreen' },
    args: {
        open: true,
        initialValues: {
            theming: {
                primaryColor: '#a5000a',
                accent: '#ffe2de',
                signal: '#b1005e',
            },
        },
        storedSeeds: {
            accentDark: '#a5000a',
            accentLight: '#ffe2de',
            signal: '#b1005e',
        },
        locks: { accentDark: false, accentLight: false, signal: false },
        onCancel: () => {},
        onSubmit: () => {},
    },
} satisfies Meta<typeof ThemeEditorModal>;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE_CURRENT = /^(Aktuelle Farbgebung|Current colors)$/;
const PHONE_NEW = /^(Veränderte Farbansicht|Changed color view)$/;
const MOCK_CURRENT =
    /^(Vorschau der Chat-Ansicht mit den aktuellen Farben|Preview of the chat view in the current colours)$/;
const MOCK_NEW =
    /^(Vorschau der Chat-Ansicht mit den geänderten Farben|Preview of the chat view in the changed colours)$/;

const PRESET_NAME = {
    caritasRed: /^(Caritas-Rot|Caritas red)$/,
    blue: /^(Blau|Blue)$/,
    violet: /^(Violett|Violet)$/,
};

const SIGNAL_TOO_CLOSE = /(liegt sehr nah an der Markenfarbe|very close to the brand colour)/;

/** Body of the open modal: antd renders it in a portal outside the story root. */
const modalBody = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body);

/** Both phones draw the chat mock-up in the stored colours; no iframe, each phone has one name. */
export const ThreePickers: Story = {
    play: async ({ canvasElement }) => {
        const doc = canvasElement.ownerDocument;
        const body = within(doc.body);

        // The modal zooms in: wait until the phones are drawn before checking visibility.
        await waitFor(() =>
            expect(body.getByRole('figure', { name: PHONE_CURRENT, description: MOCK_CURRENT })).toBeVisible(),
        );
        await expect(body.getByRole('figure', { name: PHONE_NEW, description: MOCK_NEW })).toBeVisible();
        const mocks = body.getAllByTestId('theme-preview-mock');
        await expect(mocks).toHaveLength(2);
        await Promise.all(
            mocks.map(async (mock) => {
                await expect(mock).toHaveAttribute('aria-hidden', 'true');
                await expect(mock.style.getPropertyValue('--m3-primary')).toBe('#a5000a');
                await expect(mock.style.getPropertyValue('--m3-error')).toBe('#b1005e');
            }),
        );
        await expect(doc.querySelector('iframe')).toBeNull();
    },
};

/** Picking another preset recolours only the "changed" phone, after a short pause. */
export const DraftPhoneFollowsPreset: Story = {
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);

        await userEvent.click(await body.findByRole('radio', { name: PRESET_NAME.blue }));
        const [stored, draft] = body.getAllByTestId('theme-preview-mock');
        await waitFor(() => expect(draft.style.getPropertyValue('--m3-primary')).toBe('#00639b'));
        await expect(stored.style.getPropertyValue('--m3-primary')).toBe('#a5000a');
    },
};

/** Admin in dark mode: the phones still show the app's light chat in the Träger colours. */
export const DarkAdmin: Story = {
    globals: { scheme: 'dark' },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        const [stored] = await body.findAllByTestId('theme-preview-mock');

        await expect(stored.style.getPropertyValue('--m3-surface')).toBe('#fcf9f9');
        await expect(getComputedStyle(stored).backgroundColor).toBe('rgb(252, 249, 249)');
    },
};

/** Untouched Caritas colours: Caritas-Rot is the selected circle and nothing warns. */
export const CaritasDefaults: Story = {
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        const caritasRed = await body.findByRole('radio', { name: PRESET_NAME.caritasRed });

        await expect(caritasRed).toBeChecked();
        await expect(body.getByTestId('preset-status')).toHaveTextContent('#A5000A');
        // The modal zooms in: wait until its text is drawn before checking visibility.
        await waitFor(() =>
            expect(
                body.getByText(/^(Aktive Aktionen und markante Akzente|Active actions and prominent accents)$/),
            ).toBeVisible(),
        );
        await expect(
            body.getByText(/^(Helle Flächen, Chips und Umrandungen|Light surfaces, chips and borders)$/),
        ).toBeVisible();
        await expect(body.getByText(/^(Fehler und Abbrüche|Errors and cancellations)$/)).toBeVisible();
        await expect(body.queryByText(SIGNAL_TOO_CLOSE)).not.toBeInTheDocument();
    },
};

/** A stored preset colour shows as the selected circle; tapping another one takes it over. */
export const PresetSelected: Story = {
    args: {
        initialValues: { theming: { primaryColor: '#00639b', accent: '#d6e6ef', signal: '#b1005e' } },
        storedSeeds: { accentDark: '#00639b', accentLight: '#d6e6ef', signal: '#b1005e' },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);

        await expect(await body.findByRole('radio', { name: PRESET_NAME.blue })).toBeChecked();
        await expect(body.getByTestId('preset-status')).toHaveTextContent(/^(Blau|Blue) · #00639B$/);

        await userEvent.click(body.getByRole('radio', { name: PRESET_NAME.violet }));
        await waitFor(() => expect(body.getByRole('heading', { name: 'HEX #6B4FA0' })).toBeVisible());
        await expect(body.getByRole('radio', { name: PRESET_NAME.violet })).toBeChecked();
    },
};

/** An own colour from the colour field: no circle is selected, the line says „Eigene Farbe“. */
export const CustomColour: Story = {
    args: {
        initialValues: { theming: { primaryColor: '#8c2f39', accent: '#ffe2de', signal: '#b1005e' } },
        storedSeeds: { accentDark: '#8c2f39', accentLight: '#ffe2de', signal: '#b1005e' },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        const radios = await body.findAllByRole('radio');

        radios.forEach((radio) => expect(radio).not.toBeChecked());
        await expect(body.getByTestId('preset-status')).toHaveTextContent(/^(Eigene Farbe|Custom colour) · #8C2F39$/);
        await waitFor(() => expect(body.getByRole('heading', { name: 'HEX #8C2F39' })).toBeVisible());
    },
};

/** A grey error colour fails 4.5 : 1 against the text on it: badge and notice say so. */
export const WeakContrastWarning: Story = {
    args: {
        initialValues: { theming: { primaryColor: '#a5000a', accent: '#ffe2de', signal: '#808080' } },
        storedSeeds: { accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#808080' },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        // The app-wide snackbar region is a (still empty) status too; the notice is the one with text.
        await waitFor(() => expect(body.getAllByRole('status').find((node) => node.textContent?.trim())).toBeVisible());
        // A grey error colour is weak, but not "close to the brand": only the contrast notice shows.
        await expect(body.queryByText(SIGNAL_TOO_CLOSE)).not.toBeInTheDocument();
        await expect(canvasElement.ownerDocument.querySelector('[data-contrast-level="fail"]')).not.toBeNull();
    },
};

export const LockedSeeds: Story = {
    args: {
        locks: { accentDark: true, accentLight: true, signal: true },
    },
    play: async ({ canvasElement }) => {
        const radios = await modalBody(canvasElement).findAllByRole('radio');

        radios.forEach((radio) => expect(radio).toBeDisabled());
    },
};

/** Phone width: the circles wrap under the field and stay tappable. */
export const Phone390: Story = {
    globals: { viewport: { value: 'phone390', isRotated: false } },
    parameters: {
        viewport: {
            options: {
                phone390: { name: 'Phone 390', styles: { width: '390px', height: '844px' }, type: 'mobile' },
            },
        },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        const group = await body.findByRole('radiogroup');

        await expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
        await userEvent.click(body.getByRole('radio', { name: PRESET_NAME.blue }));
        await waitFor(() => expect(body.getByRole('heading', { name: 'HEX #00639B' })).toBeVisible());
    },
};

export const TooPaleWarning: Story = {
    args: {
        initialValues: {
            theming: {
                primaryColor: '#c8c8c8',
                accent: '#ffe2de',
                signal: '#b1005e',
            },
        },
        storedSeeds: {
            accentDark: '#c8c8c8',
            accentLight: '#ffe2de',
            signal: '#b1005e',
        },
    },
};

export const SignalTooCloseWarning: Story = {
    args: {
        initialValues: {
            theming: {
                primaryColor: '#a5000a',
                accent: '#ffe2de',
                signal: '#a6000b',
            },
        },
        storedSeeds: {
            accentDark: '#a5000a',
            accentLight: '#ffe2de',
            signal: '#a6000b',
        },
    },
    play: async ({ canvasElement }) => {
        await waitFor(() => expect(modalBody(canvasElement).getByText(SIGNAL_TOO_CLOSE)).toBeVisible());
    },
};

export const EmptyPreview: Story = {
    args: {
        initialValues: {
            theming: {
                accent: '#ffe2de',
                signal: '#b1005e',
            },
        },
        storedSeeds: {
            accentLight: '#ffe2de',
            signal: '#b1005e',
        },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);

        await waitFor(() =>
            expect(
                body.getAllByText(
                    /^(Wählen Sie eine Hauptfarbe, um die Vorschau zu sehen\.|Pick a main colour to see the preview\.)$/,
                ),
            ).toHaveLength(2),
        );
        await expect(body.queryByTestId('theme-preview-mock')).toBeNull();
    },
};

/**
 * Regression for #906: inside the former 1101–1250 overflow band the preview
 * panel must fit without horizontal scroll (scrollWidth ≤ clientWidth).
 */
export const PreviewFitsOverflowBand: Story = {
    globals: { viewport: { value: 'overflowBand1200', isRotated: false } },
    parameters: {
        viewport: {
            options: {
                overflowBand1200: {
                    name: 'Overflow band 1200',
                    styles: { width: '1200px', height: '800px' },
                },
            },
        },
    },
    play: async ({ canvasElement }) => {
        const doc = canvasElement.ownerDocument;
        const body = within(doc.body);
        const panel = await body.findByRole('region', { name: /^(Colors|Farben)$/ });

        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
    },
};

/**
 * ORISO-Frontend#2926: the standard dialog with Abbrechen before Speichern in its footer; Speichern
 * hands the colours to `onSubmit`.
 */
export const StandardDialogActions: Story = {
    args: { onSubmit: fn(), onCancel: fn() },
    play: async ({ canvasElement, args }) => {
        const body = modalBody(canvasElement);
        const dialog = await body.findByRole('dialog');
        const labels = within(dialog)
            .getAllByRole('button')
            .map((button) => button.textContent?.trim())
            .filter((text) => text && /^(Abbrechen|Cancel|Speichern|Save)$/.test(text));

        await expect(labels).toHaveLength(2);
        await expect(labels[0]).toMatch(/^(Abbrechen|Cancel)$/);
        await userEvent.click(within(dialog).getByRole('button', { name: /^(Speichern|Save)$/ }));
        await waitFor(() => expect(args.onSubmit).toHaveBeenCalledTimes(1));
        await expect(args.onCancel).not.toHaveBeenCalled();
    },
};

const WARMTH_SLIDER = { name: /^(Grautonwärme|Grey warmth)$/ };
const WARMTH_RESET = { name: /^(Wie Plattform|Same as platform)$/ };
// The app's own greys for these values (ORISO-Frontend#2981), see orisoScheme.greyWarmth.test.ts.
const WARM_6_SURFACE = '#fff8f5';
const COOL_2_SURFACE = '#fbf9fa';
const withWarmth = (greyWarmth: number | null) => ({
    initialValues: { theming: { primaryColor: '#a5000a', accent: '#ffe2de', signal: '#b1005e', greyWarmth } },
    storedSeeds: {
        accentDark: '#a5000a',
        accentLight: '#ffe2de',
        signal: '#b1005e',
        ...(greyWarmth === null ? {} : { greyWarmth }),
    },
});

/**
 * Grautonwärme: a Träger with its own warm +6 under a platform at −2. „Wie Plattform“ puts the slider
 * on the platform's value (saved, the server stores „follow the platform“) and the draft phone follows.
 */
export const GreyWarmthOwnValue: Story = {
    args: { ...withWarmth(6), platformGreyWarmth: -2, ownGreyWarmth: 6, onSubmit: fn() },
    play: async ({ canvasElement, args }) => {
        const body = modalBody(canvasElement);
        const slider = await body.findByRole('slider', WARMTH_SLIDER);
        await expect(slider).toHaveAttribute('aria-valuetext', '+6');
        const [, draft] = body.getAllByTestId('theme-preview-mock');
        await expect(draft.style.getPropertyValue('--m3-surface')).toBe(WARM_6_SURFACE);

        await userEvent.click(body.getByRole('button', WARMTH_RESET));
        await expect(slider).toHaveAttribute('aria-valuetext', '\u22122');
        await expect(slider).toHaveFocus();
        await waitFor(() => expect(body.getByText(/^(Folgt der Plattform|Follows the platform)$/)).toBeVisible());
        await waitFor(() => expect(draft.style.getPropertyValue('--m3-surface')).toBe(COOL_2_SURFACE));
        await userEvent.click(body.getByRole('button', { name: /^(Speichern|Save)$/ }));
        await waitFor(() => expect(args.onSubmit).toHaveBeenCalledTimes(1));
        await expect(args.onSubmit).toHaveBeenCalledWith(
            expect.objectContaining({ theming: expect.objectContaining({ greyWarmth: -2 }) }),
            [],
        );
    },
};

/** Nothing set anywhere: the slider rests on neutral 0, says „nicht gesetzt“, and the phone gets no warmth. */
export const GreyWarmthUnset: Story = {
    args: { ...withWarmth(null), ownGreyWarmth: null },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '0');
        await waitFor(() => expect(body.getByText(/^(Nicht gesetzt|Not set)/)).toBeVisible());
        await expect(body.queryByRole('button', WARMTH_RESET)).not.toBeInTheDocument();
        // No warmth: the phones keep today's greys.
        body.getAllByTestId('theme-preview-mock').forEach((mock) =>
            expect(mock.style.getPropertyValue('--m3-surface')).toBe('#fcf9f9'),
        );
    },
};

/** The Träger stores no own value (null) and shows the platform's cool −4; there is nothing to reset. */
export const GreyWarmthFollowsPlatform: Story = {
    args: { ...withWarmth(-4), platformGreyWarmth: -4, ownGreyWarmth: null },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '\u22124');
        await waitFor(() => expect(body.getByText(/^(Folgt der Plattform|Follows the platform)$/)).toBeVisible());
        await expect(body.queryByRole('button', WARMTH_RESET)).not.toBeInTheDocument();
    },
};

/** Locked by the platform (`theming.greyWarmth` read-only): the slider is disabled and offers no reset. */
export const GreyWarmthLocked: Story = {
    args: {
        ...withWarmth(6),
        platformGreyWarmth: -2,
        ownGreyWarmth: 6,
        locks: { accentDark: false, accentLight: false, signal: false, greyWarmth: true },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toBeDisabled();
        await expect(body.queryByRole('button', WARMTH_RESET)).not.toBeInTheDocument();
    },
};

export const GreyWarmthDark: Story = {
    args: { ...withWarmth(6), platformGreyWarmth: -2, ownGreyWarmth: 6 },
    globals: { scheme: 'dark' },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '+6');
        await waitFor(() => expect(body.getByText(/^(Grautonwärme|Grey warmth)$/)).toBeVisible());
        await expect(body.getByRole('button', WARMTH_RESET)).toBeVisible();
    },
};

/**
 * Own +6, but the platform value is unknown (GET /tenant/public/platform gave nothing): neither „Wie
 * Plattform“ nor „Folgt der Plattform“, so a Träger is never reset to another tenant's value.
 */
export const GreyWarmthPlatformUnknown: Story = {
    args: { ...withWarmth(6), ownGreyWarmth: 6 },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '+6');
        await expect(body.queryByRole('button', WARMTH_RESET)).not.toBeInTheDocument();
        await expect(body.queryByText(/^(Folgt der Plattform|Follows the platform)$/)).not.toBeInTheDocument();
        await expect(body.getByTestId('grey-warmth-status')).toHaveAttribute('aria-live', 'polite');
    },
};

/** Both phones at a warm +8: warm paper surfaces, cool lines, as the app will draw them. */
export const GreyWarmthWarmPreview: Story = {
    args: { ...withWarmth(8), platformGreyWarmth: 0, ownGreyWarmth: 8 },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '+8');
        body.getAllByTestId('theme-preview-mock').forEach((mock) => {
            expect(mock.style.getPropertyValue('--m3-surface')).toBe('#fff8f5');
            expect(mock.style.getPropertyValue('--m3-surface-container')).toBe('#ffeadf');
            expect(mock.style.getPropertyValue('--m3-outline-variant')).toBe('#c4c6cd');
        });
    },
};

/** Both phones at a cool −8: blue-grey surfaces, warm lines. */
export const GreyWarmthCoolPreview: Story = {
    args: { ...withWarmth(-8), platformGreyWarmth: 0, ownGreyWarmth: -8 },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await expect(await body.findByRole('slider', WARMTH_SLIDER)).toHaveAttribute('aria-valuetext', '\u22128');
        body.getAllByTestId('theme-preview-mock').forEach((mock) => {
            expect(mock.style.getPropertyValue('--m3-surface')).toBe('#f7f9ff');
            expect(mock.style.getPropertyValue('--m3-surface-container')).toBe('#eaeef6');
            expect(mock.style.getPropertyValue('--m3-outline-variant')).toBe('#d4c3bb');
        });
    },
};

const COLOUR_RESET = { name: /^(Dunkle Akzentfarbe|Dark accent colou?r): (wie Plattform|same as platform)$/i };
const FOLLOWS_PLATFORM = /^(Folgt der Plattform|Follows the platform)$/;
const bluePlatform = { primaryColor: '#2f5f8a', accent: '#cfe5ff', signal: '#ba1a1a' };

/** A Träger with its own colours: „Wie Plattform“ gives one up, and saving names it as following. */
export const OwnColoursResetToPlatform: Story = {
    args: {
        colourInheritance: { platform: bluePlatform, own: { primaryColor: true, accent: true, signal: true } },
        onSubmit: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const body = modalBody(canvasElement);
        await userEvent.click(await body.findByRole('button', COLOUR_RESET));
        const origin = body.getByTestId('colour-origin-primaryColor');
        await waitFor(() => expect(within(origin).getByText(FOLLOWS_PLATFORM)).toBeVisible());
        await expect(origin).toHaveFocus();
        await userEvent.click(body.getByRole('button', { name: /^(Speichern|Save)$/ }));
        await waitFor(() =>
            expect(args.onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ theming: expect.objectContaining({ primaryColor: '#2f5f8a' }) }),
                ['primaryColor'],
            ),
        );
    },
};

/** A Träger without its own colours shows the platform's; there is nothing to reset. */
export const ColoursFollowPlatform: Story = {
    args: {
        initialValues: { theming: bluePlatform },
        storedSeeds: { accentDark: '#2f5f8a', accentLight: '#cfe5ff', signal: '#ba1a1a' },
        colourInheritance: { platform: bluePlatform, own: {} },
    },
    play: async ({ canvasElement }) => {
        const body = modalBody(canvasElement);
        await waitFor(() => expect(body.getAllByText(FOLLOWS_PLATFORM)).toHaveLength(3));
        await expect(body.queryByRole('button', COLOUR_RESET)).not.toBeInTheDocument();
    },
};
