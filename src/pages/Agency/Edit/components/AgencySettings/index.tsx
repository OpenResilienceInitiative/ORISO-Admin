import { Form } from 'antd';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useState } from 'react';
import { useFeatureContext } from '../../../../../context/FeatureContext';
import { FeatureFlag } from '../../../../../enums/FeatureFlag';
import { Gender } from '../../../../../enums/Gender';
import { convertToOptions } from '../../../../../utils/convertToOptions';
import { Option, MuiSelectField } from '../../../../../components/mui/MuiSelectField';
import { Card } from '../../../../../components/Card';
import { MuiSliderField } from '../../../../../components/mui/MuiSliderField';
import { useAgencyTopics } from '../../../../../hooks/useAgencyTopics';
import styles from './styles.module.scss';
import { CounsellingRelation } from '../../../../../enums/CounsellingRelation';
import { ReleaseToggle } from '../../../../../enums/ReleaseToggle';
import { useReleasesToggle } from '../../../../../hooks/useReleasesToggle.hook';
import { useUserRoles } from '../../../../../hooks/useUserRoles.hook';
import { searchTenantData } from '../../../../../api/tenant/searchTenantData';
import { useAppConfigContext } from '../../../../../context/useAppConfig';
import { normalizeTopicIds } from '../../../../../api/agency/normalizeTopicIds';
import { TOPIC_PERMISSION_LABEL_KEYS, TOPIC_PERMISSIONS } from '../../../../Links/inviteModel';
import { Notify } from '../../../../../components/Notify';
import { HintText } from '../../../../../components/HintText';
import { MuiSwitchField } from '../../../../../components/mui/MuiSwitchField';

interface AgencySettingsProps {
    isEditMode: boolean;
    asFields?: boolean;
}

export const AgencySettings = ({ isEditMode, asFields }: AgencySettingsProps) => {
    const [t] = useTranslation();

    const genders = Form.useWatch<Option[]>(['demographics', 'genders']) || [];
    const counsellingRelations = Form.useWatch<Option[]>('counsellingRelations') || [];

    const { isEnabled } = useFeatureContext();
    const { isSuperAdmin, isTenantScopedAdmin } = useUserRoles();
    // ORISO-Frontend#2251: a centre-owned switch only Träger and platform admins may change.
    const canEditLiveChatFurtherCounselling = isEditMode && (isSuperAdmin || isTenantScopedAdmin);
    const { isEnabled: isReleaseToggleEnabled } = useReleasesToggle();
    const [tenantsData, setTenantsData] = useState([]);
    const [tenantsFailed, setTenantsFailed] = useState(false);
    const form = Form.useFormInstance();
    const selectedTenantId = Form.useWatch('tenantId');
    const {
        perTraeger,
        data: topics,
        isLoading: isLoadingTopics,
        isError: topicsFailed,
        refetch: reloadTopics,
    } = useAgencyTopics(selectedTenantId);
    // ADR-014 amendment 2026-09-25: with the global switch on, the picker is single-select. An agency
    // that already holds several topics keeps showing them and may shed some, but cannot gain one.
    const { settings } = useAppConfigContext();
    const oneTopicPerAgency = settings.oneTopicPerAgencyEnabled === true;
    const selectedTopicIds = normalizeTopicIds(Form.useWatch('topicIds'));
    const hasLegacyTopics = oneTopicPerAgency && selectedTopicIds.length > 1;
    const topicOptions = convertToOptions(topics ?? [], 'name', 'id').map((option) =>
        hasLegacyTopics && !selectedTopicIds.includes(String(option.value)) ? { ...option, disabled: true } : option,
    );
    const gendersForList = Object.values(Gender).filter((name) => !genders.find(({ value }) => value === `${name}`));
    const counsellingRelationsForList = Object.values(CounsellingRelation).filter(
        (relation) => !counsellingRelations.find(({ value }) => value === `${relation}`),
    );

    // ORISO-Admin#1496: a new centre must not keep topics of the Träger chosen before.
    useEffect(() => {
        if (isEditMode || !perTraeger || !topics) return;
        const offered = new Set(topics.map(({ id }) => String(id)));
        const current: unknown[] = form.getFieldValue('topicIds') ?? [];
        const kept = current.filter((entry) => normalizeTopicIds([entry]).every((id) => offered.has(String(id))));
        if (kept.length !== current.length) {
            form.setFieldValue('topicIds', kept);
        }
    }, [form, isEditMode, perTraeger, topics]);

    const loadTenants = useCallback(() => {
        setTenantsFailed(false);
        searchTenantData({ perPage: 1000 })
            .then(({ data }) => setTenantsData(data))
            .catch(() => {
                setTenantsData([]);
                setTenantsFailed(true);
            });
    }, []);

    useEffect(() => {
        if (isSuperAdmin) {
            loadTenants();
        }
    }, [isSuperAdmin, loadTenants]);

    const fields = (
        <>
            {/* ORISO-Frontend#2494: Teamberatung is chosen in Funktionszugriff only (Frank, 2026-11-24). */}
            {isSuperAdmin && (
                <MuiSelectField
                    label="agency.edit.general.more_settings.tenant.title"
                    name="tenantId"
                    placeholder="plsSelect"
                    options={convertToOptions(tenantsData, 'name', 'id')}
                    disabled={isEditMode}
                    required
                />
            )}
            {isSuperAdmin && tenantsFailed && (
                <Notify
                    quietText={t('notify.tile.notLoaded')}
                    title={t('notify.title.agency')}
                    severity="error"
                    actions={[{ label: t('agency.edit.general.more_settings.tenant.retry'), onClick: loadTenants }]}
                >
                    {t('agency.edit.general.more_settings.tenant.loadError')}
                </Notify>
            )}

            {topicsFailed && (
                <Notify
                    quietText={t('notify.tile.notLoaded')}
                    title={t('notify.title.agency')}
                    severity="error"
                    actions={[
                        { label: t('agency.edit.general.more_settings.tenant.retry'), onClick: () => reloadTopics() },
                    ]}
                >
                    {t('agency.edit.settings.departments.loadError')}
                </Notify>
            )}

            {topics?.length > 0 && (
                // ADR-014: one Beratungsstelle hosts several Fachbereiche. A department is still the
                // unique (agency × topic) pairing — an agency simply carries more than one of them,
                // each with its own Impressum and Datenschutzerklärung.
                <>
                    <MuiSelectField
                        label="agency.edit.settings.departments"
                        name="topicIds"
                        isMulti={!oneTopicPerAgency || hasLegacyTopics}
                        labelInValue
                        placeholder="plsSelect"
                        help={oneTopicPerAgency ? 'agency.form.settings.oneTopicPerAgency.help' : undefined}
                        options={topicOptions}
                    />
                    {hasLegacyTopics && (
                        <HintText className={styles.warning}>
                            {t('agency.form.settings.oneTopicPerAgency.legacyNotice', {
                                count: selectedTopicIds.length,
                            })}
                        </HintText>
                    )}
                </>
            )}

            {isEditMode && (
                // Only offered once the agency exists: new agencies start with NONE, existing ones read CREATE.
                <MuiSelectField
                    label="agency.form.settings.counsellorTopicPermission.title"
                    help="agency.form.settings.counsellorTopicPermission.help"
                    name={['settings', 'counsellorTopicPermission']}
                    options={TOPIC_PERMISSIONS.map((value) => ({
                        value,
                        label: t(...TOPIC_PERMISSION_LABEL_KEYS[value].title),
                    }))}
                />
            )}

            {canEditLiveChatFurtherCounselling && (
                <MuiSwitchField
                    label={t('agency.form.settings.liveChatFurtherCounselling.title')}
                    helpText={t('agency.form.settings.liveChatFurtherCounselling.help')}
                    name={['settings', 'featureLiveChatFurtherCounsellingEnabled']}
                />
            )}

            {isEnabled(FeatureFlag.Demographics) && (
                <>
                    <MuiSliderField
                        className={styles.sliderContainer}
                        label="agency.age"
                        name={['demographics', 'age']}
                        min={0}
                        max={100}
                    />
                    <MuiSelectField
                        required
                        placeholder={t('select.placeholder')}
                        labelInValue
                        label="agency.gender"
                        name={['demographics', 'genders']}
                        isMulti
                        options={gendersForList.map((gender) => ({
                            value: gender,
                            label: t(`agency.gender.option.${gender.toLowerCase()}`),
                        }))}
                    />
                </>
            )}

            {isReleaseToggleEnabled(ReleaseToggle.COUNSELLING_RELATIONS) && (
                <MuiSelectField
                    required
                    placeholder={t('select.placeholder')}
                    labelInValue
                    label="agency.relation"
                    name="counsellingRelations"
                    isMulti
                    options={counsellingRelationsForList.map((relation) => ({
                        value: relation,
                        label: t(`agency.relation.option.${relation.replace('_COUNSELLING', '').toLowerCase()}`),
                    }))}
                />
            )}
        </>
    );

    if (asFields) {
        return fields;
    }

    return (
        <Card isLoading={isLoadingTopics} titleKey="agency.edit.settings.title">
            {fields}
        </Card>
    );
};
