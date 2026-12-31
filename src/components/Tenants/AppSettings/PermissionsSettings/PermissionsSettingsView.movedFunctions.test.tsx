import { render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { PermissionsSettingsView } from './PermissionsSettingsView';
import type { PolicyValue } from '../../../../types/permissionPolicy';

/**
 * ORISO-Admin#1577 (Frank, 2026-11-19): what moved from the former Funktionalitäten tab into
 * Funktionszugriff, on every level: supervision with its dialog (since Frank, 2026-11-25, a section of
 * the Mail-Beratung tile), the Team-Chat tile, and the two older switches the counselling app still reads, kept in step with the
 * tiles (group-chat umbrella, Träger call permission).
 */

beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
});

vi.mock('react-i18next', () => {
    const t = (key?: string) => key ?? '';
    return {
        useTranslation: () => Object.assign([t, { language: 'de' }, true], { t, i18n: { language: 'de' } }),
        Trans: ({ i18nKey }: { i18nKey?: string }) => i18nKey ?? null,
        initReactI18next: { type: '3rdParty', init: () => undefined },
    };
});

vi.mock('./CaseHandoverCard', () => ({ CaseHandoverCard: () => null }));
vi.mock('../../../../resources/img/svg/permissions/one_on_one.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/live_chat.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/group.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/group_internal.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/i.svg', () => ({ ReactComponent: () => null }));

type ViewProps = ComponentProps<typeof PermissionsSettingsView>;
type Level = 'platform' | 'tenant' | 'agency';

const SUPERVISION = 'featureSupervisionEnabled';
const SUPERVISION_VIDEO = 'featureVideoCallsSupervisionChatsEnabled';
const TEAM_CHAT = 'featureTeamDiscussionEnabled';
const CIRCLES = 'featureSelfHelpGroupsEnabled';
const INTERNAL = 'featureInternalGroupChatEnabled';
const UMBRELLA = 'featureGroupChatV2Enabled';

const baseProps = (props: Partial<ViewProps> = {}): ViewProps => ({
    tenantId: 't1',
    isLoading: false,
    initialValues: { settings: {} },
    formStateKey: 'k1',
    restrictedFields: new Set(),
    onToggleUpdate: vi.fn(),
    onPolicyChange: vi.fn(),
    ...props,
});

const wrapperOf = (field: string, scope: HTMLElement = document.body) => {
    const wrapper = scope.querySelector<HTMLElement>(`[data-feature-policy="${field}"]`);
    expect(wrapper, `control for ${field}`).not.toBeNull();
    return wrapper as HTMLElement;
};
const valueButton = (field: string, scope?: HTMLElement) =>
    within(wrapperOf(field, scope)).getByRole('button', { name: /tenants.permissions.policy.(activated|deactivated)/ });
const lockOrNull = (field: string, scope?: HTMLElement) =>
    within(wrapperOf(field, scope)).queryByRole('button', {
        name: /tenants.permissions.policy.(makeRequired|makeAdjustable)/,
    });

const policy = (value: boolean, mode: 'SUGGESTED' | 'ENFORCED' = 'SUGGESTED', inherited?: boolean) =>
    ({ value, mode, ...(inherited === undefined ? {} : { inherited }) } as PolicyValue<boolean>);

/** The supervision box in the "Zusatzchats" of the Mail-Beratung tile (ORISO-Admin#1561; open at first). */
const supervisionTile = () => within(screen.getByTestId('chat-type-card-oneOnOne')).getByTestId('supervision-box');
const dialog = () => document.querySelector<HTMLElement>('[data-testid="supervision-dialog"]');

describe('Supervision section of the Mail-Beratung tile', () => {
    it('sits with the Team-Sidechat in the "Zusatzchats" of the Mail-Beratung tile, after case sharing; no tiles of their own', () => {
        render(
            <PermissionsSettingsView
                {...baseProps({ caseSharing: { policy: { value: 'caseHandover', mode: 'SUGGESTED' } } })}
            />,
        );

        const tiles = [
            ...document.querySelectorAll(
                '[data-testid^="chat-type-card-"], [data-testid="supervision-tile"], [data-testid="team-chat-tile"]',
            ),
        ];
        expect(tiles.map((tile) => tile.getAttribute('data-testid'))).toEqual([
            'chat-type-card-oneOnOne',
            'chat-type-card-liveChat',
            'chat-type-card-group',
            'chat-type-card-groupInternal',
        ]);
        const mail = screen.getByTestId('chat-type-card-oneOnOne');
        const section = within(mail).getByRole('group', { name: 'tenants.permissions.sideChats.title' });
        const caseSharing = within(mail).getByRole('group', { name: 'tenants.permissions.caseSharing.title' });
        // eslint-disable-next-line no-bitwise -- DOM position flags
        expect(caseSharing.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        // Open at first, so both "Konfigurieren" are in sight (Frank, 2026-11-27).
        expect(within(section).getByRole('button', { name: 'tenants.permissions.sideChats.title' })).toHaveAttribute(
            'aria-expanded',
            'true',
        );
        expect(section).toHaveAttribute('data-search-tile', 'tenants.permissions.sideChats.title');
        const boxes = within(section)
            .getAllByRole('region')
            .map((box) => box.getAttribute('data-testid'));
        expect(boxes).toEqual(['supervision-box', 'team-chat-box']);
        expect(valueButton('featureMultipleSupervisorsEnabled', supervisionTile())).toBeVisible();
        expect(supervisionTile()).toHaveAttribute('data-search-tile', 'tenants.permissions.supervision.title');
        expect(within(section).getByTestId('team-chat-box')).toHaveAttribute(
            'data-search-tile',
            'teamFunctions.chat.name',
        );
        expect(valueButton(SUPERVISION, supervisionTile())).toBeVisible();
        expect(within(supervisionTile()).getByText('tenants.permissions.supervision.description')).toBeVisible();
        // The per-type switch stays on Mail Beratung and Live Chat only (Frank, 2026-11-19).
        ['oneOnOne', 'liveChat'].forEach((key) =>
            expect(
                screen
                    .getByTestId(`chat-type-card-${key}`)
                    .querySelector('[data-feature-policy^="featureSupervision"]'),
            ).not.toBeNull(),
        );
        ['group', 'groupInternal'].forEach((key) =>
            expect(
                screen
                    .getByTestId(`chat-type-card-${key}`)
                    .querySelector('[data-feature-policy^="featureSupervision"]'),
            ).toBeNull(),
        );
        // Live Chat has no supervision master or "Konfigurieren" of its own.
        expect(within(screen.getByTestId('chat-type-card-liveChat')).queryByTestId('side-chats-section')).toBeNull();
        expect(
            screen.getByTestId('chat-type-card-liveChat').querySelector(`[data-feature-policy="${SUPERVISION}"]`),
        ).toBeNull();
    });

    it.each<[Level]>([['platform'], ['tenant'], ['agency']])('%s: the section is there', (policyLevel) => {
        render(<PermissionsSettingsView {...baseProps({ policyLevel })} />);

        expect(valueButton(SUPERVISION, supervisionTile())).toBeEnabled();
        expect(
            within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }),
        ).toBeInTheDocument();
    });

    it('says on the folded tile whether supervision is on', () => {
        const { unmount } = render(
            <PermissionsSettingsView {...baseProps({ permissionPolicies: { [SUPERVISION]: policy(true) } })} />,
        );
        expect(
            within(screen.getByTestId('chat-type-card-oneOnOne')).getByText(
                /tenants.permissions.supervision.summary.on/,
            ),
        ).toBeInTheDocument();
        unmount();
        render(<PermissionsSettingsView {...baseProps({ permissionPolicies: { [SUPERVISION]: policy(false) } })} />);
        expect(
            within(screen.getByTestId('chat-type-card-oneOnOne')).getByText(
                /tenants.permissions.supervision.summary.off/,
            ),
        ).toBeInTheDocument();
    });

    it('lists the supervision-chat features in a dialog, not inline', () => {
        render(<PermissionsSettingsView {...baseProps()} />);

        expect(supervisionTile().querySelector(`[data-feature-policy="${SUPERVISION_VIDEO}"]`)).toBeNull();
        expect(
            within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }),
        ).toBeEnabled();
    });

    it('opens with the keyboard and saves only the changed features on "Speichern"', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPolicyChange, policyLevel: 'tenant' })} />);

        within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }).focus();
        await user.keyboard('{Enter}');
        await waitFor(() => expect(dialog()).not.toBeNull());
        valueButton(SUPERVISION_VIDEO, dialog() as HTMLElement).focus();
        await user.keyboard(' ');
        // A draft only: nothing is saved before "Speichern".
        expect(onPolicyChange).not.toHaveBeenCalled();
        within(document.body).getByRole('button', { name: 'tenants.permissions.supervision.save' }).focus();
        await user.keyboard('{Enter}');

        expect(onPolicyChange).toHaveBeenCalledTimes(1);
        expect(onPolicyChange).toHaveBeenCalledWith(SUPERVISION_VIDEO, {
            value: false,
            mode: 'SUGGESTED',
            inherited: false,
        });
    });

    it('discards the drafts on Escape', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPolicyChange })} />);

        await user.click(
            within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }),
        );
        await waitFor(() => expect(dialog()).not.toBeNull());
        await user.click(valueButton(SUPERVISION_VIDEO, dialog() as HTMLElement));
        expect(valueButton(SUPERVISION_VIDEO, dialog() as HTMLElement)).toHaveAccessibleName(/deactivated/);
        await user.keyboard('{Escape}');

        // Opened again, the dialog starts from the saved values: the draft is gone.
        await user.click(
            within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }),
        );
        await waitFor(() =>
            expect(valueButton(SUPERVISION_VIDEO, dialog() as HTMLElement)).toHaveAccessibleName(
                /: tenants.permissions.policy.activated/,
            ),
        );
        expect(onPolicyChange).not.toHaveBeenCalled();
    });

    it('asks about the privacy policy before supervision is switched on', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({ onPolicyChange, permissionPolicies: { [SUPERVISION]: policy(false) } })}
            />,
        );

        await user.click(valueButton(SUPERVISION, supervisionTile()));
        expect(onPolicyChange).not.toHaveBeenCalled();
        await user.click(await screen.findByRole('button', { name: 'supervision.privacyConfirm.confirm' }));
        expect(onPolicyChange).toHaveBeenCalledWith(SUPERVISION, expect.objectContaining({ value: true }));
    });

    // The cascade: an inherited requirement locks the level below, which shows it without a switch.
    it.each<[Level, string]>([
        ['tenant', 'a platform requirement locks the Träger'],
        ['agency', 'a Träger requirement locks the centre'],
    ])('%s: %s', (policyLevel) => {
        render(
            <PermissionsSettingsView
                {...baseProps({ policyLevel, permissionPolicies: { [SUPERVISION]: policy(true, 'ENFORCED', true) } })}
            />,
        );

        expect(valueButton(SUPERVISION, supervisionTile())).toBeDisabled();
        expect(lockOrNull(SUPERVISION, supervisionTile())).toBeNull();
    });

    it('platform: sets the supervision master as a requirement for every Träger', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'platform',
                    permissionPolicies: { [SUPERVISION]: policy(true) },
                })}
            />,
        );

        await user.click(lockOrNull(SUPERVISION, supervisionTile()) as HTMLElement);
        expect(onPolicyChange).toHaveBeenCalledWith(SUPERVISION, { value: true, mode: 'ENFORCED' });
    });
});

/**
 * ORISO-Frontend#2491 (Frank, 2026-11-24): the Team-Chat is its own tile, built like the supervision tile —
 * the master is a permission policy on all three levels, and "Konfigurieren" opens what the side chat on an
 * open enquiry offers, each a stored policy saved on "Speichern".
 */
describe('Team-Sidechat box (policy like supervision)', () => {
    const teamChatSection = () => within(screen.getByTestId('chat-type-card-oneOnOne')).getByTestId('team-chat-box');

    it('shows only the master switch in the box and its state on the folded Mail-Beratung tile', () => {
        render(
            <PermissionsSettingsView
                {...baseProps({ permissionPolicies: { [TEAM_CHAT]: policy(true, 'SUGGESTED', false) } })}
            />,
        );

        const box = teamChatSection();
        expect(box.querySelectorAll('[data-feature-policy]')).toHaveLength(1);
        expect(wrapperOf(TEAM_CHAT, box)).toBeTruthy();
        expect(
            within(screen.getByTestId('chat-type-card-oneOnOne')).getByText(
                /tenants.permissions.teamChat.summary.tileOn/,
            ),
        ).toBeInTheDocument();
    });

    it('says "aus" on the folded tile while the master is off', () => {
        render(
            <PermissionsSettingsView
                {...baseProps({ permissionPolicies: { [TEAM_CHAT]: policy(false, 'SUGGESTED', false) } })}
            />,
        );

        expect(
            within(screen.getByTestId('chat-type-card-oneOnOne')).getByText(
                /tenants.permissions.teamChat.summary.tileOff/,
            ),
        ).toBeInTheDocument();
    });

    it('Träger: switches its own value as a policy, with the requirement lock', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    permissionPolicies: { [TEAM_CHAT]: policy(true, 'SUGGESTED', false) },
                })}
            />,
        );

        expect(lockOrNull(TEAM_CHAT, teamChatSection())).not.toBeNull();
        await user.click(valueButton(TEAM_CHAT, teamChatSection()));
        expect(onPolicyChange).toHaveBeenCalledWith(TEAM_CHAT, { value: false, mode: 'SUGGESTED' });
    });

    it('Träger: no longer says the value is set per Träger only', () => {
        render(<PermissionsSettingsView {...baseProps()} />);

        expect(within(teamChatSection()).queryByText(/traegerSetting/)).toBeNull();
    });

    it('platform: sets the Team-Chat master as a requirement for every Träger', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'platform',
                    permissionPolicies: { [TEAM_CHAT]: policy(true) },
                })}
            />,
        );

        await user.click(lockOrNull(TEAM_CHAT, teamChatSection()) as HTMLElement);
        expect(onPolicyChange).toHaveBeenCalledWith(TEAM_CHAT, { value: true, mode: 'ENFORCED' });
    });

    it('centre: switches its own value while the Träger leaves it adjustable, without a lock', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'agency',
                    permissionPolicies: { [TEAM_CHAT]: policy(true, 'SUGGESTED', true) },
                })}
            />,
        );

        expect(lockOrNull(TEAM_CHAT, teamChatSection())).toBeNull();
        await user.click(valueButton(TEAM_CHAT, teamChatSection()));
        expect(onPolicyChange).toHaveBeenCalledWith(TEAM_CHAT, { value: false, mode: 'SUGGESTED' });
    });

    // The cascade, as for supervision: an inherited requirement locks the level below.
    it.each<[Level, string]>([
        ['tenant', 'a platform requirement locks the Träger'],
        ['agency', 'a Träger requirement locks the centre'],
    ])('%s: %s', (policyLevel) => {
        render(
            <PermissionsSettingsView
                {...baseProps({ policyLevel, permissionPolicies: { [TEAM_CHAT]: policy(false, 'ENFORCED', true) } })}
            />,
        );

        expect(valueButton(TEAM_CHAT, teamChatSection())).toBeDisabled();
        expect(lockOrNull(TEAM_CHAT, teamChatSection())).toBeNull();
    });
});

describe('Team-Chat: "Konfigurieren" dialog', () => {
    const teamChatSection = () => within(screen.getByTestId('chat-type-card-oneOnOne')).getByTestId('team-chat-box');
    const configure = () =>
        within(teamChatSection()).getByRole('button', { name: 'tenants.permissions.teamChat.configure' });
    const teamChatDialog = () => document.querySelector<HTMLElement>('[data-testid="team-chat-dialog"]');
    const FEATURES = [
        'featureVideoCallsTeamDiscussionsEnabled',
        'featureAudioCallsTeamDiscussionsEnabled',
        'featureVoiceMessagesTeamDiscussionsEnabled',
        'featureThreadsTeamDiscussionsEnabled',
        'featureMediaUploadTeamDiscussionsEnabled',
        'featureMediaInlineDisplayTeamDiscussionsEnabled',
        'featureMediaAiScanTeamDiscussionsEnabled',
    ];
    const TEAM_VIDEO = FEATURES[0];

    it('Träger: every feature of the side chat is a stored policy, none only "prepared"', async () => {
        const user = userEvent.setup();
        render(<PermissionsSettingsView {...baseProps()} />);

        await user.click(configure());

        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        const dialogEl = teamChatDialog() as HTMLElement;
        expect(within(dialogEl).getByText('tenants.permissions.teamChat.configureDialogTitle')).toBeVisible();
        expect(dialogEl.querySelector('[data-planned-feature]')).toBeNull();
        expect(
            [...dialogEl.querySelectorAll<HTMLElement>('[data-feature-policy]')].map(
                (card) => card.dataset.featurePolicy,
            ),
        ).toEqual([
            'featureTeamDiscussionAfterAcceptEnabled',
            // The AI media check is unavailable here, so the Träger page leaves it out (ORISO-Frontend#3119).
            ...FEATURES.filter((field) => !field.startsWith('featureMediaAiScan')),
        ]);
        expect(within(dialogEl).queryByText('tenants.permissions.teamChat.notStoredNote')).toBeNull();
    });

    it('opens with the keyboard and saves only the changed features on "Speichern"', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPolicyChange, policyLevel: 'tenant' })} />);

        configure().focus();
        await user.keyboard('{Enter}');
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        valueButton(TEAM_VIDEO, teamChatDialog() as HTMLElement).focus();
        await user.keyboard(' ');
        // A draft only: nothing is saved before "Speichern".
        expect(onPolicyChange).not.toHaveBeenCalled();
        within(document.body).getByRole('button', { name: 'tenants.permissions.teamChat.save' }).focus();
        await user.keyboard('{Enter}');

        expect(onPolicyChange).toHaveBeenCalledTimes(1);
        expect(onPolicyChange).toHaveBeenCalledWith(TEAM_VIDEO, { value: false, mode: 'SUGGESTED', inherited: false });
    });

    it('saves the dialog as one request where the page can', async () => {
        const user = userEvent.setup();
        const onPoliciesChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPoliciesChange })} />);

        await user.click(configure());
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        await user.click(valueButton(FEATURES[1], teamChatDialog() as HTMLElement));
        await user.click(valueButton(FEATURES[3], teamChatDialog() as HTMLElement));
        await user.click(within(document.body).getByRole('button', { name: 'tenants.permissions.teamChat.save' }));

        expect(onPoliciesChange).toHaveBeenCalledTimes(1);
        expect(Object.keys(onPoliciesChange.mock.calls[0][0]).sort()).toEqual([FEATURES[1], FEATURES[3]].sort());
    });

    it('"Abbrechen" closes without writing', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPolicyChange })} />);

        await user.click(configure());
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        await user.click(valueButton(TEAM_VIDEO, teamChatDialog() as HTMLElement));
        await user.click(within(document.body).getByRole('button', { name: 'tenants.permissions.teamChat.cancel' }));

        await waitFor(() => expect(teamChatDialog()).toBeNull());
        expect(onPolicyChange).not.toHaveBeenCalled();
    });

    it.each<Level>(['platform', 'tenant', 'agency'])(
        '%s: "Konfigurieren" waits for the master switch',
        (policyLevel) => {
            render(
                <PermissionsSettingsView
                    {...baseProps({
                        policyLevel,
                        permissionPolicies: { [TEAM_CHAT]: policy(false, 'SUGGESTED', false) },
                    })}
                />,
            );

            expect(configure()).toBeDisabled();
            expect(
                within(teamChatSection()).getByText('tenants.permissions.teamChat.configureNeedsMaster'),
            ).toBeVisible();
        },
    );

    it('a requirement that arrives while the dialog is open wins over a draft and is not saved', async () => {
        const user = userEvent.setup();
        const onPoliciesChange = vi.fn();
        const props = baseProps({ policyLevel: 'agency', onPoliciesChange });
        const { rerender } = render(<PermissionsSettingsView {...props} />);

        await user.click(configure());
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        await user.click(valueButton(TEAM_VIDEO, teamChatDialog() as HTMLElement));
        await user.click(valueButton(FEATURES[1], teamChatDialog() as HTMLElement));
        rerender(
            <PermissionsSettingsView
                {...props}
                permissionPolicies={{ [TEAM_VIDEO]: policy(true, 'ENFORCED', true) }}
            />,
        );

        expect(valueButton(TEAM_VIDEO, teamChatDialog() as HTMLElement)).toBeDisabled();
        await user.click(within(document.body).getByRole('button', { name: 'tenants.permissions.teamChat.save' }));
        expect(onPoliciesChange).toHaveBeenCalledTimes(1);
        expect(Object.keys(onPoliciesChange.mock.calls[0][0])).toEqual([FEATURES[1]]);
    });

    it.each([
        ['on: shown, locked', true],
        ['off: not listed (ORISO-Frontend#3119)', false],
    ])('centre: a Träger requirement %s in the dialog', async (_name, value) => {
        const user = userEvent.setup();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    policyLevel: 'agency',
                    permissionPolicies: { [TEAM_VIDEO]: policy(value, 'ENFORCED', true) },
                })}
            />,
        );

        await user.click(configure());
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        const dialogEl = teamChatDialog() as HTMLElement;
        if (value) expect(valueButton(TEAM_VIDEO, dialogEl)).toBeDisabled();
        else expect(dialogEl.querySelector(`[data-feature-policy="${TEAM_VIDEO}"]`)).toBeNull();
    });
});

/**
 * Frank, 2026-11-23/24: "Team-Chat läuft nach der Annahme weiter" lives in the Team-Chat dialog, off by default,
 * with the same "Anpassbar"/"Vorgabe" as the features, and asks about data protection before it goes on.
 */
describe('Team-Chat continues after acceptance', () => {
    const AFTER = 'featureTeamDiscussionAfterAcceptEnabled';
    const CONFIRM = 'tenants.permissions.teamChat.afterAccept.confirm.confirm';
    const CANCEL = 'tenants.permissions.teamChat.afterAccept.confirm.cancel';
    const SAVE = 'tenants.permissions.teamChat.save';
    // The pages seed every level with the platform preset, where this is off.
    const presetOff = { initialValues: { settings: { [AFTER]: false } } };
    const tile = () => within(screen.getByTestId('chat-type-card-oneOnOne')).getByTestId('team-chat-box');
    const teamChatDialog = () => document.querySelector<HTMLElement>('[data-testid="team-chat-dialog"]');
    const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(within(tile()).getByRole('button', { name: 'tenants.permissions.teamChat.configure' }));
        await waitFor(() => expect(teamChatDialog()).not.toBeNull());
        return teamChatDialog() as HTMLElement;
    };

    it('is not in the box, is off by default in the teamDialog and explains both states', async () => {
        const user = userEvent.setup();
        render(<PermissionsSettingsView {...baseProps(presetOff)} />);

        expect(tile().querySelector(`[data-feature-policy="${AFTER}"]`)).toBeNull();
        const teamDialog = await openDialog(user);
        expect(valueButton(AFTER, teamDialog)).toHaveAttribute('aria-pressed', 'false');
        expect(within(teamDialog).getByText('tenants.permissions.teamChat.afterAccept.description')).toBeVisible();
    });

    it.each<Level>(['platform', 'tenant', 'agency'])(
        '%s: switching it on asks about data protection first, and only "confirm" + "Speichern" saves',
        async (policyLevel) => {
            const user = userEvent.setup();
            const onPolicyChange = vi.fn();
            render(<PermissionsSettingsView {...baseProps({ ...presetOff, onPolicyChange, policyLevel })} />);
            const teamDialog = await openDialog(user);

            await user.click(valueButton(AFTER, teamDialog));
            await user.click(await screen.findByRole('button', { name: CANCEL }));
            expect(valueButton(AFTER, teamDialog)).toHaveAttribute('aria-pressed', 'false');

            await user.click(valueButton(AFTER, teamDialog));
            await user.click(await screen.findByRole('button', { name: CONFIRM }));
            expect(valueButton(AFTER, teamDialog)).toHaveAttribute('aria-pressed', 'true');
            expect(onPolicyChange).not.toHaveBeenCalled();
            await user.click(within(document.body).getByRole('button', { name: SAVE }));
            expect(onPolicyChange).toHaveBeenCalledWith(AFTER, expect.objectContaining({ value: true }));
        },
    );

    it('switching it off never asks', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({ onPolicyChange, permissionPolicies: { [AFTER]: policy(true, 'SUGGESTED', false) } })}
            />,
        );

        const teamDialog = await openDialog(user);
        await user.click(valueButton(AFTER, teamDialog));
        expect(screen.queryByRole('button', { name: CONFIRM })).toBeNull();
        await user.click(within(document.body).getByRole('button', { name: SAVE }));
        expect(onPolicyChange).toHaveBeenCalledWith(AFTER, { value: false, mode: 'SUGGESTED', inherited: false });
    });

    it('platform: has the same requirement lock as the master', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'platform',
                    permissionPolicies: { [AFTER]: policy(false) },
                })}
            />,
        );

        const teamDialog = await openDialog(user);
        await user.click(lockOrNull(AFTER, teamDialog) as HTMLElement);
        await user.click(within(document.body).getByRole('button', { name: SAVE }));
        expect(onPolicyChange).toHaveBeenCalledWith(AFTER, { value: false, mode: 'ENFORCED', inherited: false });
    });

    it('agency: a Träger requirement locks it', async () => {
        const user = userEvent.setup();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    policyLevel: 'agency',
                    permissionPolicies: { [AFTER]: policy(true, 'ENFORCED', true) },
                })}
            />,
        );

        const teamDialog = await openDialog(user);
        expect(valueButton(AFTER, teamDialog)).toBeDisabled();
        expect(lockOrNull(AFTER, teamDialog)).toBeNull();
    });
});

describe('Group-chat umbrella follows the group tiles', () => {
    it.each<Level>(['platform', 'tenant'])(
        '%s: switching the last group tile off turns the umbrella off',
        async (policyLevel) => {
            const user = userEvent.setup();
            const onPolicyChange = vi.fn();
            render(
                <PermissionsSettingsView
                    {...baseProps({
                        onPolicyChange,
                        policyLevel,
                        permissionPolicies: {
                            [CIRCLES]: policy(true),
                            [INTERNAL]: policy(false),
                            [UMBRELLA]: policy(true),
                        },
                    })}
                />,
            );

            await user.click(valueButton(CIRCLES, screen.getByTestId('chat-type-card-group')));
            expect(onPolicyChange).toHaveBeenNthCalledWith(1, CIRCLES, { value: false, mode: 'SUGGESTED' });
            expect(onPolicyChange).toHaveBeenNthCalledWith(2, UMBRELLA, {
                value: false,
                mode: 'SUGGESTED',
                inherited: false,
            });
        },
    );

    it('agency: writes the centre value, never a requirement', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'agency',
                    permissionPolicies: {
                        [CIRCLES]: policy(false),
                        [INTERNAL]: policy(false),
                        [UMBRELLA]: policy(false),
                    },
                })}
            />,
        );

        await user.click(valueButton(INTERNAL, screen.getByTestId('chat-type-card-groupInternal')));
        expect(onPolicyChange).toHaveBeenCalledWith(UMBRELLA, { value: true, mode: 'SUGGESTED', inherited: false });
    });

    it('leaves the umbrella alone while it is locked from above, or already matches', async () => {
        const user = userEvent.setup();
        const onPolicyChange = vi.fn();
        render(
            <PermissionsSettingsView
                {...baseProps({
                    onPolicyChange,
                    policyLevel: 'tenant',
                    permissionPolicies: {
                        [CIRCLES]: policy(true),
                        [INTERNAL]: policy(true),
                        [UMBRELLA]: policy(true, 'ENFORCED', true),
                    },
                })}
            />,
        );

        await user.click(valueButton(CIRCLES, screen.getByTestId('chat-type-card-group')));
        await user.click(valueButton(INTERNAL, screen.getByTestId('chat-type-card-groupInternal')));
        expect(onPolicyChange.mock.calls.map(([field]) => field)).toEqual([CIRCLES, INTERNAL]);
    });
});

describe('Träger call permission follows the call switches', () => {
    const allCallsOff = {
        featureCallsEnabled: policy(true),
        featureVideoCallsOneOnOneChatsEnabled: policy(true),
        featureAudioCallsOneOnOneChatsEnabled: policy(false),
        featureVideoCallsAnonymousChatsEnabled: policy(false),
        featureAudioCallsAnonymousChatsEnabled: policy(false),
        featureVideoCallsGroupChatsEnabled: policy(false),
        featureAudioCallsGroupChatsEnabled: policy(false),
    };
    const callsPermission = (stored: boolean | undefined = true) => ({ stored, follow: vi.fn() });

    it('reports "no calls" when the last call switch goes off, and "calls" when one comes back', async () => {
        const user = userEvent.setup();
        const calls = callsPermission();
        const { rerender } = render(
            <PermissionsSettingsView {...baseProps({ callsPermission: calls, permissionPolicies: allCallsOff })} />,
        );
        const mail = screen.getByTestId('chat-type-card-oneOnOne');

        await user.click(valueButton('featureVideoCallsOneOnOneChatsEnabled', mail));
        expect(calls.follow).toHaveBeenLastCalledWith(false, 'featureVideoCallsOneOnOneChatsEnabled');

        rerender(
            <PermissionsSettingsView
                {...baseProps({
                    callsPermission: calls,
                    permissionPolicies: { ...allCallsOff, featureVideoCallsOneOnOneChatsEnabled: policy(false) },
                })}
            />,
        );
        await user.click(
            valueButton('featureAudioCallsOneOnOneChatsEnabled', screen.getByTestId('chat-type-card-oneOnOne')),
        );
        expect(calls.follow).toHaveBeenLastCalledWith(true, 'featureAudioCallsOneOnOneChatsEnabled');
    });

    it('does not report for switches that do not concern calls', async () => {
        const user = userEvent.setup();
        const calls = callsPermission();
        render(<PermissionsSettingsView {...baseProps({ callsPermission: calls, permissionPolicies: allCallsOff })} />);

        await user.click(valueButton('featureThreadsOneOnOneEnabled', screen.getByTestId('chat-type-card-oneOnOne')));
        expect(calls.follow).not.toHaveBeenCalled();
    });

    it('says on the tile that offers calls when the stored permission is off, and aligns it on request', async () => {
        const user = userEvent.setup();
        const calls = callsPermission(false);
        render(<PermissionsSettingsView {...baseProps({ callsPermission: calls, permissionPolicies: allCallsOff })} />);

        const mail = screen.getByTestId('chat-type-card-oneOnOne');
        expect(mail.querySelector('[data-legacy-notice="calls"]')).not.toBeNull();
        expect(screen.getByTestId('chat-type-card-group').querySelector('[data-legacy-notice="calls"]')).toBeNull();
        await user.click(within(mail).getByRole('button', { name: 'tenants.permissions.legacyNotice.calls.action' }));
        expect(calls.follow).toHaveBeenCalledWith(true);
    });

    it('says nothing where the page cannot write the permission, or it is on', () => {
        const { rerender } = render(<PermissionsSettingsView {...baseProps({ permissionPolicies: allCallsOff })} />);
        expect(document.querySelector('[data-legacy-notice="calls"]')).toBeNull();

        rerender(
            <PermissionsSettingsView
                {...baseProps({ callsPermission: callsPermission(true), permissionPolicies: allCallsOff })}
            />,
        );
        expect(document.querySelector('[data-legacy-notice="calls"]')).toBeNull();
    });
});

describe('Existing group-chat umbrella that contradicts the tiles', () => {
    it.each<Level>(['platform', 'tenant', 'agency'])(
        '%s: says so on the group tile that is on, and aligns it with one write',
        async (policyLevel) => {
            const user = userEvent.setup();
            const onPolicyChange = vi.fn();
            render(
                <PermissionsSettingsView
                    {...baseProps({
                        onPolicyChange,
                        policyLevel,
                        permissionPolicies: {
                            [CIRCLES]: policy(true),
                            [INTERNAL]: policy(false),
                            [UMBRELLA]: policy(false),
                        },
                    })}
                />,
            );

            expect(onPolicyChange).not.toHaveBeenCalled();
            expect(
                screen.getByTestId('chat-type-card-groupInternal').querySelector('[data-legacy-notice="groupChat"]'),
            ).toBeNull();
            const group = screen.getByTestId('chat-type-card-group');
            await user.click(
                within(group).getByRole('button', { name: 'tenants.permissions.legacyNotice.groupChat.action' }),
            );
            expect(onPolicyChange).toHaveBeenCalledTimes(1);
            expect(onPolicyChange).toHaveBeenCalledWith(UMBRELLA, { value: true, mode: 'SUGGESTED', inherited: false });
        },
    );

    it('says nothing while the umbrella is locked from above', () => {
        render(
            <PermissionsSettingsView
                {...baseProps({
                    permissionPolicies: {
                        [CIRCLES]: policy(true),
                        [INTERNAL]: policy(false),
                        [UMBRELLA]: policy(false, 'ENFORCED', true),
                    },
                })}
            />,
        );
        expect(document.querySelector('[data-legacy-notice="groupChat"]')).toBeNull();
    });
});

describe('Supervision dialog on a page that saves fields together', () => {
    it('saves the changed features as one request', async () => {
        const user = userEvent.setup();
        const onPoliciesChange = vi.fn();
        const onPolicyChange = vi.fn();
        render(<PermissionsSettingsView {...baseProps({ onPolicyChange, onPoliciesChange })} />);

        await user.click(
            within(supervisionTile()).getByRole('button', { name: 'tenants.permissions.supervision.configure' }),
        );
        await waitFor(() => expect(dialog()).not.toBeNull());
        await user.click(valueButton(SUPERVISION_VIDEO, dialog() as HTMLElement));
        await user.click(valueButton('featureThreadsSupervisionChatsEnabled', dialog() as HTMLElement));
        await user.click(within(document.body).getByRole('button', { name: 'tenants.permissions.supervision.save' }));

        expect(onPolicyChange).not.toHaveBeenCalled();
        expect(onPoliciesChange).toHaveBeenCalledTimes(1);
        expect(Object.keys(onPoliciesChange.mock.calls[0][0]).sort()).toEqual([
            'featureThreadsSupervisionChatsEnabled',
            SUPERVISION_VIDEO,
        ]);
    });
});
