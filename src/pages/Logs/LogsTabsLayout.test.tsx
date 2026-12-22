import React from 'react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LogsTabsLayout } from './LogsTabsLayout';
import { useLogScope } from './common/LogScopeContext';
import routePathNames from '../../appConfig';

const t = (key: string) => key;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t }),
}));

// jsdom's global matchMedia stub reports mobile; these cases assert the desktop
// segmented tablist that is hidden below 768px in favour of the bottom-bar chips.
vi.mock('../../hooks/useIsDesktopLayout.hook', () => ({
    useIsDesktopLayout: () => true,
}));

vi.mock('../../components/Page', () => {
    const Page = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
    Page.Title = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
    return { Page };
});

const renderLayout = (props: React.ComponentProps<typeof LogsTabsLayout>, initialPath = routePathNames.logs) =>
    render(
        <MemoryRouter initialEntries={[initialPath]}>
            <LogsTabsLayout {...props} />
        </MemoryRouter>,
    );

const tabTargets = () =>
    screen
        .getAllByRole('tab')
        .map((tab) => tab.getAttribute('href'))
        .filter(Boolean);

describe('LogsTabsLayout', () => {
    it('gives the platform admin the case-handover and inactive-account tabs', () => {
        renderLayout({ showSupervisor: false, showCaseHandover: true, showInactive: true, showDeletion: false });

        expect(tabTargets()).toEqual([routePathNames.caseHandoverLogs, routePathNames.inactiveAccountAuditLogs]);
    });

    it('gives the platform admin the deletion-log tab after the inactive-account tab', () => {
        renderLayout({
            showSupervisor: false,
            showCaseHandover: true,
            showInactive: true,
            showDeletion: true,
        });

        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.inactiveAccountAuditLogs,
            routePathNames.deletionAuditLogs,
        ]);
    });

    it('never gives the deletion-log tab to an admin below platform level', () => {
        renderLayout({ showSupervisor: true, showCaseHandover: true, showInactive: false, showDeletion: false });

        expect(tabTargets()).not.toContain(routePathNames.deletionAuditLogs);
    });

    it('gives a Träger admin the supervision and case-handover tabs, never the platform audit', () => {
        renderLayout({ showSupervisor: true, showCaseHandover: true, showInactive: false, showDeletion: false });

        expect(tabTargets()).toEqual([routePathNames.caseHandoverLogs, routePathNames.logs]);
    });

    it('gives a Beratungsstellen-Admin the same tabbed section, not a separate menu entry', () => {
        // The lower role levels are exactly what a platform-admin test account never exercises —
        // the blind spot ORISO-Admin#84 was reported from.
        renderLayout({ showSupervisor: true, showCaseHandover: true, showInactive: false, showDeletion: false });

        expect(screen.getByRole('tablist')).toBeInTheDocument();
        expect(screen.getAllByRole('tab')).toHaveLength(2);
    });

    it('adds the add-on log as the last tab when the admin may see the Add-ons section', () => {
        renderLayout({
            showSupervisor: true,
            showCaseHandover: true,
            showInactive: false,
            showDeletion: false,
            showAddons: true,
        });

        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.logs,
            routePathNames.addonAuditLogs,
        ]);
    });

    it('puts the case sharing tab right after case handover and supervision for admins who may edit Beratungsstellen', () => {
        renderLayout({
            showSupervisor: true,
            showCaseHandover: true,
            showCaseSharing: true,
            showInactive: false,
            showDeletion: false,
        });

        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.logs,
            routePathNames.caseSharingLogs,
        ]);
    });

    it('hides the case sharing tab from admins who may not edit Beratungsstellen', () => {
        renderLayout({ showSupervisor: true, showCaseHandover: true, showInactive: false, showDeletion: false });

        expect(tabTargets()).not.toContain(routePathNames.caseSharingLogs);
    });

    it('hides the add-on log tab when the Add-ons section is hidden', () => {
        renderLayout({ showSupervisor: true, showCaseHandover: true, showInactive: false, showDeletion: false });

        expect(tabTargets()).not.toContain(routePathNames.addonAuditLogs);
    });

    it('renders no tablist when the admin may read no log view at all', () => {
        renderLayout({ showSupervisor: false, showCaseHandover: false, showInactive: false, showDeletion: false });

        expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('marks only the supervision tab active on /admin/logs, not its sub-route siblings', () => {
        // `/admin/logs` is a prefix of both sibling routes, so the tab needs an exact match.
        renderLayout(
            { showSupervisor: true, showCaseHandover: true, showInactive: true, showDeletion: false },
            routePathNames.logs,
        );

        const active = screen.getAllByRole('tab').filter((tab) => tab.getAttribute('aria-current') === 'page');
        expect(active).toHaveLength(1);
        expect(active[0].getAttribute('href')).toBe(routePathNames.logs);
    });

    it('does not keep the supervision tab active on the case-handover sub-route', () => {
        renderLayout(
            { showSupervisor: true, showCaseHandover: true, showInactive: true, showDeletion: false },
            routePathNames.caseHandoverLogs,
        );

        const active = screen.getAllByRole('tab').filter((tab) => tab.getAttribute('aria-current') === 'page');
        expect(active).toHaveLength(1);
        expect(active[0].getAttribute('href')).toBe(routePathNames.caseHandoverLogs);
    });

    // ORISO-Admin#1368: which tabs each role sees (App.tsx passes the flags from caseHandoverAccess).
    it('gives the platform admin every tab: Fallübergaben, Supervision, Fallteilung, Inaktivität, Löschprotokoll, Add-ons', () => {
        renderLayout({
            showSupervisor: true,
            showCaseHandover: true,
            showCaseSharing: true,
            showInactive: true,
            showDeletion: true,
            showAddons: true,
        });

        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.logs,
            routePathNames.caseSharingLogs,
            routePathNames.inactiveAccountAuditLogs,
            routePathNames.deletionAuditLogs,
            routePathNames.addonAuditLogs,
        ]);
    });

    it('gives a Träger admin Fallübergaben, Supervision, Fallteilung, Inaktivität and Add-ons', () => {
        renderLayout({
            showSupervisor: true,
            showCaseHandover: true,
            showCaseSharing: true,
            showInactive: true,
            showDeletion: false,
            showAddons: true,
            scope: { kind: 'traeger', tenantName: 'Caritas Springfield', agencyPicker: true },
        });

        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.logs,
            routePathNames.caseSharingLogs,
            routePathNames.inactiveAccountAuditLogs,
            routePathNames.addonAuditLogs,
        ]);
    });

    it('gives the tab pages the admin scope', () => {
        const ScopeProbe = () => <span>{useLogScope().kind}</span>;
        render(
            <MemoryRouter initialEntries={[routePathNames.caseHandoverLogs]}>
                <Routes>
                    <Route
                        element={
                            <LogsTabsLayout
                                showSupervisor
                                showCaseHandover
                                showInactive={false}
                                showDeletion={false}
                                scope={{ kind: 'agency', tenantName: 'Caritas Springfield', agencyPicker: true }}
                            />
                        }
                    >
                        <Route path={routePathNames.caseHandoverLogs} element={<ScopeProbe />} />
                    </Route>
                </Routes>
            </MemoryRouter>,
        );

        expect(screen.getByText('agency')).toBeInTheDocument();
    });

    // ORISO-Admin#1368: every admin role gets the Konfiguration tab, after all other tabs.
    it('puts the Konfiguration tab last', () => {
        renderLayout({
            showSupervisor: true,
            showCaseHandover: true,
            showInactive: false,
            showDeletion: false,
            showConfiguration: true,
        });
        expect(tabTargets()).toEqual([
            routePathNames.caseHandoverLogs,
            routePathNames.logs,
            routePathNames.configurationLogs,
        ]);
    });
});
