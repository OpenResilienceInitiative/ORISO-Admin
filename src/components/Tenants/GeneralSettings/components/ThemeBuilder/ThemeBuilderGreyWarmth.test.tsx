// @vitest-environment oriso-jsdom
/**
 * Grautonwärme in the Farben dialog (TenantService feat/grey-warmth-theming, ORISO-Frontend#2981).
 *
 * - The start value is the Träger's own stored value (tenantadmin read), else the platform's
 *   (GET /tenant/public/platform), else unset shown as 0.
 * - Only a moved or reset value is sent.
 * - "Wie Plattform" and "Folgt der Plattform" rely on the real platform value and the raw stored
 *   value only: never on the current domain's tenant (a super admin on Träger A editing Träger B).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ThemeBuilder } from './index';

type Read = { theming: Record<string, unknown> } | undefined;

const state = vi.hoisted(() => ({
    mutate: vi.fn(),
    /** GET /tenantadmin/{id}: raw stored values; undefined = not readable. */
    own: undefined as Read,
    /** The appearance form data (may be the effective public read of the signed-in tenant). */
    form: undefined as Read,
    /** usePublicTenantData(): the CURRENT DOMAIN's tenant, not necessarily the edited one. */
    domain: { id: 77, theming: {} } as { id: number; theming: Record<string, unknown> },
    /** GET /tenant/public/platform; null = no answer. */
    platform: null as { id: number; theming: Record<string, unknown> } | null,
    meta: undefined as Record<string, { readOnly?: boolean }> | undefined,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../../../../appConfig', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../../../appConfig')>()),
    appURL: 'https://theme-preview.test',
}));

const COLOURS = { primaryColor: '#a5000a', accent: '#ffe2de', signal: '#b1005e' };

vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: (_id: string, options?: { ownOverrides?: boolean }) => ({
        data: options?.ownOverrides ? state.own : state.form ?? state.own,
        isLoading: false,
        isError: options?.ownOverrides ? state.own === undefined : false,
        mutate: state.mutate,
    }),
}));

vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({ data: state.domain, isLoading: false }),
}));

vi.mock('../../../../../hooks/usePlatformBranding.hook', () => ({
    usePublicPlatformBranding: () => ({ data: state.platform, isFetched: true, isLoading: false }),
}));

vi.mock('../../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: { serverSettingsMeta: state.meta } }),
}));

const SLIDER = { name: 'settings.colors.greyWarmth' };
const RESET = { name: 'settings.colors.greyWarmth.reset' };
const FOLLOWS = 'settings.colors.greyWarmth.inherited';

const ownWarmth = (greyWarmth: number | null) => {
    state.own = { theming: { ...COLOURS, greyWarmth } };
};
const platformWarmth = (greyWarmth?: number) => {
    state.platform = { id: 0, theming: greyWarmth === undefined ? {} : { greyWarmth } };
};

const openDialog = async (tenantId = '1') => {
    render(<ThemeBuilder tenantId={tenantId} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit' }));
    return screen.findByRole('slider', SLIDER);
};

const save = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));
    await waitFor(() => expect(state.mutate).toHaveBeenCalledTimes(1));
    return state.mutate.mock.calls[0][0].theming as Record<string, unknown>;
};

afterEach(() => {
    state.mutate.mockReset();
    state.own = undefined;
    state.form = undefined;
    state.domain = { id: 77, theming: {} };
    state.platform = null;
    state.meta = undefined;
});

describe('ThemeBuilder Grautonwärme', () => {
    it('starts on the own value and resets to the platform with "Wie Plattform"', async () => {
        ownWarmth(5);
        platformWarmth(3);
        const slider = await openDialog();
        expect(slider).toHaveValue('5');
        expect(slider).toHaveAttribute('aria-valuetext', '+5');
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', RESET));

        expect(slider).toHaveValue('3');
        expect(slider).toHaveFocus();
        expect(screen.getByText(FOLLOWS)).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).toMatchObject({ greyWarmth: 3 });
    });

    it('shows an unset value as neutral 0 and sends nothing while untouched', async () => {
        ownWarmth(null);
        platformWarmth();
        const slider = await openDialog();
        expect(slider).toHaveValue('0');
        expect(screen.getByText('settings.colors.greyWarmth.unset')).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).not.toHaveProperty('greyWarmth');
    });

    it('shows the inherited platform value and does not send it back untouched', async () => {
        ownWarmth(null);
        platformWarmth(-3);
        const slider = await openDialog();
        expect(slider).toHaveValue('-3');
        expect(screen.getByText(FOLLOWS)).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).not.toHaveProperty('greyWarmth');
    });

    it('sends a moved value as the Träger’s own and offers the way back', async () => {
        ownWarmth(null);
        platformWarmth(-3);
        const slider = await openDialog();
        fireEvent.change(slider, { target: { value: '-7' } });
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
        expect(screen.getByRole('button', RESET)).toBeInTheDocument();
        expect(await save()).toMatchObject({ greyWarmth: -7 });
    });

    // TenantService 9f2668f: an own value equal to the platform's stays the Träger's own.
    it('treats an own value equal to the platform as own: no hint, no reset', async () => {
        ownWarmth(3);
        platformWarmth(3);
        const slider = await openDialog();
        expect(slider).toHaveValue('3');
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
    });

    it('offers no reset on the platform tenant', async () => {
        ownWarmth(5);
        platformWarmth(2);
        await openDialog('0');
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
    });

    it('locks the slider when the server marks the warmth read-only', async () => {
        ownWarmth(5);
        platformWarmth(2);
        state.meta = { 'theming.greyWarmth': { readOnly: true } };
        const slider = await openDialog();
        expect(slider).toBeDisabled();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
    });

    it('keeps the hint region mounted, empty while there is nothing to say', async () => {
        ownWarmth(5);
        platformWarmth(3);
        await openDialog();
        const status = screen.getByTestId('grey-warmth-status');
        expect(status).toHaveAttribute('aria-live', 'polite');
        expect(status).toHaveTextContent('');
    });
});

describe('ThemeBuilder Grautonwärme: super admin on Träger A editing Träger B', () => {
    it('resets B to the platform value, never to A’s', async () => {
        state.domain = { id: 77, theming: { ...COLOURS, greyWarmth: 7 } };
        ownWarmth(5);
        platformWarmth(3);
        await openDialog('1');
        await userEvent.click(screen.getByRole('button', RESET));
        expect(screen.getByRole('slider', SLIDER)).toHaveValue('3');
        expect(await save()).toMatchObject({ greyWarmth: 3 });
    });

    it('starts an inheriting B on the platform value, not on A’s', async () => {
        state.domain = { id: 77, theming: { ...COLOURS, greyWarmth: 7 } };
        ownWarmth(null);
        platformWarmth(3);
        const slider = await openDialog('1');
        expect(slider).toHaveValue('3');
        expect(screen.getByText(FOLLOWS)).toBeInTheDocument();
        expect(await save()).not.toHaveProperty('greyWarmth');
    });

    it('offers neither reset nor platform hint when the platform value is unknown', async () => {
        state.domain = { id: 77, theming: { ...COLOURS, greyWarmth: 7 } };
        ownWarmth(5);
        state.platform = null;
        const slider = await openDialog('1');
        expect(slider).toHaveValue('5');
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
    });

    it('offers neither when B’s own stored value is unknown', async () => {
        state.domain = { id: 77, theming: { ...COLOURS, greyWarmth: 7 } };
        state.own = undefined;
        state.form = { theming: { ...COLOURS, greyWarmth: 5 } };
        platformWarmth(3);
        const slider = await openDialog('1');
        expect(slider).toHaveValue('5');
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
    });
});
