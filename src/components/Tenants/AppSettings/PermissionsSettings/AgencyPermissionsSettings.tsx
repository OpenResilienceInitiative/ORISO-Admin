import type { ReactNode } from 'react';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../../../Snackbar';
import { Notify } from '../../../Notify';
import { useAgencyData } from '../../../../hooks/useAgencyData';
import { useAgencyUpdate } from '../../../../hooks/useAgencyUpdate';
import { useTenantPermissionPolicies } from '../../../../hooks/useTenantPermissionPolicies';
import { stripAgencyAdminControls } from '../../../../api/agency/stripAgencyAdminControls';
import { useQueuedPermissionPolicies } from '../../../../hooks/useQueuedPermissionPolicies';
import type { PolicyValue } from '../../../../types/permissionPolicy';
import { agencyPermissionPolicies } from './agencyPermissionPolicies';
import {
    type CaseSharingMode,
    caseSharingModeToApi,
    caseSharingPolicyFromApi,
} from './CaseSharingSection/caseSharingMode';
import { usePendingCaseSharing } from './CaseSharingSection/usePendingCaseSharing';
import {
    applyPermissionConstraintsToSettings,
    getRestrictedFields,
    platformPresetValues,
} from './permissionsSettingsUtils';
import { PermissionsSettingsView } from './PermissionsSettingsView';
import { useJourneysInTiles } from '../../../Journeys/JourneysInTiles';
import { TRAEGER_UNAVAILABLE_ATTRIBUTE } from './traegerUnavailable';
import type { ChatTypeCardKey, ToggleAfterChangeHandler } from './types';

type AgencyPermissionsSettingsProps = {
    agencyId: string;
    excludeCardKeys?: Array<ChatTypeCardKey>;
    /** The links that open a live chat; shown on the live-chat tile (ORISO-Admin#1321). */
    liveChatLinks?: ReactNode;
};

/**
 * Agency-scoped sibling of {@link TenantPermissionsSettings}: edits the feature toggles stored in
 * the agency's own `settings` JSON. The platform's `agencyAdminControls` (injected into the GET
 * response) only constrain the form — forced-off and enforced-on fields render disabled, never
 * hidden — and are stripped from every save payload at the API layer.
 */
export const AgencyPermissionsSettings = ({
    agencyId,
    excludeCardKeys,
    liveChatLinks,
}: AgencyPermissionsSettingsProps) => {
    const { t } = useTranslation();
    const { data: agencyData, isLoading, isPending } = useAgencyData({ id: agencyId });
    const { mutateAsync: updateAgency } = useAgencyUpdate(agencyId);
    // Channel switches are not stored per centre (AgencyService); show the Träger's, read-only.
    // A failed read (e.g. 403) says so on the tiles, without a toast — never defaults as the Träger's.
    const traegerId = agencyData?.tenantId ? String(agencyData.tenantId) : '';
    // The centre's journeys: the platform's with its Träger's layer and its own (ADR-036 decision 29).
    const journeys = useJourneysInTiles({ level: 'agency', tenantId: traegerId, agencyId });
    const {
        data: traegerPolicies,
        status: traegerPoliciesQueryStatus,
        refetch: refetchTraegerPolicies,
    } = useTenantPermissionPolicies(traegerId, Boolean(traegerId), { silent: true });
    let traegerPoliciesStatus = traegerPoliciesQueryStatus;
    if (isPending) traegerPoliciesStatus = 'pending';
    else if (!traegerId) traegerPoliciesStatus = 'error';

    const allowedPermissionToggles = agencyData?.settings?.agencyAdminControls?.allowedPermissionToggles;
    const enforcedPermissionToggles = agencyData?.settings?.agencyAdminControls?.enforcedPermissionToggles;
    const confirmedPolicies = useMemo(
        () => (agencyData ? agencyPermissionPolicies(agencyData.settings) : undefined),
        [agencyData],
    );
    const restrictedFields = useMemo(() => {
        const fields = getRestrictedFields(allowedPermissionToggles, enforcedPermissionToggles);
        Object.entries(agencyData?.settings?.permissionPolicies ?? {}).forEach(([field, policy]) => {
            if (policy.mode === 'ENFORCED') fields.add(field);
            else fields.delete(field);
        });
        if (confirmedPolicies?.featureMultipleSupervisorsEnabled?.mode === 'SUGGESTED') {
            fields.delete('featureMultipleSupervisorsEnabled');
        }
        return fields;
    }, [
        agencyData?.settings?.permissionPolicies,
        allowedPermissionToggles,
        enforcedPermissionToggles,
        confirmedPolicies,
    ]);

    const initialValues = useMemo(
        () => ({
            settings: {
                // Unset field → platform/Träger preset, not a blanket "on" (ORISO-Admin#989).
                ...platformPresetValues({ allowedPermissionToggles }),
                ...applyPermissionConstraintsToSettings(
                    stripAgencyAdminControls(agencyData?.settings ?? {}),
                    allowedPermissionToggles,
                    enforcedPermissionToggles,
                ),
            },
        }),
        [agencyData, allowedPermissionToggles, enforcedPermissionToggles],
    );

    const formStateKey = useMemo(() => Array.from(restrictedFields).sort().join('|'), [restrictedFields]);

    const savePolicy = useCallback(
        async (field: string, policy: PolicyValue<boolean>) => {
            try {
                // A field patch lets the agency mutation queue merge into its latest confirmed response.
                const saved = await updateAgency({ settings: { [field]: policy.value } });
                snackbar.success({ message: t('message.agency.updated'), duration: 3 });
                return agencyPermissionPolicies(saved.settings);
            } catch (error) {
                snackbar.error({ message: t('tenants.permissions.policy.saveError') });
                throw error;
            }
        },
        [t, updateAgency],
    );
    const { policies, pendingFields, changePolicy } = useQueuedPermissionPolicies(
        agencyId,
        confirmedPolicies,
        savePolicy,
    );
    // ORISO-TenantService#374: the centre's own choice; the AgencyService refuses it against a
    // requirement and answers with the effective mode.
    const { pending: pendingCaseSharing, track: trackCaseSharing } = usePendingCaseSharing(agencyId);
    const handleCaseSharingChange = useCallback(
        (next: PolicyValue<CaseSharingMode>) => {
            // the agency mutation queue keeps the saves in click order
            const save = updateAgency({ settings: { caseSharingMode: caseSharingModeToApi(next.value) } });
            trackCaseSharing(next, save);
            save.then(() =>
                snackbar.success({ message: t('tenants.permissions.caseSharing.saved'), duration: 3 }),
            ).catch(() => snackbar.error({ message: t('tenants.permissions.policy.saveError') }));
        },
        [t, trackCaseSharing, updateAgency],
    );
    const caseSharingPolicy = agencyData?.settings?.caseSharing;

    const handleToggleUpdate = useCallback<ToggleAfterChangeHandler>(
        (fieldPath, value) => {
            const field = Array.isArray(fieldPath) ? fieldPath.at(-1) : fieldPath;
            if (field) changePolicy(field, { value, mode: 'SUGGESTED', inherited: false });
        },
        [changePolicy],
    );

    return (
        <>
            {/* One outage, one pop-up: the tiles that depend on the Träger's values each say so in quiet text. */}
            {traegerId && traegerPoliciesQueryStatus === 'error' && (
                <Notify
                    severity="error"
                    title={t('notify.title.permissions')}
                    causeKey={`agency:${agencyId}:traeger-policies`}
                    jump={`[${TRAEGER_UNAVAILABLE_ATTRIBUTE}]`}
                    actions={[{ label: t('notify.retry'), onClick: () => refetchTraegerPolicies() }]}
                >
                    {t('tenants.permissions.traegerUnavailable')}
                </Notify>
            )}
            {/* No `callsPermission`: this level cannot write a Träger's `isVideoCallAllowed`, so a stored "off"
                that contradicts the tiles goes unsaid here until ORISO-TenantService#380 retires the value. */}
            <PermissionsSettingsView
                tenantId={`agency-${agencyId}`}
                caseHandoverTenantId={agencyData?.tenantId}
                handover={
                    traegerPolicies?.caseHandoverPolicies && String(traegerPolicies.tenantId) === traegerId
                        ? { policies: traegerPolicies.caseHandoverPolicies }
                        : undefined
                }
                caseHandoverTenantPending={isPending}
                channelsSetOnTraeger
                traegerChannelPolicies={traegerPolicies?.policies}
                traegerChannelPoliciesStatus={traegerPoliciesStatus}
                traegerDirectInvitePolicies={traegerPolicies?.policies}
                excludeCardKeys={excludeCardKeys}
                liveChatLinks={liveChatLinks}
                renderJourneys={journeys.renderJourneys}
                isLoading={isLoading}
                initialValues={initialValues}
                formStateKey={formStateKey}
                restrictedFields={restrictedFields}
                onToggleUpdate={handleToggleUpdate}
                policyLevel="agency"
                permissionPolicies={policies}
                onPolicyChange={changePolicy}
                pendingPolicyFields={pendingFields}
                caseSharing={
                    caseSharingPolicy
                        ? {
                              policy: pendingCaseSharing ?? caseSharingPolicyFromApi(caseSharingPolicy),
                              onChange: handleCaseSharingChange,
                          }
                        : undefined
                }
            />
            {journeys.dialog}
        </>
    );
};
