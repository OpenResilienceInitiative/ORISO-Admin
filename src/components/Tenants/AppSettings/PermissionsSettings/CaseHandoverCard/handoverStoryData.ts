import type { NotificationLanguage } from './caseHandoverCardUtils';
import type { CaseHandoverPolicies, PolicyValue } from '../../../../../types/permissionPolicy';
import type { CaseHandoverReasonPolicy } from '../../../../../types/caseHandoverReasonPolicy';

// Keep the preview in sync with TenantService CaseHandoverPolicyDefaults.create().
export const shippedTemplates = {
    ADVICE_REQUESTED: {
        de: '{{newAdvisor}} kann diese Sitzung für {{duration}} mitlesen. Deine bisherige Berater:in bleibt für dich zuständig.',
        en: '{{newAdvisor}} can read this session for {{duration}}. Your current counsellor remains responsible for you.',
        fr: '{{newAdvisor}} peut consulter cette session pendant {{duration}}. Votre conseiller·ère habituel·le reste responsable de votre accompagnement.',
        ru: '{{newAdvisor}} может просматривать эту консультацию в течение {{duration}}. Ваш текущий консультант по-прежнему отвечает за ваше консультирование.',
        tr: '{{newAdvisor}} bu oturumu {{duration}} boyunca okuyabilir. Mevcut danışmanınız sizden sorumlu olmaya devam eder.',
        uk: '{{newAdvisor}} може читати цю сесію протягом {{duration}}. Ваш поточний консультант залишається відповідальним за вас.',
        ti: '{{newAdvisor}} ነዚ ክፍለ ግዜ ን{{duration}} ከንብቦ ይኽእል። እቲ ሕጂ ዘሎ ኣማኻሪኹም ብሓላፍነት ይቕጽል።',
    },
    PLANNED_ABSENCE: {
        de: 'Während der Abwesenheit übernimmt {{newAdvisor}} deine Beratung.',
        en: 'During the absence, {{newAdvisor}} takes over your counselling.',
        fr: 'Pendant l’absence de votre conseiller·ère, {{newAdvisor}} prend en charge votre accompagnement.',
        ru: 'На время отсутствия вашего консультанта {{newAdvisor}} продолжит вашу консультацию.',
        tr: 'Danışmanınızın yokluğunda danışmanlığınızı {{newAdvisor}} devralır.',
        uk: 'Під час відсутності вашого консультанта ваше консультування продовжить {{newAdvisor}}.',
        ti: 'ኣማኻሪኹም ኣብ ዘየለሉ ግዜ፣ {{newAdvisor}} ምኽርኹም ይቕጽል።',
    },
    UNPLANNED_ABSENCE: {
        de: 'Wegen eines Ausfalls hat {{newAdvisor}} deinen Fall übernommen.',
        en: 'Because of an absence, {{newAdvisor}} has taken over your case.',
        fr: 'En raison d’une absence, {{newAdvisor}} a repris votre dossier.',
        ru: 'Из-за отсутствия вашего консультанта {{newAdvisor}} принял(а) ваше дело.',
        tr: 'Danışmanınızın yokluğu nedeniyle vakanızı {{newAdvisor}} devraldı.',
        uk: 'Через відсутність вашого консультанта вашу справу перейняв(-ла) {{newAdvisor}}.',
        ti: 'ኣማኻሪኹም ብምብኳሩ፣ {{newAdvisor}} ጉዳይኩም ተረኪቡ።',
    },
    ASSIGNMENT_ENDED: {
        de: '{{newAdvisor}} führt deine Beratung ab jetzt weiter.',
        en: '{{newAdvisor}} will continue your counselling from now on.',
        fr: '{{newAdvisor}} poursuivra désormais votre accompagnement.',
        ru: 'Теперь вашу консультацию продолжит {{newAdvisor}}.',
        tr: 'Danışmanlığınıza bundan sonra {{newAdvisor}} devam edecek.',
        uk: 'Відтепер ваше консультування продовжить {{newAdvisor}}.',
        ti: 'ካብ ሕጂ ንደሓር {{newAdvisor}} ምኽርኹም ይቕጽል።',
    },
} satisfies Record<string, Record<NotificationLanguage, string>>;

export const storyTemplatesFor = (code: string) => Object.entries(shippedTemplates).find(([key]) => key === code)?.[1];

const example = <T>(value: T, inherited = false): PolicyValue<T> => ({ value, mode: 'SUGGESTED', inherited });
export const handoverExample = (policies: CaseHandoverReasonPolicy[], inherited = false): CaseHandoverPolicies => ({
    reasons: Object.fromEntries(
        policies.map((row) => {
            const advice = row.code === 'ADVICE_REQUESTED';
            const template = storyTemplatesFor(row.code) ?? row.clientNotificationTemplates ?? {};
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

// A save contains only the edited reason. Restore inherited fields from the original platform fixture.
export function mergeStoryRules(
    current: CaseHandoverPolicies,
    patch: CaseHandoverPolicies,
    defaults: CaseHandoverPolicies,
) {
    const reasons = { ...current.reasons };
    Object.entries(patch.reasons).forEach(([code, reason]) => {
        const original = defaults.reasons[code];
        reasons[code] = {
            ...reason,
            ...(reason.clientConsent?.inherited && {
                clientConsent: original.clientConsent,
                clientConsentRequired: original.clientConsentRequired,
                approvalRoles: original.approvalRoles,
            }),
            ...(reason.explanationLevel?.inherited && { explanationLevel: original.explanationLevel }),
            ...(reason.maxAccessDurationMinutes?.inherited && {
                maxAccessDurationMinutes: original.maxAccessDurationMinutes,
            }),
            ...(reason.clientNotificationTemplates.inherited && {
                clientNotificationTemplates: original.clientNotificationTemplates,
            }),
        };
    });
    return { reasons };
}
