// @vitest-environment oriso-jsdom
/** A Träger without its own logo shows and keeps following the platform's (ORISO-Frontend#968). */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { LogoAndFavicon } from './index';

const PLATFORM_LOGO = 'data:image/png;base64,UExBVEZPUk0=';
const OWN_LOGO = 'data:image/png;base64,T1dO';

const state = vi.hoisted(() => ({
    mutate: vi.fn(),
    own: {} as Record<string, unknown> | undefined,
    platform: null as { theming: Record<string, unknown> } | null,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: { name?: string }) => (options?.name ? `${key} ${options.name}` : key),
    }),
}));
vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: state.own && { id: 5, subdomain: 'traeger-b', theming: state.own },
        isLoading: false,
        mutate: state.mutate,
        refetch: vi.fn(),
    }),
}));
vi.mock('../../../../../hooks/usePlatformBranding.hook', () => ({
    usePublicPlatformBranding: () => ({ data: state.platform, isLoading: false }),
}));
vi.mock('../../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: { multitenancyWithSingleDomainEnabled: false } }),
}));

const RESET = 'settings.images.reset.label organisation.logo';
const edit = () => {
    render(<LogoAndFavicon tenantId="5" />);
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
    state.platform = null;
});

describe('LogoAndFavicon follows the platform', () => {
    it('shows the platform logo as inherited and offers no reset', () => {
        state.platform = { theming: { logo: PLATFORM_LOGO } };
        edit();
        expect(screen.getByRole('img', { name: 'organisation.logo' })).toHaveAttribute('src', PLATFORM_LOGO);
        expect(screen.getByText('settings.images.inherited')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: RESET })).not.toBeInTheDocument();
    });

    it('gives the own logo up and saves it as empty', async () => {
        state.own = { logo: OWN_LOGO };
        state.platform = { theming: { logo: PLATFORM_LOGO } };
        edit();
        expect(screen.getByRole('img', { name: 'organisation.logo' })).toHaveAttribute('src', OWN_LOGO);
        fireEvent.click(screen.getByRole('button', { name: RESET }));
        expect(screen.getByRole('img', { name: 'organisation.logo' })).toHaveAttribute('src', PLATFORM_LOGO);
        expect(screen.getByText('settings.images.inherited')).toHaveAttribute('aria-live', 'polite');
        expect(screen.getByRole('button', { name: 'settings.images.replace organisation.logo' })).toHaveFocus();
        expect(await save()).toEqual({ logo: null });
    });

    it('ignores a file that finishes loading after the reset', async () => {
        state.own = { logo: OWN_LOGO };
        state.platform = { theming: { logo: PLATFORM_LOGO } };
        let finishReading = () => {};
        const read = vi
            .spyOn(FileReader.prototype, 'readAsDataURL')
            .mockImplementation(function hold(this: FileReader) {
                finishReading = () => {
                    Object.defineProperty(this, 'result', { value: 'data:image/png;base64,bmV3' });
                    this.dispatchEvent(new Event('load'));
                };
            });
        edit();
        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [new File(['new'], 'new.png', { type: 'image/png' })] } });
        await waitFor(() => expect(read).toHaveBeenCalled());
        fireEvent.click(screen.getByRole('button', { name: RESET }));
        act(() => finishReading());
        read.mockRestore();
        expect(await save()).toEqual({ logo: null });
    });

    it('stores nothing for an untouched inherited logo', async () => {
        state.platform = { theming: { logo: PLATFORM_LOGO } };
        edit();
        expect(await save()).toEqual({});
    });

    it('offers no editing while the own images are unknown', () => {
        state.own = undefined;
        state.platform = { theming: { logo: PLATFORM_LOGO } };
        render(<LogoAndFavicon tenantId="5" />);
        expect(screen.queryByRole('button', { name: 'edit' })).not.toBeInTheDocument();
        expect(screen.queryByText('settings.images.inherited')).not.toBeInTheDocument();
    });

    it('drops an open draft when the page moves to another Träger', () => {
        state.own = { logo: OWN_LOGO };
        const { rerender } = render(<LogoAndFavicon tenantId="5" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        rerender(<LogoAndFavicon tenantId="6" />);
        expect(screen.queryByRole('button', { name: 'card.edit.save' })).not.toBeInTheDocument();
    });
});
