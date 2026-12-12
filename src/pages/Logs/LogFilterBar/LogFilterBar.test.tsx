import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { EMPTY_LOG_FILTERS } from '../common/logFilters';
import type { LogScope } from '../common/LogScopeContext';
import { LogFilterBar } from '.';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key) }),
}));

// The one-row layout; the fold is covered by the stories, which measure a real container.
vi.mock('../../../hooks/useMeasuredListLayout', () => ({ useMeasuredListLayout: () => 'wide' }));

const mocks = vi.hoisted(() => ({ agencyQueries: [] as Array<{ enabled?: boolean }> }));

vi.mock('../../../hooks/useTenantsData', () => ({
    useTenantsData: () => ({ isLoading: false, data: { data: [{ id: 7, name: 'Diakonie Shelbyville' }] } }),
}));
vi.mock('../../../hooks/useAgencysData', () => ({
    useAgenciesData: (options: { enabled?: boolean }) => {
        mocks.agencyQueries.push(options);
        return { isLoading: false, data: { data: [{ id: 12, name: 'Suchtberatung Springfield', tenantId: 3 }] } };
    },
}));

const renderBar = (scope: LogScope, filters = EMPTY_LOG_FILTERS) => {
    const onChange = vi.fn();
    render(<LogFilterBar filters={filters} onChange={onChange} onReset={vi.fn()} typeOptions={[]} scope={scope} />);
    return { onChange };
};

describe('LogFilterBar', () => {
    beforeEach(() => {
        mocks.agencyQueries.length = 0;
    });

    // Chrome (de-DE) reports every partial year while the admin types: 0002-…, 0020-…, 0202-…, 2026-….
    it('commits a typed date once, when the day is complete, and keeps the partial input meanwhile', () => {
        const { onChange } = renderBar({ kind: 'platform', agencyPicker: true });
        const from = screen.getByLabelText('logs.filters.from');
        ['0002-12-15', '0020-12-15', '0202-12-15'].forEach((value) => fireEvent.change(from, { target: { value } }));
        expect(onChange).not.toHaveBeenCalled();
        expect(from).toHaveValue('0202-12-15');

        fireEvent.change(from, { target: { value: '2026-12-15' } });
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith({ from: '2026-12-15' });
    });

    it('drops an incomplete date on leaving the field and clears the filter when emptied', () => {
        const { onChange } = renderBar(
            { kind: 'platform', agencyPicker: true },
            { ...EMPTY_LOG_FILTERS, to: '2026-12-11' },
        );
        const to = screen.getByLabelText('logs.filters.to');
        fireEvent.change(to, { target: { value: '0202-12-11' } });
        fireEvent.blur(to);
        expect(to).toHaveValue('2026-12-11');
        fireEvent.change(to, { target: { value: '' } });
        expect(onChange).toHaveBeenCalledWith({ to: '' });
    });

    // GET /agencyadmin/agencies answers 403 without Agency.read, and that 403 leaves for the access-denied page.
    it('neither shows nor loads the Beratungsstelle picker for an admin who may not list Beratungsstellen', () => {
        renderBar({ kind: 'traeger', tenantId: 3, tenantName: 'Caritas Springfield', agencyPicker: false });
        expect(screen.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
        expect(mocks.agencyQueries.every((options) => options.enabled === false)).toBe(true);
    });

    it('shows the Träger of a Träger admin locked, by name', () => {
        renderBar({ kind: 'traeger', tenantId: 3, tenantName: 'Caritas Springfield', agencyPicker: true });
        expect(screen.getByTestId('log-filter-tenant-locked')).toHaveTextContent('Caritas Springfield');
        // The name only, never the internal Träger ID.
        expect(screen.getByTestId('log-filter-tenant-locked')).not.toHaveTextContent(/\d/);
        expect(screen.queryByRole('combobox', { name: 'Träger' })).toBeNull();
        expect(screen.getByRole('combobox', { name: 'Beratungsstelle' })).toBeInTheDocument();
    });

    it('names a Träger chosen through a link from the Träger list, not by its ID', () => {
        renderBar({ kind: 'platform', agencyPicker: true }, { ...EMPTY_LOG_FILTERS, tenantId: 7 });
        expect(screen.getByRole('combobox', { name: 'Träger' })).toHaveValue('Diakonie Shelbyville');
    });

    // ORISO-Admin#1771 review: a Von after Bis used to be written to the URL, where Bis was then dropped silently.
    it('does not apply a Von after Bis or a Bis before Von, keeps the applied dates and says why', () => {
        const { onChange } = renderBar(
            { kind: 'platform', agencyPicker: true },
            { ...EMPTY_LOG_FILTERS, from: '2026-12-01', to: '2026-12-11' },
        );
        fireEvent.change(screen.getByLabelText('logs.filters.from'), { target: { value: '2026-12-15' } });
        fireEvent.change(screen.getByLabelText('logs.filters.to'), { target: { value: '2026-11-30' } });
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByText('logs.filters.fromAfterTo')).toBeInTheDocument();
        expect(screen.getByText('logs.filters.toBeforeFrom')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('logs.filters.from'), { target: { value: '2026-12-11' } });
        expect(onChange).toHaveBeenCalledWith({ from: '2026-12-11' });
        expect(screen.queryByText('logs.filters.fromAfterTo')).toBeNull();
        fireEvent.change(screen.getByLabelText('logs.filters.to'), { target: { value: '' } });
        expect(onChange).toHaveBeenCalledWith({ to: '' });
    });

    // A link can name a Träger or Beratungsstelle the lists do not (or not yet) contain.
    it('labels a linked Träger or Beratungsstelle without a known name instead of showing its ID', () => {
        renderBar({ kind: 'platform', agencyPicker: true }, { ...EMPTY_LOG_FILTERS, tenantId: 99, agencyId: 98 });
        expect(screen.getByRole('combobox', { name: 'Träger' })).toHaveValue('logs.filters.optionUnknown');
        expect(screen.getByRole('combobox', { name: 'Beratungsstelle' })).toHaveValue('logs.filters.optionUnknown');
    });

    // The Konfiguration tab (ORISO-Admin#1368): global settings have no Träger, Beratungsstelle or type.
    describe('on a log of global settings', () => {
        const SETTINGS = [
            { value: 'deletion.chatType.MAIL.readWindow', label: 'Mail Beratung: Lesefrist nach Löschung' },
            { value: 'deletion.deletedAdviceSeekerNotice', label: 'Hinweis entfernen nach' },
        ];
        const renderSettingsBar = (filters = EMPTY_LOG_FILTERS) => {
            const onChange = vi.fn();
            const onReset = vi.fn();
            render(
                <LogFilterBar
                    filters={filters}
                    onChange={onChange}
                    onReset={onReset}
                    typeOptions={[]}
                    settingOptions={SETTINGS}
                    tenantFilter={false}
                    agencyFilter={false}
                    scope={{ kind: 'agency', agencyPicker: true }}
                />,
            );
            return { onChange, onReset };
        };

        it('offers Von, Bis and the setting, and neither a Träger, a Beratungsstelle nor a type', () => {
            renderSettingsBar();
            expect(screen.getByRole('combobox', { name: 'logs.filters.setting' })).toBeInTheDocument();
            expect(screen.queryByTestId('log-filter-tenant-locked')).toBeNull();
            expect(screen.queryByRole('combobox', { name: 'Träger' })).toBeNull();
            expect(screen.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
            expect(screen.queryByRole('combobox', { name: 'logs.filters.type' })).toBeNull();
            expect(mocks.agencyQueries.every((options) => options.enabled === false)).toBe(true);
        });

        it('shows the setting of a deep link by name, counts it, and resets it', () => {
            const { onReset } = renderSettingsBar({
                ...EMPTY_LOG_FILTERS,
                settingKey: 'deletion.chatType.MAIL.readWindow',
            });
            expect(screen.getByTitle('Mail Beratung: Lesefrist nach Löschung')).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: 'logs.filters.clear' }));
            expect(onReset).toHaveBeenCalledTimes(1);
        });

        it('names a linked setting the Admin has no text for, never as a blank', () => {
            renderSettingsBar({ ...EMPTY_LOG_FILTERS, settingKey: 'sessionPolicy.asker' });
            expect(screen.getByTitle('logs.values.unknownCode')).toBeInTheDocument();
        });
    });
});
