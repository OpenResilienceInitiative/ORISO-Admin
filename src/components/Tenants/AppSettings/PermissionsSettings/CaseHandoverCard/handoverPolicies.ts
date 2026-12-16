import type { CaseHandoverReasonPolicy } from '../../../../../types/caseHandoverReasonPolicy';
import type {
    CaseHandoverPolicies,
    CaseHandoverReasonPermissionPolicy,
    CaseHandoverConsentPolicy,
    PermissionPolicyMode,
    PolicyValue,
} from '../../../../../types/permissionPolicy';
import { canonicalReasonCode } from './caseHandoverCardUtils';

export type Rule = 'clientConsent' | 'explanationLevel' | 'maxAccessDurationMinutes' | 'clientNotificationTemplates';
export type ChangeRule = (code: string, field: Rule, change: PermissionPolicyMode | 'inherit') => void;
export type HandoverSettings = {
    policies: CaseHandoverPolicies;
    save?: (next: CaseHandoverPolicies) => Promise<void>;
};

const order = ['ADVICE_REQUESTED', 'PLANNED_ABSENCE', 'UNPLANNED_ABSENCE', 'ASSIGNMENT_ENDED'];

export function clientPolicy(reason: CaseHandoverReasonPermissionPolicy): CaseHandoverConsentPolicy {
    const legacy = reason.clientConsentRequired;
    if (reason.clientConsent) {
        const { value, mode, inherited, silent } = reason.clientConsent;
        return { value: value === 'NONE' && silent ? 'SILENT' : value, mode, inherited };
    }
    if (legacy.value) return { ...legacy, value: 'OPT_IN' };
    return { ...legacy, value: legacy.mode === 'ENFORCED' ? 'OPT_OUT' : 'NONE' };
}

/** Keep the storage keys for PUT. Only neutral reason names are presented. */
export function toRows({ reasons }: CaseHandoverPolicies): CaseHandoverReasonPolicy[] {
    return Object.values(reasons).map((reason) => {
        const consent = clientPolicy(reason);
        const code = canonicalReasonCode(reason.code);
        return {
            code: reason.code,
            label: code,
            displayOrder: order.indexOf(code),
            enabled: reason.enabled.value,
            accessAllowed: reason.accessAllowed.value,
            clientConsent: consent,
            clientConsentRequired: consent.value === 'OPT_IN',
            explanationLevel: reason.explanationLevel?.value ?? 'OFF',
            clientNotificationTemplates: reason.clientNotificationTemplates.value,
            maxAccessDurationMinutes: reason.maxAccessDurationMinutes?.value,
        };
    });
}

export function changeRule(
    policies: CaseHandoverPolicies,
    code: string,
    field: Rule,
    change: PermissionPolicyMode | 'inherit' | 'edit',
    row?: CaseHandoverReasonPolicy,
): CaseHandoverPolicies {
    const current = policies.reasons[code];
    const reason = { ...current };
    function update<T>(policy: PolicyValue<T>, value: T | undefined): PolicyValue<T> {
        if (change === 'inherit') return { ...policy, inherited: true };
        const mode = change === 'edit' ? policy.mode : change;
        return { value: value ?? policy.value, mode, inherited: false };
    }
    switch (field) {
        case 'clientConsent': {
            const consent = row?.clientConsent;
            const next =
                change === 'edit' && consent && typeof consent === 'object'
                    ? { ...consent, inherited: false }
                    : update(clientPolicy(reason), undefined);
            const silent = next.value === 'SILENT';
            reason.clientConsent = { ...next, value: next.value === 'SILENT' ? 'NONE' : next.value, silent };
            // Keep the approval role in step with the consent flag. Never override an inherited lock.
            const roles = reason.approvalRoles;
            if (!(roles.inherited && roles.mode === 'ENFORCED')) {
                const remaining = roles.value.filter((role) => role !== 'CLIENT');
                reason.approvalRoles = {
                    ...roles,
                    inherited: change === 'inherit',
                    value: next.value === 'OPT_IN' ? [...remaining, 'CLIENT'] : remaining,
                };
            }
            reason.clientConsentRequired = { ...next, value: next.value === 'OPT_IN' };
            break;
        }
        case 'explanationLevel':
            reason.explanationLevel = update(
                reason.explanationLevel ?? { value: 'OFF', mode: 'SUGGESTED' },
                row?.explanationLevel ?? undefined,
            );
            break;
        case 'maxAccessDurationMinutes':
            reason.maxAccessDurationMinutes = update(
                reason.maxAccessDurationMinutes ?? { value: 180, mode: 'SUGGESTED' },
                row?.maxAccessDurationMinutes ?? undefined,
            );
            break;
        case 'clientNotificationTemplates':
            reason.clientNotificationTemplates = update(
                reason.clientNotificationTemplates,
                row?.clientNotificationTemplates ?? (change === 'edit' ? {} : undefined),
            );
            break;
        default:
            throw new Error('Unsupported handover rule');
    }
    return { reasons: { [code]: reason } };
}
