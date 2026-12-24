import type { StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { PHONE_390 } from '../../components/DpaLegalForm/dpaStoryText';
import { LoginSurface } from './Login';

/**
 * The public sign-in surface (#594.12–#594.17).
 *
 * It is the reference for "one surface language": the brand stage panel takes
 * the desktop sidebar's own `--admin-stage-surface` token, the page carries the
 * product's single background tone (`--m3-surface-container-high` — the light
 * grey the onboarding completion screen already used), the fields are tonal
 * with it instead of white cut-outs, and the footer menu — Imprint, Privacy and
 * the language entry — sits in the bottom left of the stage panel in its label ink.
 *
 * {@link SideBySide} puts this next to the tenant-admin onboarding page so the
 * shared language is verifiable at a glance rather than by memory.
 */
const meta = {
    title: 'Pages/Login/PublicSurface',
    parameters: { layout: 'fullscreen' },
    render: () => <LoginSurface />,
};

export default meta;

/** Desktop: 40vw dark panel, form column centred in the remaining 60vw. */
export const Desktop: StoryObj = {};

// A mark in the default brand red, i.e. the colour of the stage itself.
const BRAND_RED_LOGO = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><circle cx="60" cy="60" r="44" fill="#a5000a"/><rect x="124" y="46" width="100" height="28" rx="6" fill="#a5000a"/></svg>',
)}`;

/** A logo in the platform colour stays readable, because it sits on a white plate. */
export const LogoInBrandColour: StoryObj = {
    render: () => <LoginSurface logo={BRAND_RED_LOGO} />,
    play: async ({ canvas }) => {
        const plate = canvas.getByRole('img', { name: 'Logo' }).parentElement as HTMLElement;
        await expect(getComputedStyle(plate).backgroundColor).toBe('rgb(255, 255, 255)');
        // The plate closes around the mark: 12px of white above and below it.
        const mark = canvas.getByRole('img', { name: 'Logo' });
        await waitFor(() => expect(mark.getBoundingClientRect().height).toBeGreaterThan(0));
        await expect(plate.offsetHeight - mark.getBoundingClientRect().height).toBe(24);
    },
};

/** 390x844: the stage settles off-canvas, the footer menu returns in flow. */
export const Mobile: StoryObj = {
    parameters: { layout: 'fullscreen', ...PHONE_390.parameters },
    globals: PHONE_390.globals,
};

const COMPARED = [
    { title: 'Login', id: 'pages-login-publicsurface--desktop' },
    { title: 'Tenant-admin onboarding', id: 'pages-tenantonboarding-publicpage--desktop' },
];

/**
 * The acceptance check for #594: login and onboarding side by side, each in a
 * 1512x900 frame scaled to half size. Same panel colour, same page tone, same
 * footer menu, same column centring — if one of them drifts it is visible here
 * without switching stories.
 */
export const SideBySide: StoryObj = {
    parameters: { layout: 'fullscreen' },
    render: () => (
        <div style={{ display: 'flex', gap: 16, padding: 16, alignItems: 'flex-start' }}>
            {COMPARED.map(({ title, id }) => (
                <figure key={id} style={{ margin: 0 }}>
                    <figcaption style={{ font: '600 13px/20px Inter, sans-serif', paddingBottom: 8 }}>
                        {title}
                    </figcaption>
                    <div style={{ width: 756, height: 450, overflow: 'hidden' }}>
                        <iframe
                            title={title}
                            src={`/iframe.html?id=${id}&viewMode=story`}
                            width={1512}
                            height={900}
                            style={{ border: 0, transform: 'scale(0.5)', transformOrigin: 'top left' }}
                        />
                    </div>
                </figure>
            ))}
        </div>
    ),
};
