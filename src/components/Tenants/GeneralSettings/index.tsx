import { Fragment, type ReactNode } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { AssistantIdentity } from './components/AssistantIdentity';
import { AvatarSets } from './components/AvatarSets';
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
    | 'avatarSets'
    | 'nameAndSlogan'
    | 'typeOfLanguage'
    | 'editingRights';

/** The tiles of the appearance tab, top to bottom, left to right. Moving a tile is moving its name. */
export const APPEARANCE_TILE_ORDER: GeneralSettingsTile[] = [
    'logoAndFavicon',
    'assistantIdentity',
    'languages',
    'themeBuilder',
    'avatarSets',
];

/**
 * The short tiles of the master data tab, left to right. They share one row of equal columns under the
 * Träger information (or form the page on their own for the platform admin), so no tile stands in a
 * row that a tall neighbour stretches and no graphic stands in for a missing tile.
 */
export const MASTER_DATA_TILE_ORDER: GeneralSettingsTile[] = ['nameAndSlogan', 'typeOfLanguage', 'editingRights'];

/** Below this a short tile wraps onto the next row instead of squeezing (phones get one column). */
const SHORT_TILE_MIN_WIDTH = 300;

/** Columns of the short-tile row: all in one row up to three, four as two by two. */
export const shortTileColumns = (count: number) => (count === 4 ? 2 : Math.max(1, Math.min(count, 3)));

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
    /**
     * The Träger default contact person card the embedding page brings along (no `CardGrid.Item`). It
     * joins the row of short tiles under the page's leading tiles.
     */
    contactPersonTile?: ReactNode;
}

export const GeneralSettings = ({
    tenantId,
    section = 'all',
    leadingTiles,
    contactPersonTile,
}: GeneralSettingsProps) => {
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
        avatarSets: (
            <CardGrid.Item tourTarget="appearance-avatarSets" span={3}>
                <AvatarSets tenantId={finalTenantId} readOnly={readOnly} />
            </CardGrid.Item>
        ),
        nameAndSlogan: <NameAndSlogan tenantId={finalTenantId} readOnly={readOnly} />,
        typeOfLanguage: can(PermissionAction.Update, Resource.Language) && (
            <TypeOfLanguage tenantId={finalTenantId} readOnly={readOnly} />
        ),
        editingRights: (
            <EditingRightsCard
                allowEdit={isSuperAdmin && editable !== undefined}
                readOnlyAccess={!isSuperAdmin}
                editable={editable}
                isLoading={rightsLoading}
                onSave={onSaveTenantAdminControls}
            />
        ),
    };

    // A Träger admin on their own settings page sees their Träger information, editable with the tenant
    // update permission (ORISO-Admin#1466), and sets the Träger default contact person (ORISO-Admin#1534);
    // the contact tile decides itself who may see or edit it. The information spans two columns (its fields
    // split into organisation | data protection officer), the contact person takes the third: the two tall
    // tiles of the page share one row and end at about the same height.
    const ownContactPerson = Number(finalTenantId) > 0;
    const ownTraegerTiles = !leadingTiles && !isSuperAdmin && (
        <>
            <CardGrid.Item span={ownContactPerson ? 2 : 3}>
                <OwnTenantInformation />
            </CardGrid.Item>
            {ownContactPerson && (
                <CardGrid.Item>
                    <TraegerContactPersonTile tenantId={Number(finalTenantId)} />
                </CardGrid.Item>
            )}
        </>
    );
    const shortTiles = [
        ...(contactPersonTile ? [{ key: 'contactPerson', node: contactPersonTile }] : []),
        ...MASTER_DATA_TILE_ORDER.map((tile) => ({ key: tile, node: tiles[tile] })),
    ].filter(({ node }) => Boolean(node));

    // A locked tile names who can release it: the platform admins' switch on the master data tab.
    const readOnlyHint = readOnly ? t('settings.masterData.editable.readOnlyHint') : undefined;

    return (
        <div className={classNames(styles.appearancePage, { [styles.masterDataPage]: section === 'masterData' })}>
            <ReadOnlyHintContext.Provider value={readOnlyHint}>
                <CardGrid raster fillers={!showMasterData}>
                    {showAppearance &&
                        APPEARANCE_TILE_ORDER.map((tile) => <Fragment key={tile}>{tiles[tile]}</Fragment>)}
                    {showMasterData && (
                        <>
                            {leadingTiles ?? ownTraegerTiles}
                            <CardGrid.Item span={3}>
                                <CardGrid
                                    minCardWidth={SHORT_TILE_MIN_WIDTH}
                                    maxColumns={shortTileColumns(shortTiles.length)}
                                    className={styles.shortTiles}
                                >
                                    {shortTiles.map(({ key, node }) => (
                                        <CardGrid.Item key={key}>{node}</CardGrid.Item>
                                    ))}
                                </CardGrid>
                            </CardGrid.Item>
                        </>
                    )}
                </CardGrid>
            </ReadOnlyHintContext.Provider>
        </div>
    );
};
