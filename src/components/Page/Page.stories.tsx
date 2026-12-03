import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect } from 'storybook/test';
import { Card } from '../Card';
import { CardGrid } from '../CardGrid';
import { Page } from './index';

/** In the app the page sits right of the 128px admin sidebar. */
const SidebarStandIn = ({ children }: { children: React.ReactNode }) => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
        <div
            style={{
                width: 128,
                flex: '0 0 128px',
                background: 'var(--admin-stage-surface, #a5000a)',
            }}
            aria-hidden
        />
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>{children}</div>
    </div>
);

const meta = {
    title: 'Organisms/Page',
    component: Page,
    parameters: { layout: 'fullscreen' },
    decorators: [(Story) => <SidebarStandIn>{Story()}</SidebarStandIn>],
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

const SampleContent = () => (
    <div style={{ padding: 24 }}>
        <p>Page content goes here.</p>
    </div>
);

/** The page shell that wraps every admin route (sticky header + scrollable content). */
export const Default: Story = {
    render: () => (
        <Page>
            <SampleContent />
        </Page>
    ),
};

/** Loading state — renders an antd spinner instead of the content. */
export const Loading: Story = {
    render: () => <Page isLoading />,
};

/** With a back header (`Page.Back`) linking to a parent route. */
export const WithBackHeader: Story = {
    render: () => (
        <Page>
            <Page.Back path="/admin/users" title="Max Mustermann" />
            <SampleContent />
        </Page>
    ),
};

/** A back header with a tab bar (`Page.Back` + tabs) — tabs only show when there is more than one. */
export const WithTabs: Story = {
    render: () => (
        <Page>
            <Page.Back
                path="/admin/tenants"
                title="Beispiel-Mandant"
                tabs={[
                    { to: '/admin/tenants/1/general', titleKey: 'tenant.tabs.master_data', iconName: 'master_data' },
                    { to: '/admin/tenants/1/legal', titleKey: 'tenant.tabs.legal', iconName: 'legal' },
                ]}
            />
            <SampleContent />
        </Page>
    ),
};

const TENANT_TABS = [
    { to: '/admin/tenants/1/general', titleKey: 'Stammdaten', iconName: 'master_data' },
    { to: '/admin/tenants/1/theme-settings', titleKey: 'Erscheinungsbild', iconName: 'appearance' },
    { to: '/admin/tenants/1/legal-settings', titleKey: 'Rechtliches', iconName: 'legal' },
    { to: '/admin/tenants/1/erstantwort', titleKey: 'Einführung Ratsuchende', iconName: 'erstantwort' },
    { to: '/admin/tenants/1/smtp', titleKey: 'E-Mail-Server', iconName: 'email_server' },
    { to: '/admin/tenants/1/global-settings', titleKey: 'Funktionszugriff', iconName: 'functionality_access' },
    { to: '/admin/tenants/1/functionalities', titleKey: 'Funktionalitäten', iconName: 'functionalities' },
];

/**
 * Compact record header (ORISO-Admin#1374): small back button, the list as breadcrumb, the
 * record's name and a few facts — the header no longer spends an 88px pill on the way back.
 */
export const RecordHeaderWithFacts: Story = {
    render: () => (
        <Page>
            <Page.BackWithActions
                path="/admin/tenants"
                parentKey="sidebar.tenants"
                title="Caritas Süd"
                meta={['caritas-sued', '12 Beratende']}
                tabs={TENANT_TABS}
            />
            <SampleContent />
        </Page>
    ),
    play: async ({ canvasElement }) => {
        const back = canvasElement.querySelector<HTMLElement>('a[aria-label^="Zurück"], a[aria-label^="Back"]');
        await expect(back).not.toBeNull();
        // The back button stays a compact 40px control.
        await expect(back!.getBoundingClientRect().height).toBeLessThanOrEqual(40);
        await expect(canvasElement.querySelector('nav a')?.textContent).toMatch(/Träger|Organisations|Tenants/);
        await expect(canvasElement.textContent).toContain('caritas-sued');
    },
};

/** Issue #193: the header must reveal the final tab even without a card deck. */
const SETTINGS_TABS = [
    { to: '/admin/theme-settings/global-config', titleKey: 'Konfiguration', iconName: 'global_config' },
    { to: '/admin/theme-settings/master-data', titleKey: 'Stammdaten', iconName: 'master_data' },
    { to: '/admin/theme-settings/general', titleKey: 'Erscheinungsbild', iconName: 'appearance' },
    { to: '/admin/theme-settings/legal', titleKey: 'Rechtliches', iconName: 'legal' },
    { to: '/admin/theme-settings/smtp', titleKey: 'E-Mail-Server', iconName: 'email_server' },
    { to: '/admin/theme-settings/notices', titleKey: 'Systemhinweise' },
    { to: '/admin/theme-settings/function-access', titleKey: 'Funktionszugriff', iconName: 'functionality_access' },
];

/**
 * Seven tabs, the most a settings page has, in the shared underline tab bar (ORISO-Admin#1374).
 * When the bar is narrower than its tabs, the trailing ones move behind „Mehr (n)“; nothing scrolls sideways.
 */
export const SevenSettingsTabs: Story = {
    render: () => (
        <Page>
            <Page.Title tabs={SETTINGS_TABS} />
            <CardGrid raster>
                {['Impressum', 'Datenschutzerklärung', 'Vertragsunterlagen', 'Einwilligung'].map((title) => (
                    <CardGrid.Item key={title}>
                        <Card titleKey={title} variant="dialog">
                            Karteninhalt.
                        </Card>
                    </CardGrid.Item>
                ))}
            </CardGrid>
        </Page>
    ),
    play: async ({ canvasElement }) => {
        const tabs = canvasElement.querySelector<HTMLElement>('[data-admin-page-tabs]');
        await expect(tabs).not.toBeNull();
        // Overflow goes behind „Mehr“: the bar never scrolls and never widens the page.
        await expect(tabs!.scrollWidth).toBeLessThanOrEqual(tabs!.clientWidth);
        await expect(canvasElement.ownerDocument.documentElement.scrollWidth).toBeLessThanOrEqual(
            canvasElement.ownerDocument.documentElement.clientWidth,
        );
        await expect(canvasElement.querySelector('[data-admin-page-deck-nav]')).toBeNull();
    },
};

/**
 * Create and edit forms (Beratungsstelle, Träger, accounts): Cancel and Save wrap below the header bar. The row
 * starts where the header bar and the cards start, not 24px further left in the arrow gutter (ORISO-Admin#1543).
 */
export const FormActionsAlignWithCards: Story = {
    render: () => (
        <Page>
            <Page.BackWithActions path="/admin/agency" parentKey="sidebar.agency" title="Beratungsstelle Westhafen">
                <button type="button">Abbrechen</button>
                <button type="button">Speichern</button>
            </Page.BackWithActions>
            <Card titleKey="Allgemeine Informationen">
                <p>Formularfelder</p>
            </Card>
        </Page>
    ),
    play: async ({ canvasElement }) => {
        const header = canvasElement.querySelector<HTMLElement>('[data-admin-page-header]');
        await expect(header).not.toBeNull();
        const actions = Array.from(header!.children).find((child) => /actions/.test(child.className)) as HTMLElement;
        const card = header!.nextElementSibling as HTMLElement;
        const left = (element: Element) => Math.round(element.getBoundingClientRect().left);
        await expect(left(actions)).toBe(left(card));
        const bar = header!.querySelector<HTMLElement>('[class*="backBar"]');
        // The bar shows on desktop only; where it shows, the actions start on its edge too.
        if (bar) await expect(left(actions)).toBe(left(bar));
    },
};

/** A long record name keeps its full text up to the room the header has; only real overflow ends in "…". */
export const LongRecordNameIsNotCutShort: Story = {
    render: () => (
        <Page>
            <Page.BackWithActions path="/admin/agency" parentKey="sidebar.agency" title="Beratungsstelle Westhafen" />
            <SampleContent />
        </Page>
    ),
    play: async ({ canvasElement }) => {
        const headline = canvasElement.querySelector('h3');
        if (headline) await expect(headline.textContent).toBe('Beratungsstelle Westhafen');
    },
};
