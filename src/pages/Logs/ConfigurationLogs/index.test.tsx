import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { ConfigurationLogsPage } from './index';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) => {
            const values = Object.entries(options ?? {})
                .filter(([name]) => name !== 'defaultValue')
                .map(([name, value]) => `${name}=${String(value)}`);
            return values.length ? `${key}(${values.join(',')})` : key;
        },
        i18n: { language: 'de' },
    }),
}));

const mocks = vi.hoisted(() => ({
    calls: [] as Array<Record<string, unknown>>,
    barProps: [] as Array<Record<string, unknown>>,
}));

// This page test is about the wiring; the bar has its own tests and stories.
vi.mock('../LogFilterBar', () => ({
    LogFilterBar: (props: Record<string, unknown>) => {
        mocks.barProps.push(props);
        return null;
    },
}));

vi.mock('../../../hooks/useConfigurationLogsData', () => ({
    useConfigurationLogsData: (args: Record<string, unknown>) => {
        mocks.calls.push(args);
        return {
            isLoading: false,
            isError: false,
            error: null,
            refetch: vi.fn(),
            data: {
                total: 1,
                entries: [
                    {
                        id: 4,
                        changedAt: '2026-12-11T10:15:00Z',
                        settingKey: 'deletion.chatType.MAIL.readWindow',
                        settingGroup: 'DELETION',
                        changedBy: { displayName: 'Abe Simpson', role: 'PLATFORM_ADMIN' },
                        oldValue: 'P14D',
                        newValue: 'P30D',
                        appliesTo: 'NEW_ADVICE_SEEKERS',
                        preset: 'KDG_DEFAULTS',
                    },
                ],
            },
        };
    },
}));

const open = (entry = '/admin/logs/configuration') =>
    render(
        <MemoryRouter initialEntries={[entry]}>
            <ConfigurationLogsPage />
        </MemoryRouter>,
    );

describe('ConfigurationLogsPage', () => {
    beforeEach(() => {
        mocks.calls.length = 0;
        mocks.barProps.length = 0;
    });

    // The Löschen card links its "Gilt seit …" here (ORISO-Admin#1772).
    it('loads the setting of a deep link from the Löschen card, and ignores a Träger in the link', () => {
        open('/admin/logs/configuration?settingKey=deletion.chatType.MAIL.readWindow&tenantId=7&from=2026-12-01');
        expect(mocks.calls[0]).toEqual({
            page: 1,
            perPage: 20,
            filters: {
                from: '2026-12-01',
                to: '',
                tenantId: null,
                agencyId: null,
                types: [],
                settingKey: 'deletion.chatType.MAIL.readWindow',
            },
        });
    });

    it('offers the known settings and neither a Träger nor a Beratungsstelle filter', () => {
        open();
        const props = mocks.barProps.at(-1) ?? {};
        expect(props.tenantFilter).toBe(false);
        expect(props.agencyFilter).toBe(false);
        expect(props.typeOptions).toEqual([]);
        expect((props.settingOptions as Array<{ value: string }>).map((option) => option.value)).toEqual([
            'deletion.chatType.MAIL.readWindow',
            'deletion.chatType.MAIL.retention',
            'deletion.chatType.LIVE_CHAT.retention',
            'deletion.chatType.GROUP_CHAT.readWindow',
            'deletion.chatType.GROUP_CHAT.retention',
            'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
            'deletion.deletedAdviceSeekerNotice',
        ]);
    });

    it('names the columns after what a setting is and shows who changed what, by name', () => {
        open();
        const table = screen.getByRole('table', { name: 'logs.configuration.title' });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map((cell) => cell.textContent),
        ).toEqual([
            'logs.columns.time',
            'logs.configuration.columns.area',
            'logs.configuration.columns.setting',
            'logs.columns.actor',
            'logs.configuration.columns.appliesTo',
            'logs.columns.change',
        ]);
        expect(within(table).getByText('Abe Simpson')).toBeInTheDocument();
        expect(within(table).getByText('logs.configuration.preset.KDG_DEFAULTS')).toBeInTheDocument();
        expect(screen.queryByTestId('log-scope-hint')).toBeNull();
    });
});
