import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { useState, type ComponentProps } from 'react';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { UseAppConfigProvider } from '../../../../context/useAppConfig';
import i18n from '../../../../i18n';
import type { PolicyValue } from '../../../../types/permissionPolicy';
import { PermissionsSettingsView } from './PermissionsSettingsView';
import { DEFAULT_PERMISSION_SETTINGS } from './permissionsSettingsUtils';
import { SUPERVISION_MASTER, TEAM_CHAT_MASTER } from './traegerFunctions';

/**
 * The final Mail-Beratung tile (ORISO-Admin#1561, Frank 2026-11-27). Supervision and Team-Sidechat sit side by
 * side as "Zusatzchats" after the case sharing: each a small box with a dashed frame, a header with its icon, the
 * switch with "Anpassbar"/"Vorgabe" and a visible "Konfigurieren" that opens what the side chat offers. Both are
 * permission policies on platform, Träger and Beratungsstelle. There is no separate Supervision or Team-Chat tile.
 *
 * The "…, alles offen" stories unfold every section of the tile, so the whole tile can be reviewed at once.
 */
type ViewProps = ComponentProps<typeof PermissionsSettingsView>;

/** Keeps the saved policies in the story, so switches, locks and dialogs can be clicked through. */
const StatefulView = (props: ViewProps) => {
    const [policies, setPolicies] = useState<Record<string, PolicyValue<boolean>>>(props.permissionPolicies ?? {});
    const save = (changes: Record<string, PolicyValue<boolean>>) => {
        setPolicies((current) => ({ ...current, ...changes }));
        props.onPoliciesChange?.(changes);
    };
    return (
        <PermissionsSettingsView
            {...props}
            permissionPolicies={policies}
            onPolicyChange={(field, policy) => {
                save({ [field]: policy });
                props.onPolicyChange?.(field, policy);
            }}
            onPoliciesChange={save}
        />
    );
};

const on = (mode: PolicyValue<boolean>['mode'] = 'SUGGESTED', inherited = false): PolicyValue<boolean> => ({
    value: true,
    mode,
    inherited,
});
const off: PolicyValue<boolean> = { value: false, mode: 'SUGGESTED', inherited: false };

/** Frame widths: the boxes sit side by side above 720 px and stack below. */
const DESKTOP_FRAME = 1200;
const PHONE_FRAME = 390;
const BOXES_BREAKPOINT = 720;

const meta = {
    title: 'Settings/Einstellungen/Funktionszugriff/Mailberatung-Kachel',
    id: 'settings-einstellungen-funktionszugriff-mailberatung',
    component: PermissionsSettingsView,
    parameters: {
        layout: 'fullscreen',
        msw: { handlers: [http.get('*/service/users/case-handover/reason-policies', () => HttpResponse.json([]))] },
    },
    args: {
        tenantId: 'tenant-7',
        caseHandoverTenantId: 7,
        isLoading: false,
        formStateKey: 'mail-tile-story',
        // Only the Mail-Beratung tile.
        excludeCardKeys: ['liveChat', 'group', 'groupInternal'],
        restrictedFields: new Set<string>(),
        onToggleUpdate: fn(),
        onPolicyChange: fn(),
        onPoliciesChange: fn(),
        initialValues: { settings: { ...DEFAULT_PERMISSION_SETTINGS, [SUPERVISION_MASTER]: true } },
        permissionPolicies: { [SUPERVISION_MASTER]: on(), [TEAM_CHAT_MASTER]: on() },
        caseSharing: { policy: { value: 'caseHandover', mode: 'SUGGESTED' } },
    },
    render: (args) => <StatefulView {...args} />,
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
    decorators: [
        /* The boxes follow their container, not the window: a fixed frame width makes the layout
           each story checks independent of the test browser's window. */
        (Story, { parameters }) => (
            <div
                data-testid="side-chats-frame"
                style={{ width: parameters.frameWidth ?? DESKTOP_FRAME, containerType: 'inline-size' }}
            >
                <UseAppConfigProvider>
                    <Story />
                </UseAppConfigProvider>
            </div>
        ),
    ],
} satisfies Meta<typeof PermissionsSettingsView>;

export default meta;
type Story = StoryObj<typeof meta>;

const mailTile = async (canvasElement: HTMLElement) =>
    within(canvasElement).findByTestId('chat-type-card-oneOnOne', {}, { timeout: 8000 });

/** Unfolds every folded section of the tile, so everything on it is in sight. */
const unfoldAll = async (canvasElement: HTMLElement) => {
    const tile = await mailTile(canvasElement);
    // Only the section headings; menus elsewhere on the tile also carry aria-expanded.
    const folded = () => [
        ...tile.querySelectorAll<HTMLElement>('section[role="group"] h3 button[aria-expanded="false"]'),
    ];
    // One after the other, as an admin would click them.
    await folded().reduce((previous, toggle) => previous.then(() => userEvent.click(toggle)), Promise.resolve());
    await waitFor(() => expect(folded()).toHaveLength(0));
    return tile;
};

/** The "Zusatzchats" section: open at first, after case sharing, the two boxes side by side. */
const expectSideChats = async (canvasElement: HTMLElement, layout: 'row' | 'stack' = 'row') => {
    const tile = await mailTile(canvasElement);
    const page = within(canvasElement);
    await expect(page.queryByTestId('supervision-tile')).not.toBeInTheDocument();
    await expect(page.queryByTestId('team-chat-tile')).not.toBeInTheDocument();
    const section = within(tile).getByRole('group', { name: /^(Zusatzchats|Side chats)$/ });
    await expect(within(section).getByRole('button', { name: /^(Zusatzchats|Side chats)$/ })).toHaveAttribute(
        'aria-expanded',
        'true',
    );
    const caseSharing = within(tile).getByRole('group', {
        name: /Fälle von Ratsuchenden teilen|Sharing cases of advice seekers/,
    });
    // eslint-disable-next-line no-bitwise -- DOM position flags
    await expect(caseSharing.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const supervision = within(tile).getByTestId('supervision-box');
    const teamChat = within(tile).getByTestId('team-chat-box');
    const frameWidth = within(canvasElement).getByTestId('side-chats-frame').getBoundingClientRect().width;
    const [a, b] = [supervision.getBoundingClientRect(), teamChat.getBoundingClientRect()];
    if (layout === 'stack') {
        // Phone: one column, Team-Sidechat under Supervision.
        await expect(frameWidth).toBeLessThan(BOXES_BREAKPOINT);
        await expect(b.top).toBeGreaterThan(a.bottom - 1);
    } else {
        // Desktop: the same row, Supervision first.
        await expect(frameWidth).toBeGreaterThan(BOXES_BREAKPOINT);
        await expect(Math.abs(a.top - b.top)).toBeLessThan(2);
        await expect(a.left).toBeLessThan(b.left);
    }
    // The two supervision switches end at the same edge as the one of the Team-Sidechat and do not touch.
    const switches = (box: HTMLElement) =>
        [...box.querySelectorAll('[data-feature-policy] > button')].map((button) => button.getBoundingClientRect());
    const [master, multiple] = switches(supervision);
    const [team] = switches(teamChat);
    await expect(Math.abs(a.right - master.right - (b.right - team.right))).toBeLessThan(2);
    await expect(Math.abs(master.right - multiple.right)).toBeLessThan(2);
    await expect(multiple.top - master.bottom).toBeGreaterThanOrEqual(8);
    return { tile: within(tile), supervision: within(supervision), teamChat: within(teamChat) };
};

/** Platform, everything unfolded: sets both side chats for every Träger and may require them. */
export const PlatformAllOpen: Story = {
    name: 'Plattform, alles offen',
    args: { policyLevel: 'platform' },
    play: async ({ canvasElement }) => {
        await unfoldAll(canvasElement);
        const { supervision, teamChat } = await expectSideChats(canvasElement);
        await expect(
            supervision.getByRole('button', { name: /^Supervision aktiviert: Aktiviert – Deaktivieren$/ }),
        ).toBeEnabled();
        await expect(supervision.getByText('Mehrere Supervisor:innen pro Fall')).toBeVisible();
        await expect(supervision.getByRole('button', { name: /^Supervision aktiviert: Anpassbar – / })).toBeEnabled();
        await expect(
            teamChat.getByRole('button', { name: /^Team-Sidechat aktiviert: Aktiviert – Deaktivieren$/ }),
        ).toBeEnabled();
        await expect(teamChat.getByRole('button', { name: /^Team-Sidechat aktiviert: Anpassbar – / })).toBeEnabled();
        await expect(supervision.getByRole('button', { name: 'Konfigurieren' })).toBeEnabled();
        await expect(teamChat.getByRole('button', { name: 'Konfigurieren' })).toBeEnabled();
    },
};

/** Träger, everything unfolded: the platform suggests both; the Träger may change and require them. */
export const TraegerAllOpen: Story = {
    name: 'Träger, alles offen',
    args: {
        policyLevel: 'tenant',
        permissionPolicies: { [SUPERVISION_MASTER]: on('SUGGESTED', true), [TEAM_CHAT_MASTER]: on('SUGGESTED', true) },
    },
    play: async ({ canvasElement }) => {
        const tile = await unfoldAll(canvasElement);
        await expectSideChats(canvasElement);
        // The folded tile still says whether both side chats are on.
        await expect(within(tile).getByText(/Supervision an · Team-Sidechat an/)).toBeInTheDocument();
    },
};

/** Träger, dark scheme, everything unfolded. */
export const TraegerAllOpenDark: Story = {
    ...TraegerAllOpen,
    name: 'Träger, alles offen, dunkel',
    globals: { scheme: 'dark' },
};

/** Beratungsstelle, everything unfolded: switches both for itself; no requirement lock (no level below). */
export const CentreAllOpen: Story = {
    name: 'Beratungsstelle, alles offen',
    args: {
        policyLevel: 'agency',
        channelsSetOnTraeger: true,
        traegerChannelPolicies: {},
        traegerDirectInvitePolicies: {},
        permissionPolicies: { [SUPERVISION_MASTER]: on('SUGGESTED', true), [TEAM_CHAT_MASTER]: on('SUGGESTED', true) },
        caseSharing: { policy: { value: 'caseHandover', mode: 'SUGGESTED', inherited: true } },
    },
    play: async ({ canvasElement }) => {
        await unfoldAll(canvasElement);
        const { teamChat } = await expectSideChats(canvasElement);
        await expect(
            teamChat.getByRole('button', { name: /^Team-Sidechat aktiviert: Aktiviert – Deaktivieren$/ }),
        ).toBeEnabled();
        await expect(teamChat.queryByRole('button', { name: /^Team-Sidechat aktiviert: Anpassbar – / })).toBeNull();
    },
};

/** Beratungsstelle under Träger requirements: both switches are locked. */
export const CentreRequiredByTraeger: Story = {
    name: 'Beratungsstelle, vom Träger vorgegeben',
    args: {
        ...CentreAllOpen.args,
        permissionPolicies: { [SUPERVISION_MASTER]: on('ENFORCED', true), [TEAM_CHAT_MASTER]: on('ENFORCED', true) },
    },
    play: async ({ canvasElement }) => {
        const { supervision, teamChat } = await expectSideChats(canvasElement);
        await expect(supervision.getByRole('button', { name: /^Supervision aktiviert: Aktiviert/ })).toBeDisabled();
        await expect(teamChat.getByRole('button', { name: /^Team-Sidechat aktiviert: Aktiviert/ })).toBeDisabled();
    },
};

/** Both off: "Konfigurieren" waits; switching the Team-Sidechat on saves it as the Träger's policy. */
export const OffThenSwitchOn: Story = {
    name: 'Beide aus, Team-Sidechat einschalten',
    args: {
        policyLevel: 'tenant',
        initialValues: { settings: { ...DEFAULT_PERMISSION_SETTINGS, [SUPERVISION_MASTER]: false } },
        permissionPolicies: { [SUPERVISION_MASTER]: off, [TEAM_CHAT_MASTER]: off },
    },
    play: async ({ canvasElement, args }) => {
        const { tile, supervision, teamChat } = await expectSideChats(canvasElement);
        await expect(tile.getByText(/Supervision aus · Team-Sidechat aus/)).toBeInTheDocument();
        await expect(supervision.getByRole('button', { name: 'Konfigurieren' })).toBeDisabled();
        await expect(teamChat.getByRole('button', { name: 'Konfigurieren' })).toBeDisabled();
        await expect(teamChat.getByText('Verfügbar, sobald der Team-Sidechat aktiviert ist.')).toBeVisible();
        await userEvent.click(
            teamChat.getByRole('button', { name: /^Team-Sidechat aktiviert: Deaktiviert – Aktivieren$/ }),
        );
        await waitFor(() =>
            expect(args.onPoliciesChange).toHaveBeenCalledWith({
                [TEAM_CHAT_MASTER]: expect.objectContaining({ value: true }),
            }),
        );
        await expect(teamChat.getByRole('button', { name: 'Konfigurieren' })).toBeEnabled();
    },
};

/** Supervision off: switching it on asks about the privacy policy first, then saves. */
export const SupervisionSwitchOn: Story = {
    name: 'Supervision einschalten (Datenschutzfrage)',
    args: { ...OffThenSwitchOn.args },
    play: async ({ canvasElement, args }) => {
        const { supervision } = await expectSideChats(canvasElement);
        await userEvent.click(
            supervision.getByRole('button', { name: /^Supervision aktiviert: Deaktiviert – Aktivieren$/ }),
        );
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole('button', { name: 'Ist geregelt, einschalten' }));
        await waitFor(() =>
            expect(args.onPoliciesChange).toHaveBeenCalledWith({
                [SUPERVISION_MASTER]: expect.objectContaining({ value: true }),
            }),
        );
    },
};

/** Team-Sidechat "Konfigurieren": "läuft nach der Annahme weiter" and what the side chat offers. */
export const TeamSideChatDialog: Story = {
    name: 'Team-Sidechat konfigurieren',
    args: { policyLevel: 'tenant' },
    play: async ({ canvasElement, args }) => {
        const { teamChat } = await expectSideChats(canvasElement);
        await userEvent.click(teamChat.getByRole('button', { name: 'Konfigurieren' }));
        const dialog = within(await within(canvasElement.ownerDocument.body).findByTestId('team-chat-dialog'));
        // The dialog fades in; on a busy runner that can take more than 1 s.
        await waitFor(() => expect(dialog.getByText('Team-Sidechat konfigurieren')).toBeVisible(), { timeout: 5000 });
        // Its switch and its lock.
        await expect(
            dialog.getAllByRole('button', { name: /^Team-Sidechat läuft nach der Annahme weiter: / }),
        ).toHaveLength(2);
        await userEvent.click(dialog.getByRole('button', { name: 'Abbrechen' }));
        await expect(args.onPoliciesChange).not.toHaveBeenCalled();
    },
};

/** Supervision "Konfigurieren": what the supervision chat offers. */
export const SupervisionDialog: Story = {
    name: 'Supervision konfigurieren',
    args: { policyLevel: 'tenant' },
    play: async ({ canvasElement, args }) => {
        const { supervision } = await expectSideChats(canvasElement);
        await userEvent.click(supervision.getByRole('button', { name: 'Konfigurieren' }));
        const dialog = within(await within(canvasElement.ownerDocument.body).findByTestId('supervision-dialog'));
        await waitFor(() => expect(dialog.getByText('Was der Supervisions-Chat bietet')).toBeVisible());
        await userEvent.click(dialog.getByRole('button', { name: 'Abbrechen' }));
        await expect(args.onPoliciesChange).not.toHaveBeenCalled();
    },
};

/** English. */
export const English: Story = {
    args: { policyLevel: 'tenant' },
    beforeEach: async () => {
        await i18n.changeLanguage('en');
    },
    play: async ({ canvasElement }) => {
        const { supervision, teamChat } = await expectSideChats(canvasElement);
        await expect(teamChat.getByText('Team side chat')).toBeVisible();
        await expect(supervision.getByRole('button', { name: 'Configure' })).toBeEnabled();
        await expect(teamChat.getByRole('button', { name: 'Configure' })).toBeEnabled();
    },
};

/** Phone (390 px): the two boxes stack. */
export const Phone: Story = {
    name: 'Handy 390 px',
    args: { policyLevel: 'tenant' },
    globals: { viewport: { value: 'phone', isRotated: false } },
    parameters: { frameWidth: PHONE_FRAME },
    play: async ({ canvasElement }) => {
        await expectSideChats(canvasElement, 'stack');
    },
};
