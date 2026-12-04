import type { AgencySettings } from '../../../../types/agency';
import type { PolicyValue } from '../../../../types/permissionPolicy';
import { stripAgencyAdminControls } from '../../../../api/agency/stripAgencyAdminControls';
import {
    applyPermissionConstraintsToSettings,
    getRestrictedFields,
    platformPresetValues,
    resolvePermissionPolicy,
} from './permissionsSettingsUtils';

/**
 * Effective policy per field for a Beratungsstelle (ORISO-TenantService#363): a lock from the
 * Träger wins, then the centre's own stored boolean, and only then the Träger's suggestion.
 */
export const agencyPermissionPolicies = (settings: AgencySettings = {}): Record<string, PolicyValue<boolean>> => {
    const controls = settings.agencyAdminControls;
    const restricted = getRestrictedFields(controls?.allowedPermissionToggles, controls?.enforcedPermissionToggles);
    const own = stripAgencyAdminControls(settings) as Record<string, unknown>;
    const values = applyPermissionConstraintsToSettings(
        { ...platformPresetValues(controls), ...own },
        controls?.allowedPermissionToggles,
        controls?.enforcedPermissionToggles,
    ) as Record<string, unknown>;
    const backend = settings.permissionPolicies;
    // Provider approval permits a centre choice. It cannot supply that choice, even as a lock.
    const multiple = 'featureMultipleSupervisorsEnabled';
    const rule = backend?.[multiple];
    const denied = rule
        ? rule.mode === 'ENFORCED' && !rule.value
        : controls?.allowedPermissionToggles?.multipleSupervisors === false;
    const centreChoice: PolicyValue<boolean> =
        rule?.inherited === false
            ? rule
            : {
                  value: own[multiple] === true,
                  mode: 'SUGGESTED',
                  inherited: typeof own[multiple] !== 'boolean',
                  ...(rule && rule.value !== own[multiple] ? { suggestedValue: rule.value } : {}),
              };
    const multiplePolicy: PolicyValue<boolean> = denied
        ? { value: false, mode: 'ENFORCED', inherited: true }
        : centreChoice;
    const fields = new Set([
        multiple,
        ...Object.keys(values ?? {}).filter((field) => typeof values[field] === 'boolean'),
        ...Object.keys(backend ?? {}),
    ]);
    return Object.fromEntries(
        [...fields].map((field) => [
            field,
            field === multiple
                ? multiplePolicy
                : resolvePermissionPolicy(backend, field, values?.[field], restricted, own[field]),
        ]),
    );
};
