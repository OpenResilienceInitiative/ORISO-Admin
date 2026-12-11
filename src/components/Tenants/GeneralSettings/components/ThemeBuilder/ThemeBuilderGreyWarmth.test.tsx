// @vitest-environment oriso-jsdom
/**
 * Grautonwärme in the Farben dialog (TenantService feat/grey-warmth-theming, ORISO-Frontend#2981):
 * the slider starts on the effective value (own, else the platform's, else unset shown as 0), only a
 * changed value is sent, and "Wie Plattform" resets a Träger by sending the platform's value.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ThemeBuilder } from './index';

const state = vi.hoisted(() => ({
    mutate: vi.fn(),
    ownWarmth: undefined as number | null | undefined,
    platformWarmth: undefined as number | null | undefined,
    meta: undefined as Record<string, { readOnly?: boolean }> | undefined,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../../../../appConfig', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../../../appConfig')>()),
    appURL: 'https://theme-preview.test',
}));

vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: {
            theming: {
                primaryColor: '#a5000a',
                accent: '#ffe2de',
                signal: '#b1005e',
                greyWarmth: state.ownWarmth,
            },
        },
        isLoading: false,
        mutate: state.mutate,
    }),
}));

vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({
        data: { id: 99, theming: { primaryColor: '#a5000a', greyWarmth: state.platformWarmth } },
        isLoading: false,
    }),
}));

vi.mock('../../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: { serverSettingsMeta: state.meta } }),
}));

const SLIDER = { name: 'settings.colors.greyWarmth' };
const RESET = { name: 'settings.colors.greyWarmth.reset' };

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
    state.ownWarmth = undefined;
    state.platformWarmth = undefined;
    state.meta = undefined;
});

describe('ThemeBuilder Grautonwärme', () => {
    it('starts on the own value and resets to the platform with "Wie Plattform"', async () => {
        state.ownWarmth = 5;
        state.platformWarmth = 3;
        const slider = await openDialog();
        expect(slider).toHaveValue('5');
        expect(slider).toHaveAttribute('aria-valuetext', '+5');

        await userEvent.click(screen.getByRole('button', RESET));

        expect(slider).toHaveValue('3');
        expect(screen.getByText('settings.colors.greyWarmth.inherited')).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).toMatchObject({ greyWarmth: 3 });
    });

    it('shows an unset value as neutral 0 and sends nothing while untouched', async () => {
        const slider = await openDialog();
        expect(slider).toHaveValue('0');
        expect(screen.getByText('settings.colors.greyWarmth.unset')).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).not.toHaveProperty('greyWarmth');
    });

    it('shows the inherited platform value and does not send it back untouched', async () => {
        state.platformWarmth = -3;
        const slider = await openDialog();
        expect(slider).toHaveValue('-3');
        expect(screen.getByText('settings.colors.greyWarmth.inherited')).toBeInTheDocument();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
        expect(await save()).not.toHaveProperty('greyWarmth');
    });

    it('sends a moved value as the Träger’s own', async () => {
        const slider = await openDialog();
        fireEvent.change(slider, { target: { value: '-7' } });
        expect(screen.queryByText('settings.colors.greyWarmth.unset')).not.toBeInTheDocument();
        expect(await save()).toMatchObject({ greyWarmth: -7 });
    });

    it('offers no reset on the platform tenant', async () => {
        state.ownWarmth = 5;
        state.platformWarmth = 2;
        await openDialog('0');
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
    });

    it('locks the slider when the server marks the warmth read-only', async () => {
        state.ownWarmth = 5;
        state.platformWarmth = 2;
        state.meta = { 'theming.greyWarmth': { readOnly: true } };
        const slider = await openDialog();
        expect(slider).toBeDisabled();
        expect(screen.queryByRole('button', RESET)).not.toBeInTheDocument();
    });
});
