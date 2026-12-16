import type { CaseHandoverPolicies, PolicyValue } from '../../../../../types/permissionPolicy';
import type { CaseHandoverReasonPolicy } from '../../../../../types/caseHandoverReasonPolicy';

const example = <T>(value: T, inherited = false): PolicyValue<T> => ({ value, mode: 'SUGGESTED', inherited });
export const handoverExample = (policies: CaseHandoverReasonPolicy[], inherited = false): CaseHandoverPolicies => ({
    reasons: Object.fromEntries(
        policies.map((row) => {
            const advice = row.code === 'ADVICE_REQUESTED';
            const template = advice
                ? {
                      ...row.clientNotificationTemplates,
                      de: '{{newAdvisor}} kann für {{duration}} mitlesen. Deine bisherige Beratungsperson bleibt für dich zuständig.',
                  }
                : {
                      de: '{{newAdvisor}} übernimmt deine Beratung.',
                      en: '{{newAdvisor}} will take over your counselling.',
                  };
            return [
                row.code,
                {
                    code: row.code,
                    labels: example({ en: row.label }),
                    enabled: example(true, inherited),
                    accessAllowed: example(true, inherited),
                    clientConsent: { ...example(advice ? 'OPT_IN' : 'OPT_OUT', inherited), silent: false },
                    clientConsentRequired: example(advice, inherited),
                    approvalRoles: example(advice ? ['CLIENT'] : [], inherited),
                    clientNotificationTemplates: example(template, inherited),
                    explanationLevel: example('OFF', inherited),
                    ...(advice && { maxAccessDurationMinutes: example(180, inherited) }),
                },
            ];
        }),
    ),
});
