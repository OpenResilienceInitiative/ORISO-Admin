// @vitest-environment oriso-jsdom
/**
 * A Träger follows the platform's colours until it sets its own, and can go back (ORISO-Frontend#968).
 * Following is stored as an empty value, so an untouched inherited colour must never be sent.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ThemeBuilder } from './index';

const PLATFORM = { primaryColor: '#2f5f8a', accent: '#cfe5ff', signal: '#b1005e' };
const OWN = { primaryColor: '#a5000a', accent: '#ffe2de', signal: '#ba1a1a' };

const state = vi.hoisted(() => ({
    mutate: vi.fn(),
    own: {} as Record<string, unknown>,
    subdomain: 'traeger-b' as string | undefined,
    platform: null as { theming: Record<string, unknown> } | null,
    settings: { multitenancyWithSingleDomainEnabled: false } as Record<string, unknown>,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: { name?: string }) => (options?.name ? `${key} ${options.name}` : key),
    }),
}));
vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: { id: 5, subdomain: state.subdomain, theming: state.own },
        isLoading: false,
        mutate: state.mutate,
        refetch: vi.fn(),
    }),
}));
// The current domain's tenant is another Träger: its colours must never show up.
vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({ data: { id: 77, theming: { primaryColor: '#7a1fa2' } }, isLoading: false }),
}));
vi.mock('../../../../../hooks/usePlatformBranding.hook', () => ({
    usePublicPlatformBranding: () => ({ data: state.platform, isLoading: false }),
}));
vi.mock('../../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: state.settings }),
}));

const RESET = 'settings.colors.reset.label theme.builder.accentDarkColor';
const FOLLOWS = 'settings.colors.inherited';

const openDialog = (tenantId = '5') => {
    render(<ThemeBuilder tenantId={tenantId} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit' }));
};
const save = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));
    await waitFor(() => expect(state.mutate).toHaveBeenCalledTimes(1));
    return state.mutate.mock.calls[0][0].theming as Record<string, unknown>;
};

afterEach(() => {
    state.mutate.mockReset();
    state.own = {};
    state.subdomain = 'traeger-b';
    state.platform = null;
    state.settings = { multitenancyWithSingleDomainEnabled: false };
});

describe('ThemeBuilder colours follow the platform', () => {
    it('shows the platform colours for a Träger without its own and stores nothing on save', async () => {
        state.platform = { theming: PLATFORM };
        openDialog();
        expect(screen.getAllByText(FOLLOWS)).toHaveLength(3);
        expect(screen.queryByRole('button', { name: RESET })).not.toBeInTheDocument();
        expect(await save()).toEqual({});
    });

    it('gives one own colour back to the platform and leaves the others alone', async () => {
        state.own = OWN;
        state.platform = { theming: PLATFORM };
        openDialog();
        fireEvent.click(screen.getByRole('button', { name: RESET }));
        expect(await screen.findByText(FOLLOWS)).toBeInTheDocument();
        expect(await save()).toEqual({ primaryColor: null });
    });

    it('also frees a colour that was stored although it equals the platform’s', async () => {
        state.own = PLATFORM;
        state.platform = { theming: PLATFORM };
        openDialog();
        fireEvent.click(screen.getByRole('button', { name: RESET }));
        expect(await save()).toMatchObject({ primaryColor: null });
    });

    it('does not store the built-in default when neither Träger nor platform has a colour', async () => {
        state.platform = { theming: {} };
        openDialog();
        expect(screen.queryByText(FOLLOWS)).not.toBeInTheDocument();
        expect(await save()).toEqual({});
    });

    it.each([
        ['the platform itself', '0', { multitenancyWithSingleDomainEnabled: false }, 'traeger-b'],
        ['a Träger while the settings are unknown', '5', {}, 'traeger-b'],
        [
            'the main Träger the platform takes its colours from',
            '5',
            { multitenancyWithSingleDomainEnabled: true, mainTenantSubdomainForSingleDomainMultitenancy: 'traeger-b' },
            'traeger-b',
        ],
        ['a Träger that may be the main one', '5', { multitenancyWithSingleDomainEnabled: true }, undefined],
    ])('offers no reset on %s', (_case, tenantId, settings, subdomain) => {
        state.own = OWN;
        state.platform = { theming: PLATFORM };
        state.settings = settings;
        state.subdomain = subdomain;
        openDialog(tenantId);
        expect(screen.queryByRole('button', { name: RESET })).not.toBeInTheDocument();
    });

    // TenantService blanks the subdomain of every Träger but the main one on a single domain.
    it.each(['', undefined])('offers the reset to a single-domain Träger with subdomain %j', (subdomain) => {
        state.own = OWN;
        state.platform = { theming: PLATFORM };
        state.settings = {
            multitenancyWithSingleDomainEnabled: true,
            mainTenantSubdomainForSingleDomainMultitenancy: 'traeger-a',
        };
        state.subdomain = subdomain;
        openDialog();
        expect(screen.getByRole('button', { name: RESET })).toBeInTheDocument();
    });

    it('never shows the colours of this domain’s Träger as the platform’s own', () => {
        state.platform = { theming: PLATFORM };
        render(<ThemeBuilder tenantId="0" />);
        expect(screen.queryByText('#7A1FA2')).not.toBeInTheDocument();
    });

    it('lets a Träger save other colours while it follows a platform colour that is too dark', async () => {
        state.own = { signal: OWN.signal };
        state.platform = { theming: { ...PLATFORM, primaryColor: '#000000' } };
        openDialog();
        fireEvent.click(screen.getByRole('button', { name: 'settings.colors.reset.label theme.builder.signalColor' }));
        expect(await save()).toEqual({ signal: null });
    });

    const DARK = { theming: { ...PLATFORM, primaryColor: '#000000' } };
    const changeSignalAndSave = () => {
        fireEvent.click(screen.getByRole('button', { name: 'theme.builder.signalColor' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'colorSelector.hexInput' }), {
            target: { value: '#00639b' },
        });
        return save();
    };

    it('does not block a save when the platform replaces its dark colour while the dialog is open', async () => {
        state.platform = DARK;
        const { rerender } = render(<ThemeBuilder tenantId="5" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        state.platform = { theming: PLATFORM };
        rerender(<ThemeBuilder tenantId="5" />);
        expect(await changeSignalAndSave()).toEqual({ signal: '#00639b' });
    });

    it('does not block the main Träger over a dark colour it only inherits', async () => {
        state.platform = DARK;
        state.settings = {
            multitenancyWithSingleDomainEnabled: true,
            mainTenantSubdomainForSingleDomainMultitenancy: 'traeger-b',
        };
        openDialog();
        expect(await changeSignalAndSave()).toEqual({ signal: '#00639b' });
    });

    it('stores a reset even if the platform colour changes before the save', async () => {
        state.own = OWN;
        state.platform = { theming: PLATFORM };
        const { rerender } = render(<ThemeBuilder tenantId="5" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByRole('button', { name: RESET }));
        state.platform = { theming: { ...PLATFORM, primaryColor: '#00639b' } };
        rerender(<ThemeBuilder tenantId="5" />);
        expect(await save()).toEqual({ primaryColor: null });
    });
});
