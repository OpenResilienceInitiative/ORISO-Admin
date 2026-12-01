import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AssistantIdentity } from './components/AssistantIdentity';
import { PermissionAction } from '../../../enums/PermissionAction';
import { Resource } from '../../../enums/Resource';
import { CardGrid } from '../../CardGrid';
import { ReadOnlyHintContext } from '../../CardEditable/ReadOnlyHintContext';
import { useAppearanceEditingRights } from '../../../hooks/useAppearanceEditingRights.hook';
import { useTenantData } from '../../../hooks/useTenantData.hook';
import { useUserPermissions } from '../../../hooks/useUserPermission';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { EditingRightsCard } from './components/EditingRightsCard';
import { Languages } from './components/Languages';
import { LogoAndFavicon } from './components/LogoAndFavicon';
import { NameAndSlogan } from './components/NameAndSlogan';
import { OwnTenantInformation } from '../OwnTenantInformation';
import { TraegerContactPersonTile } from '../../../pages/Tenants/Edit/General/TraegerContactPersonTile';
import { ThemeBuilder } from './components/ThemeBuilder';
import { TypeOfLanguage } from './components/TypeOfLanguage';
import { resolveTenantId } from '../../../utils/resolveTenantId';
import styles from './styles.module.scss';

/**
 * Which card group the page renders. The settings tab bar splits master data and appearance
 * into two tabs (Figma Admin.ORISO node 465-27854), so the page must be able to render either
 * half; `all` keeps the combined deck for embedders like the per-tenant theme-settings page.
 */
export type GeneralSettingsSection = 'all' | 'appearance' | 'masterData';

type GeneralSettingsTile =
    | 'logoAndFavicon'
    | 'assistantIdentity'
    | 'languages'
    | 'themeBuilder'
    | 'leadingTiles'
    | 'nameAndSlogan'
    | 'typeOfLanguage'
    | 'editingRights';

/** The tiles of the appearance tab, top to bottom, left to right. Moving a tile is moving its name. */
export const APPEARANCE_TILE_ORDER: GeneralSettingsTile[] = [
    'logoAndFavicon',
    'assistantIdentity',
    'languages',
    'themeBuilder',
];

/** The tiles of the master data tab; `leadingTiles` are the ones the embedding page brings along. */
export const MASTER_DATA_TILE_ORDER: GeneralSettingsTile[] = [
    'leadingTiles',
    'nameAndSlogan',
    'typeOfLanguage',
    'editingRights',
];

interface AppearanceSwitchFormData {
    tenantAdminControls?: { allowedPermissionToggles?: { appearance?: boolean } };
}

interface GeneralSettingsProps {
    tenantId?: string;
    section?: GeneralSettingsSection;
    /**
     * Tiles the embedding page puts first in the master data raster (`CardGrid.Item`s). The
     * platform admin's Träger edit page adds its Trägerinformationen card this way, so it sits in
     * the same raster as the tiles next to it instead of in a grid of its own.
     */
    leadingTiles?: ReactNode;
}

export const GeneralSettings = ({ tenantId, section = 'all', leadingTiles }: GeneralSettingsProps) => {
    const { t } = useTranslation();
    const { data } = useTenantData();
    const finalTenantId = resolveTenantId(tenantId, data?.id);
    const { can } = useUserPermissions();
    const { isSuperAdmin } = useUserRoles();
    const showAppearance = section === 'all' || section === 'appearance';
    const showMasterData = section === 'all' || section === 'masterData';
    const { editable, isLoading: rightsLoading, save } = useAppearanceEditingRights(finalTenantId);
    // An organisation admin edits only once the tenant service has said so: unknown counts as locked.
    const readOnly = !isSuperAdmin && editable !== true;
    const onSaveTenantAdminControls = (
        formData: Partial<AppearanceSwitchFormData>,
        options?: { onError?: () => void },
    ) => {
        save(formData.tenantAdminControls?.allowedPermissionToggles?.appearance !== false, options);
    };
    const tiles: Record<GeneralSettingsTile, ReactNode> = {
        logoAndFavicon: (
            <CardGrid.Item tourTarget="appearance-logoAndFavicon" span={3}>
                <LogoAndFavicon tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        assistantIdentity: (
            <CardGrid.Item tourTarget="appearance-assistantIdentity" span={3}>
                <AssistantIdentity tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        languages: can(PermissionAction.Update, Resource.Language) && (
            <CardGrid.Item tourTarget="appearance-languages">
                <Languages tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        themeBuilder: (
            <CardGrid.Item tourTarget="appearance-themeBuilder" span={2}>
                <ThemeBuilder tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        // The platform admin's Träger page brings its own editable card and the Träger default contact
        // person; a Träger admin on their own settings page gets the same information, editable with
        // the tenant update permission (ORISO-Admin#1466), and sets the default contact person here
        // (ORISO-Admin#1534). The contact tile decides itself who may see or edit it.
        leadingTiles:
            leadingTiles ??
            (!isSuperAdmin && (
                <>
                    <CardGrid.Item>
                        <OwnTenantInformation />
                    </CardGrid.Item>
                    {Number(finalTenantId) > 0 && (
                        <CardGrid.Item>
                            <TraegerContactPersonTile tenantId={Number(finalTenantId)} />
                        </CardGrid.Item>
                    )}
                </>
            )),
        nameAndSlogan: (
            <CardGrid.Item>
                <NameAndSlogan tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        typeOfLanguage: can(PermissionAction.Update, Resource.Language) && (
            <CardGrid.Item>
                <TypeOfLanguage tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        editingRights: (
            <CardGrid.Item>
                <EditingRightsCard
                    allowEdit={isSuperAdmin && editable !== undefined}
                    readOnlyAccess={!isSuperAdmin}
                    editable={editable}
                    isLoading={rightsLoading}
                    onSave={onSaveTenantAdminControls}
                />
            </CardGrid.Item>
        ),
    };
    const order = [...(showAppearance ? APPEARANCE_TILE_ORDER : []), ...(showMasterData ? MASTER_DATA_TILE_ORDER : [])];

    // A locked tile names who can release it: the platform admins' switch on the master data tab.
    const readOnlyHint = readOnly ? t('settings.masterData.editable.readOnlyHint') : undefined;

    return (
        <div className={styles.appearancePage}>
            <ReadOnlyHintContext.Provider value={readOnlyHint}>
                <CardGrid raster>
                    {order.map((tile) => (
                        <Fragment key={tile}>{tiles[tile]}</Fragment>
                    ))}
                </CardGrid>
            </ReadOnlyHintContext.Provider>
        </div>
    );
};
