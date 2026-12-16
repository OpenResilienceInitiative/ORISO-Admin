import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, fn, screen, userEvent, within } from 'storybook/test';
import {
    applyClientConsentPolicy,
    applyExplanationLevel,
    applyMaxAccessDuration,
    applyNotificationTemplate,
} from './caseHandoverCardUtils';
import { changeRule, toRows, type Rule } from './handoverPolicies';
import { handoverExample, mergeStoryRules, shippedTemplates, storyTemplatesFor } from './handoverStoryData';
import { walkThroughTileHelp } from '../../../../TileHelp/tileHelpStory.matrix';
import { CaseHandoverCardView, type CaseHandoverCardViewProps } from './CaseHandoverCardView';
import type { CaseHandoverReasonPolicy } from '../../../../../types/caseHandoverReasonPolicy';
import { PermissionsStoryFrame } from '../PermissionsStoryFrame';

const adviceNotificationTemplates = shippedTemplates.ADVICE_REQUESTED;

// The four neutral codes UserService serves since US#1245.
const policies: CaseHandoverReasonPolicy[] = [
    {
        code: 'ADVICE_REQUESTED',
        label: 'Advice requested',
        clientConsentRequired: true,
        clientConsent: { value: 'OPT_IN', mode: 'SUGGESTED' },
        accessAllowed: true,
        enabled: true,
        displayOrder: 10,
        policyAuthority: 'platform-admin-default-case-handover-policy',
        maxAccessDurationMinutes: 180,
        clientNotificationTemplates: adviceNotificationTemplates,
    },
    {
        code: 'PLANNED_ABSENCE',
        clientNotificationTemplates: shippedTemplates.PLANNED_ABSENCE,
        label: 'Planned absence',
        clientConsentRequired: false,
        clientConsent: { value: 'NONE', mode: 'SUGGESTED' },
        accessAllowed: true,
        enabled: true,
        displayOrder: 20,
        policyAuthority: 'platform-admin-default-case-handover-policy',
    },
    {
        code: 'UNPLANNED_ABSENCE',
        label: 'Unplanned absence',
        clientConsentRequired: false,
        clientConsent: { value: 'OPT_OUT', mode: 'SUGGESTED' },
        accessAllowed: true,
        enabled: true,
        displayOrder: 40,
        policyAuthority: 'platform-admin-default-case-handover-policy',
        clientNotificationTemplates: shippedTemplates.UNPLANNED_ABSENCE,
    },
    {
        code: 'ASSIGNMENT_ENDED',
        clientNotificationTemplates: shippedTemplates.ASSIGNMENT_ENDED,
        label: 'Assignment ended',
        clientConsentRequired: false,
        clientConsent: { value: 'OPT_OUT', mode: 'ENFORCED' },
        accessAllowed: true,
        enabled: true,
        displayOrder: 50,
        policyAuthority: 'platform-admin-default-case-handover-policy',
    },
];

// TenantService still stores its policies under the retired codes; same rows, old keys.
const RETIRED_CODES: Record<string, string> = {
    ADVICE_REQUESTED: 'COUNSELLOR_ASKED_FOR_ADVICE',
    PLANNED_ABSENCE: 'COUNSELLOR_ON_HOLIDAY',
    UNPLANNED_ABSENCE: 'COUNSELLOR_IS_ILL',
    ASSIGNMENT_ENDED: 'COUNSELLOR_LEFT',
};
const retiredCodePolicies = policies.map((policy) => ({ ...policy, code: RETIRED_CODES[policy.code] }));

// The review never sends a request to an external translation service.
const previewTranslation = async (code: string, language?: keyof typeof adviceNotificationTemplates) =>
    language ? storyTemplatesFor(code)?.[language] : undefined;

const sampleRules = (inherited = false) => handoverExample(policies, inherited);

// Mirror the container's controlled inputs, including stories that start with an open menu.
function InteractiveCard(args: CaseHandoverCardViewProps) {
    const [menu, setMenu] = useState(args.openPolicyMenu);
    const [rules, setRules] = useState(args.rules);
    const [legacyRows, setLegacyRows] = useState(args.policies);
    const rows = rules ? toRows(rules) : legacyRows;
    const update = (code: string, field: Rule, next: CaseHandoverReasonPolicy[]) => {
        if (!rules || !args.rules) {
            setLegacyRows(next);
            return;
        }
        const patch = changeRule(
            rules,
            code,
            field,
            'edit',
            next.find((row) => row.code === code),
        );
        setRules(mergeStoryRules(rules, patch, args.rules));
    };
    return (
        <CaseHandoverCardView
            {...args}
            policies={rows}
            rules={rules}
            openPolicyMenu={menu}
            onOpenPolicyMenu={setMenu}
            onChangeRule={
                args.onChangeRule &&
                ((code, field, change) => {
                    args.onChangeRule?.(code, field, change);
                    if (rules && args.rules)
                        setRules(mergeStoryRules(rules, changeRule(rules, code, field, change), args.rules));
                })
            }
            onClientConsentPolicyChange={(code, consent) => {
                args.onClientConsentPolicyChange(code, consent);
                update(code, 'clientConsent', applyClientConsentPolicy(rows, code, consent));
            }}
            onExplanationLevelChange={
                args.onExplanationLevelChange &&
                ((code, level) => {
                    args.onExplanationLevelChange?.(code, level);
                    update(code, 'explanationLevel', applyExplanationLevel(rows, code, level));
                })
            }
            onMaxAccessDurationChange={(code, minutes) => {
                args.onMaxAccessDurationChange(code, minutes);
                update(code, 'maxAccessDurationMinutes', applyMaxAccessDuration(rows, code, minutes));
            }}
            onNotificationTemplateChange={(code, language, text) => {
                args.onNotificationTemplateChange(code, language, text);
                update(code, 'clientNotificationTemplates', applyNotificationTemplate(rows, code, language, text));
            }}
        />
    );
}

const meta = {
    title: 'Settings/Einstellungen/Funktionszugriff/CaseHandoverCard',
    id: 'organisms-permissions-casehandovercard',
    component: CaseHandoverCardView,
    render: (args) => <InteractiveCard {...args} />,
    parameters: {
        layout: 'padded',
        design: {
            type: 'figma',
            url: 'https://www.figma.com/design/QfsgojtHQzBjbzU3Im9Cet/Admin.ORISO?node-id=899-26642',
        },
    },
    args: {
        onFeaturePolicyChange: () => undefined,
        onClientConsentPolicyChange: () => undefined,
        onExplanationLevelChange: () => undefined,
        onNotificationTemplateChange: () => undefined,
        onMaxAccessDurationChange: () => undefined,
    },
    decorators: [
        (Story, context) =>
            context.args.embedded ? (
                <Story />
            ) : (
                <PermissionsStoryFrame>
                    <Story />
                </PermissionsStoryFrame>
            ),
    ],
} satisfies Meta<typeof CaseHandoverCardView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin editing the case-handover ("Fallübergabe") policy: master
 *  policy, per-reason client-consent policies and the per-language notification
 *  templates are live. The reason explains the original counsellor’s role. */
export const Editable: Story = {
    args: {
        policies,
        onTranslateTemplates: previewTranslation,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const languageTabs = within(
            canvas.getByRole('tablist', {
                name: /Sprachen der Systembenachrichtigung|System notification languages/i,
            }),
        ).getAllByRole('tab');
        await expect(languageTabs).toHaveLength(7);
        await languageTabs.reduce(async (previousTab, tab) => {
            await previousTab;
            await userEvent.click(tab);
            const input = canvas.getByTestId('case-handover-template-input') as HTMLTextAreaElement;
            await expect(input.value).toContain('{{newAdvisor}}');
            await expect(input.value).toContain('{{duration}}');
        }, Promise.resolve());
        await userEvent.click(languageTabs[0]);
    },
};

export const HelpSlideshow: Story = {
    ...Editable,
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 4),
};

/** The shape GET /service/users/case-handover/reason-policies really answers:
 *  `clientConsent` as the bare enum string, the mode beside it in `clientConsentMode`
 *  (`CaseHandoverService.CaseHandoverReason`) — not the policy object the card writes.
 *  Reading only the object shape is what made a saved Opt-Out look discarded after a
 *  reload (UserService #1131). Every row here is a stored, non-default value. */
export const StoredPolicyAsReturnedByTheUserService: Story = {
    args: {
        policies: [
            {
                code: 'ADVICE_REQUESTED',
                label: 'Rat benötigt',
                clientConsent: 'OPT_OUT' as unknown as CaseHandoverReasonPolicy['clientConsent'],
                clientConsentMode: 'ENFORCED',
                clientConsentRequired: false,
                accessAllowed: true,
                enabled: true,
                displayOrder: 10,
                policyAuthority: 'tenant-admin-case-handover-policy',
                maxAccessDurationMinutes: 90,
                clientNotificationTemplates: adviceNotificationTemplates,
            },
            {
                code: 'PLANNED_ABSENCE',
                label: 'Geplant verhindert',
                clientConsent: 'OPT_IN' as unknown as CaseHandoverReasonPolicy['clientConsent'],
                clientConsentMode: 'SUGGESTED',
                clientConsentRequired: true,
                accessAllowed: true,
                enabled: true,
                displayOrder: 20,
                policyAuthority: 'tenant-admin-case-handover-policy',
            },
        ],
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvas.getByRole('button', {
                name: /(Immediately, can object|Sofort, Widerspruch möglich)/i,
            }),
        ).toBeVisible();
        await expect(canvas.getByDisplayValue(/1 h 30 min/)).toBeVisible();

        await userEvent.click(canvas.getByRole('tab', { name: 'Geplant verhindert' }));
        await expect(
            canvas.getByRole('button', {
                name: /(Only after consent|Erst nach Zustimmung)/i,
            }),
        ).toBeVisible();
    },
};

/** Policies keyed by the retired codes (TenantService) render exactly like the neutral ones:
 *  same labels, the advice time limit and the implicit counsellor consent stay visible. */
export const RetiredCodesFromTenantService: Story = {
    args: {
        policies: retiredCodePolicies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const reasonTabs = within(
            canvas.getByRole('tablist', { name: /Übergabegründe|Handover reasons/i }),
        ).getAllByRole('tab');
        await expect(reasonTabs.map((tab) => tab.textContent)).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/Rat benötigt|Advice needed/),
                expect.stringMatching(/Ungeplant verhindert|Unplanned unavailability/),
            ]),
        );
        await expect(canvas.getByDisplayValue(/3 h/)).toBeVisible();
        await expect(canvas.getByText(/bittet selbst um Rat|by asking for advice/i)).toBeVisible();
    },
};

/** Read-only: a BST admin (no Träger write access) sees the Träger's rules with every control
 *  disabled and a plain note that the Träger administration sets them (FE#1725). */
export const ReadOnly: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: false,
        moduleEnabled: true,
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('case-handover-read-only-note')).toHaveTextContent(
            /Träger-Administration|Träger administration/,
        );
        await expect(
            canvas.getByRole('button', {
                name: /(Zustimmung der ratsuchenden Person|Consent from the advice seeker).*(Beteiligung auswählen|Choose how)/i,
            }),
        ).toBeDisabled();
    },
};

/** Save failed (FE#1725): the error says so and the admin's edit stays visible; "Try again"
 *  resends it. No silent rollback. */
export const SaveFailed: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        onRetrySave: fn(),
    },
    // The container passes the translated text; the story does the same in the active locale.
    render: function SaveFailedStory(args) {
        const { t } = useTranslation();
        return <InteractiveCard {...args} saveError={t('tenants.permissions.card.caseHandover.saveFailed.other')} />;
    },
    play: async ({ args }) => {
        const alert = await screen.findByTestId('case-handover-save-error');
        await expect(alert).toHaveTextContent(/Nicht gespeichert|Not saved/);
        await userEvent.click(within(alert).getByRole('button', { name: /Erneut versuchen|Try again/i }));
        await expect(args.onRetrySave).toHaveBeenCalled();
    },
};

export const PlatformDefaults: Story = {
    args: {
        onTranslateTemplates: previewTranslation,
        policies: toRows(sampleRules()),
        rules: sampleRules(),
        policyLevel: 'platform',
        canEdit: true,
        isLoading: false,
        moduleEnabled: true,
        onChangeRule: fn(),
        onClientConsentPolicyChange: fn(),
        embedded: true,
    },
    play: async ({ canvas, args }) => {
        const lock = canvas.getByRole('button', { name: /Begründungstext.*Anpassbar|Explanation.*Adjustable/i });
        await expect(lock.scrollWidth).toBeLessThanOrEqual(lock.clientWidth);
        await userEvent.click(canvas.getByRole('tab', { name: /Russisch|Russian/ }));
        const action = canvas.getByTestId('case-handover-template-translate');
        await expect(action.parentElement).toBe(
            canvas.getByRole('tab', { name: /Russisch|Russian/ }).parentElement?.parentElement,
        );
        const translate = within(action).getByRole('button');
        await expect(translate).toHaveTextContent(/^$/);
        await expect(translate).toHaveAccessibleName(/Russisch|Russian/);
        await expect(translate.getBoundingClientRect().width).toBe(32);
        await userEvent.click(translate);
        await expect(await canvas.findByTestId('case-handover-template-preview')).toHaveTextContent('{{duration}}');
        await userEvent.click(canvas.getByRole('button', { name: /Verwerfen|Discard/ }));
        await expect(canvas.getByTestId('case-handover-template-input')).toBeEnabled();
        await userEvent.click(canvas.getByRole('tab', { name: /Geplant verhindert|Planned unavailability/ }));
        await expect(canvas.getByText(/abwesende Beratungsperson|absent counsellor/)).toBeVisible();
        await userEvent.click(canvas.getByRole('tab', { name: /Französisch|French/ }));
        await expect(canvas.getByTestId('case-handover-template-input')).toHaveValue(
            shippedTemplates.PLANNED_ABSENCE.fr,
        );
        await userEvent.click(canvas.getByRole('tab', { name: /Deutsch|German/ }));
        await userEvent.click(canvas.getByRole('button', { name: /Beteiligung auswählen|Choose how/ }));
        const silent = canvas.getByRole('button', { name: /^Stille Übergabe$|^Silent handover$/ });
        await expect(silent).toHaveAccessibleDescription(/keine E-Mail|no chat notification/i);
        await userEvent.click(silent);
        await expect(args.onClientConsentPolicyChange).toHaveBeenCalledWith('PLANNED_ABSENCE', {
            value: 'SILENT',
            mode: 'SUGGESTED',
        });
        await userEvent.click(canvas.getByRole('button', { name: /Beteiligung auswählen|Choose how/ }));
        await userEvent.click(
            canvas.getByRole('button', { name: /^(Sofort, Widerspruch möglich|Immediately, can object)$/ }),
        );
        await userEvent.click(canvas.getByRole('tab', { name: /Rat benötigt|Advice needed/ }));
    },
};

export const InheritedRules: Story = {
    args: {
        ...PlatformDefaults.args,
        policyLevel: 'tenant',
        rules: sampleRules(true),
        policies: toRows(sampleRules(true)),
        onChangeRule: fn(),
    },
    play: async ({ canvas, args }) => {
        await userEvent.click(
            canvas.getByRole('button', {
                name: /^(Zustimmung der ratsuchenden Person|Consent from the advice seeker).*(Als Vorgabe festlegen|Make it a requirement)/i,
            }),
        );
        await expect(args.onChangeRule).toHaveBeenCalledWith('ADVICE_REQUESTED', 'clientConsent', 'ENFORCED');
    },
};
const defaults = sampleRules();
const silentRules = mergeStoryRules(
    defaults,
    changeRule(defaults, 'ADVICE_REQUESTED', 'clientConsent', 'edit', {
        ...policies[0],
        clientConsent: { value: 'SILENT', mode: 'SUGGESTED' },
    }),
    defaults,
);
export const SilentHandover: Story = {
    args: {
        ...PlatformDefaults.args,
        rules: silentRules,
        policies: toRows(silentRules),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText(/Gespeicherte Texte|Saved templates/)).toBeVisible();
        await expect(canvas.queryByTestId('case-handover-template-input')).toBeNull();
        await userEvent.click(canvas.getByRole('tab', { name: /Ungeplant verhindert|Unplanned unavailability/i }));
        const choose = async (control: RegExp, option: RegExp, icon: string) => {
            const trigger = canvas.getByRole('button', { name: control });
            await userEvent.click(trigger);
            const choice = canvas.getByRole('button', { name: option });
            await userEvent.click(choice);
            await expect(trigger).toHaveAttribute('aria-expanded', 'false');
            await expect(trigger.querySelector('[data-icon]')).toHaveAttribute('data-icon', icon);
            await expect(trigger).toHaveAccessibleName(new RegExp(` – ${option.source.slice(1)}`));
        };
        const consent = /Beteiligung auswählen|Choose how/;
        const explanation = /Begründung auswählen|Choose explanation requirement/;
        await choose(consent, /^(Nur informieren|Inform only)$/, 'inform');
        await expect(canvas.getByTestId('case-handover-template-input')).toBeVisible();
        await choose(consent, /^(Stille Übergabe|Silent handover)$/, 'silent');
        await expect(canvas.queryByTestId('case-handover-template-input')).toBeNull();
        await choose(explanation, /^(Pflicht|Required)$/, 'switch-on');
        await expect(canvas.getByText(/vor dem Absenden|before sending the request/)).toBeVisible();
        await choose(explanation, /^(Freiwillig|Optional)$/, 'switch-off');
        await choose(explanation, /^(Aus|Off)$/, 'silent');
        await choose(consent, /^(Sofort, Widerspruch möglich|Immediately, can object)$/, 'switch-off');
        await userEvent.click(canvas.getByRole('tab', { name: /Rat benötigt|Advice needed/ }));
        await expect(canvas.queryByTestId('case-handover-template-input')).toBeNull();
    },
};

/** Every current reason the backend returns gets a tab, unknown new platform reasons included.
 *  OTHER_EMERGENCY stays hidden (Frank 2026-08-17; open product question, FE#1725). */
export const AllPlatformReasons: Story = {
    args: {
        policies: [
            ...policies,
            {
                code: 'OTHER_EMERGENCY',
                label: 'Other emergency',
                clientConsentRequired: false,
                clientConsent: { value: 'NONE', mode: 'SUGGESTED' },
                accessAllowed: false,
                enabled: true,
                displayOrder: 30,
            },
            {
                code: 'TEAM_REORGANISATION',
                label: 'Team reorganisation',
                clientConsentRequired: true,
                clientConsent: { value: 'OPT_IN', mode: 'SUGGESTED' },
                accessAllowed: true,
                enabled: true,
                displayOrder: 60,
            },
        ],
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
    },
    play: async ({ canvas }) => {
        const tabs = within(canvas.getByRole('tablist', { name: /Übergabegründe|Handover reasons/i })).getAllByRole(
            'tab',
        );
        // 4 neutral + new reason + legal-violation placeholder; emergency hidden.
        await expect(tabs).toHaveLength(6);
        await expect(canvas.queryByRole('tab', { name: /Notfall|Emergency/i })).toBeNull();
        await expect(canvas.getByRole('tab', { name: 'Team reorganisation' })).toBeVisible();
    },
};

/** Figma 1789:11645 — the master is two buttons: the round one switches the module on or off,
 * the lock makes it a requirement or leaves it adjustable. There is no menu and no info entry. */
export const MasterPolicyButtons: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        permissionPolicies: { caseHandoverEnabled: { value: true, mode: 'SUGGESTED', inherited: false } },
        onFeaturePolicyChange: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        const round = canvas.getByRole('button', {
            name: /(Active|Aktiviert) – (Deactivate|Deaktivieren)$/,
        });
        const lock = canvas.getByRole('button', {
            name: /^(Case handover active|Fallübergabe aktiv): (Adjustable|Anpassbar) – (Make it a requirement|Als Vorgabe festlegen)$/,
        });
        await expect(round).toHaveAttribute('aria-pressed', 'true');
        await expect(lock).toHaveAttribute('aria-pressed', 'false');

        await userEvent.click(round);
        await expect(args.onFeaturePolicyChange).toHaveBeenLastCalledWith('caseHandoverEnabled', {
            value: false,
            mode: 'SUGGESTED',
        });
        await userEvent.click(lock);
        await expect(args.onFeaturePolicyChange).toHaveBeenLastCalledWith('caseHandoverEnabled', {
            value: true,
            mode: 'ENFORCED',
        });
        await expect(canvas.queryByRole('button', { name: /^(More information|Weitere Informationen)$/i })).toBeNull();
    },
};

/** FE#2040: per reason, the counsellor's explanation text is off (default), optional or required. */
export const ExplanationLevelMenuOpen: Story = {
    args: {
        policies: policies.map((policy) =>
            policy.code === 'PLANNED_ABSENCE' ? { ...policy, explanationLevel: 'REQUIRED' as const } : policy,
        ),
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        openPolicyMenu: 'explanation:ADVICE_REQUESTED',
        onExplanationLevelChange: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText(/^(Explanation text|Begründungstext)$/i)).toBeVisible();
        await Promise.all(
            [/^(Off|Aus)$/i, /^(Optional|Freiwillig)$/i, /^(Required|Pflicht)$/i].map(async (name) => {
                await expect(canvas.getByRole('button', { name })).toBeVisible();
            }),
        );
        await userEvent.click(canvas.getByRole('button', { name: /^(Required|Pflicht)$/i }));
        await expect(args.onExplanationLevelChange).toHaveBeenCalledWith('ADVICE_REQUESTED', 'REQUIRED');
        await userEvent.click(
            canvas.getByRole('button', { name: /Begründung auswählen|Choose explanation requirement/ }),
        );
    },
};

export const AdviceSeekerConsentMenuOpen: Story = {
    parameters: {
        design: {
            type: 'figma',
            url: 'https://www.figma.com/design/QfsgojtHQzBjbzU3Im9Cet/Admin.ORISO?node-id=1812-12416',
        },
    },
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        rules: sampleRules(),
        openPolicyMenu: 'clientConsent:ADVICE_REQUESTED',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await Promise.all(
            [
                /^(Only after consent|Erst nach Zustimmung)$/i,
                /^(Immediately, can object|Sofort, Widerspruch möglich)$/i,
                /^(Inform only|Nur informieren)$/i,
                /^(Silent handover|Stille Übergabe)$/i,
            ].map((name) => expect(canvas.getByRole('button', { name })).toBeVisible()),
        );
    },
};

/** FE#1725 story 32: each consent option says in one sentence what the client experiences.
 *  Opt-out includes a notice and a right to object: access starts at once, the client is informed and can object. */
export const ConsentMenuWithClientImpact: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        rules: sampleRules(),
        openPolicyMenu: 'clientConsent:ADVICE_REQUESTED',
    },
    play: async ({ canvas }) => {
        const optOut = canvas.getByRole('button', {
            name: /^(Immediately, can object|Sofort, Widerspruch möglich)$/i,
        });
        await expect(optOut).toHaveAccessibleDescription(/(sofort.*widersprechen|immediately.*object)/i);
        await expect(
            canvas.getByRole('button', {
                name: /^(Only after consent|Erst nach Zustimmung)$/i,
            }),
        ).toHaveAccessibleDescription(/(vorher gefragt|asked first)/i);
        await expect(
            canvas.getByRole('button', {
                name: /^(Inform only|Nur informieren)$/i,
            }),
        ).toHaveAccessibleDescription(/(nicht gefragt|not asked)/i);
        await expect(canvas.getAllByText(/(Der Zugriff beginnt sofort|Access starts immediately)/)[0]).toBeVisible();
    },
};

/** Module switched off: per-reason consent toggles are locked while off. */
export const ModuleDisabled: Story = {
    args: {
        policies: policies.map((policy) => ({ ...policy, enabled: false })),
        isLoading: false,
        canEdit: true,
        moduleEnabled: false,
    },
};

/** Per-reason, per-language template editing: stored backend value wins over the
 *  sample copy; edits commit on blur via onNotificationTemplateChange. */
export const TemplateEditing: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        onNotificationTemplateChange: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('tab', { name: /Ungeplant verhindert|Unplanned unavailability/i }));
        const input = canvas.getByTestId('case-handover-template-input') as HTMLTextAreaElement;
        await expect(input.value).toContain('{{newAdvisor}}');
        await userEvent.clear(input);
        await userEvent.type(input, 'Neuer Text für die Übergabe.');
        await userEvent.tab();
        await expect(args.onNotificationTemplateChange).toHaveBeenCalled();
    },
};

/** "Fehlende Sprachen mit KI übersetzen" next to the language tabs: German is the source, every empty language is filled (Frank, 2026-11-24). */
export const TemplateTranslate: Story = {
    args: {
        policies: policies.map((row) =>
            row.code === 'UNPLANNED_ABSENCE'
                ? { ...row, clientNotificationTemplates: { de: shippedTemplates.UNPLANNED_ABSENCE.de } }
                : row,
        ),
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        onTranslateTemplates: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('tab', { name: /Ungeplant verhindert|Unplanned unavailability/i }));
        const row = canvas.getByTestId('case-handover-template-translate');
        await userEvent.click(within(row).getByRole('button'));
        await expect(args.onTranslateTemplates).toHaveBeenCalled();
    },
};

export const Loading: Story = {
    args: {
        policies: [],
        isLoading: true,
        canEdit: true,
        moduleEnabled: false,
    },
};

/** LOCAL view fixture: reason GET failed independently from a loaded canonical master. */
export const TenantReasonLoadFailed: Story = {
    args: {
        policies,
        isLoading: false,
        canEdit: true,
        moduleEnabled: true,
        policyLevel: 'tenant',
        permissionPolicies: { caseHandoverEnabled: { value: true, mode: 'SUGGESTED', inherited: false } },
        onFeaturePolicyChange: fn(),
        onRetryLoad: fn(),
        onClientConsentPolicyChange: fn(),
    },
    render: function ReasonLoadFailedStory(args) {
        const { t } = useTranslation();
        return <CaseHandoverCardView {...args} loadError={t('error.loading')} />;
    },
    play: async ({ canvas, args }) => {
        const row = canvas
            .getByTestId('case-handover-card')
            .querySelector<HTMLElement>('[data-feature-policy="caseHandoverEnabled"]');
        await expect(row).not.toBeNull();
        if (!row) throw new Error('Loaded canonical master missing');
        await userEvent.click(
            within(row).getByRole('button', { name: /(Active|Aktiviert) – (Deactivate|Deaktivieren)$/ }),
        );
        await expect(args.onFeaturePolicyChange).toHaveBeenCalledWith('caseHandoverEnabled', {
            value: false,
            mode: 'SUGGESTED',
        });
        await expect(args.onClientConsentPolicyChange).not.toHaveBeenCalled();
        await expect(canvas.queryByRole('tablist')).toBeNull();
        const alert = await screen.findByTestId('case-handover-card-error');
        await expect(alert).toHaveAttribute('data-severity', 'error');
        await userEvent.click(within(alert).getByRole('button', { name: /Erneut versuchen|Try again/i }));
        await expect(args.onRetryLoad).toHaveBeenCalled();
    },
};

/** Agency projection remains read-only even when the inherited master is only suggested. */
export const AgencyReasonLoadFailed: Story = {
    args: {
        ...TenantReasonLoadFailed.args,
        policyLevel: 'agency',
        permissionPolicies: { caseHandoverEnabled: { value: true, mode: 'SUGGESTED', inherited: true } },
        onFeaturePolicyChange: fn(),
        onRetryLoad: fn(),
    },
    render: TenantReasonLoadFailed.render,
    play: async ({ canvas, args }) => {
        const row = canvas
            .getByTestId('case-handover-card')
            .querySelector<HTMLElement>('[data-feature-policy="caseHandoverEnabled"]');
        await expect(row).not.toBeNull();
        if (!row) throw new Error('Loaded inherited master missing');
        await expect(within(row).getByRole('button')).toBeDisabled();
        await expect(canvas.getByTestId('case-handover-read-only-note')).toBeVisible();
        await expect(canvas.queryByRole('tablist')).toBeNull();
        await expect(args.onFeaturePolicyChange).not.toHaveBeenCalled();
        await userEvent.click(
            within(await screen.findByTestId('case-handover-card-error')).getByRole('button', {
                name: /Erneut versuchen|Try again/i,
            }),
        );
        await expect(args.onRetryLoad).toHaveBeenCalled();
    },
};
