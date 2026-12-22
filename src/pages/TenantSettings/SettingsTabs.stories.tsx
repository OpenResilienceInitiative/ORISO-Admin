import type { Meta, StoryObj } from '@storybook/react-vite';
import { Page } from '../../components/Page';
import { getSettingsTabs } from '../../constants/settingsTabs';
import { PermissionAction } from '../../enums/PermissionAction';
import { Resource } from '../../enums/Resource';
import { UserRole } from '../../enums/UserRole';

/**
 * The settings tab bar per admin level.
 *
 * Both stories render the output of the real `getSettingsTabs` resolver, so they are a visual
 * contract against the design (Figma `Admin.ORISO` node 465-27854) rather than a hand-written
 * mock that can drift from production — the tenant level lost its `Erscheinungsbild` tab exactly
 * that way (ORISO-Admin#58).
 */
const meta = {
    title: 'Organisms/SettingsTabs',
    component: Page,
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

const allowAll = () => true;

/** Level 1 — platform admin: Konfiguration · Stammdaten · Erscheinungsbild · Rechtliches · E-Mail-Server · Funktionszugriff. */
export const PlatformAdminLevel: Story = {
    render: () => (
        <Page>
            <Page.Title
                titleKey="settings.title"
                subTitleKey="settings.title.text"
                tabs={getSettingsTabs({
                    isSuperAdmin: true,
                    shouldShowThemeSettings: true,
                    can: allowAll,
                    isTenantSettingsEditEnabled: true,
                })}
            />
        </Page>
    ),
};

/** Level 2 — Träger admin: Stammdaten · Erscheinungsbild · Rechtliches · E-Mail-Server · Funktionszugriff (+ Funktionalitäten). */
export const TenantAdminLevel: Story = {
    render: () => (
        <Page>
            <Page.Title
                titleKey="settings.title"
                subTitleKey="settings.title.text"
                tabs={getSettingsTabs({
                    isSuperAdmin: false,
                    shouldShowThemeSettings: true,
                    can: allowAll,
                    isTenantSettingsEditEnabled: true,
                })}
            />
        </Page>
    ),
};

/** Level 2 without the tenant feature toggles — the pure designed set of five tabs. */
export const TenantAdminLevelWithoutFeatureToggles: Story = {
    render: () => (
        <Page>
            <Page.Title
                titleKey="settings.title"
                subTitleKey="settings.title.text"
                tabs={getSettingsTabs({
                    isSuperAdmin: false,
                    shouldShowThemeSettings: true,
                    can: (action: PermissionAction | PermissionAction[], resource: Resource) =>
                        resource === Resource.Tenant || resource === Resource.LegalText || Boolean(action),
                    isTenantSettingsEditEnabled: false,
                })}
            />
        </Page>
    ),
};

/** Beratungsstellen admin: only the read-only deletion rules (ADR-049 D4). */
export const AgencyAdminLevel: Story = {
    render: () => (
        <Page>
            <Page.Title
                titleKey="settings.title"
                subTitleKey="settings.title.text"
                tabs={getSettingsTabs({
                    isSuperAdmin: false,
                    shouldShowThemeSettings: false,
                    can: (_action: PermissionAction | PermissionAction[], resource: Resource) =>
                        resource === Resource.LegalText,
                    isTenantSettingsEditEnabled: false,
                    hasRole: (role) => [role].flat().includes(UserRole.RestrictedAgencyAdmin),
                })}
            />
        </Page>
    ),
};
