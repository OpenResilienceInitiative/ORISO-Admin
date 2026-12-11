/* Storybook-only helpers for the log tabs (ORISO-Admin#1368). Never imported by a production module. */
import type { Decorator } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { createElement } from 'react';
import { LogScopeContext, type LogScope } from '../../pages/Logs/common/LogScopeContext';

export const TRAEGER = 'Caritas Springfield';

export const PLATFORM_SCOPE: LogScope = { kind: 'platform', agencyPicker: true };
export const TRAEGER_SCOPE: LogScope = { kind: 'traeger', tenantId: 3, tenantName: TRAEGER, agencyPicker: true };
/** A Träger admin without `Agency.read` (tenant-admin + user-admin, no agency-admin): no Beratungsstelle picker. */
export const TRAEGER_WITHOUT_AGENCIES_SCOPE: LogScope = { ...TRAEGER_SCOPE, agencyPicker: false };
export const AGENCY_SCOPE: LogScope = { kind: 'agency', tenantId: 3, tenantName: TRAEGER, agencyPicker: true };

/** The Träger and Beratungsstelle pickers search the services; these answer them. */
export const pickerHandlers = [
    http.get('*/service/tenantadmin/search', () =>
        HttpResponse.json({
            total: 2,
            _embedded: [
                { _embedded: { id: 3, name: TRAEGER } },
                { _embedded: { id: 7, name: 'Diakonie Shelbyville' } },
            ],
        }),
    ),
    http.get('*/service/agencyadmin/agencies', () =>
        HttpResponse.json({
            total: 2,
            _embedded: [
                { _embedded: { id: 12, name: 'Suchtberatung Springfield', tenantId: 3 } },
                { _embedded: { id: 14, name: 'Schwangerschaftsberatung Springfield', tenantId: 3 } },
            ],
        }),
    ),
];

/** What `GET /agencyadmin/agencies` returns to a Beratungsstellen-Admin of Suchtberatung Springfield only. */
export const ownAgencyPickerHandlers = [
    http.get('*/service/agencyadmin/agencies', () =>
        HttpResponse.json({
            total: 1,
            _embedded: [{ _embedded: { id: 12, name: 'Suchtberatung Springfield', tenantId: 3 } }],
        }),
    ),
];

/** The Beratungsstelle the Beratungsstellen-Admin of the stories administers. */
export const OWN_AGENCY_ID = 12;

/** Signs the story in as the given admin level, as `LogsTabsLayout` does in the app. */
export const withScope =
    (scope: LogScope): Decorator =>
    (Story) =>
        createElement(LogScopeContext.Provider, { value: scope }, createElement(Story));

/** A container of a fixed width inside the page, like a narrow panel next to the navigation. */
export const inContainer =
    (width: number): Decorator =>
    (Story) =>
        createElement('div', { 'data-testid': 'container', style: { width, maxWidth: '100%' } }, createElement(Story));

export const desktop = { viewport: { value: 'desktop', isRotated: false } } as const;
export const phone = { viewport: { value: 'phone', isRotated: false } } as const;

const expectInside = (element: Element, bounds: DOMRect) => {
    const rect = element.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(bounds.left - 1);
    expect(rect.right).toBeLessThanOrEqual(bounds.right + 1);
};

/** Nothing sticks out of the container, and the page never scrolls sideways. */
export const expectContained = async (canvasElement: HTMLElement, selector: string) => {
    const container = within(canvasElement).getByTestId('container').getBoundingClientRect();
    canvasElement.querySelectorAll(selector).forEach((element) => expectInside(element, container));
    const root = canvasElement.ownerDocument.documentElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
};

/** Waits for the measured table layout and the loaded rows, then checks the containment. */
export const expectTableLayout = async (canvasElement: HTMLElement, layout: 'wide' | 'phone') => {
    const list = within(canvasElement).getByTestId('log-table');
    await waitFor(() => expect(list).toHaveAttribute('data-layout', layout));
    await waitFor(() => {
        expect(canvasElement.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
        expect(canvasElement.querySelector('[data-testid="data-table-skeleton-row"]')).toBeNull();
    });
    const table = within(canvasElement).getByRole('table');
    const scroller = table.parentElement;
    if (!scroller) throw new Error('The table has no scroll container');
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
    await expectContained(canvasElement, 'table, tbody tr, tbody td');
    const row = canvasElement.querySelector<HTMLElement>('tbody tr');
    if (!row) throw new Error('No row rendered');
    await expect(getComputedStyle(row).display).toBe(layout === 'phone' ? 'block' : 'table-row');
};
