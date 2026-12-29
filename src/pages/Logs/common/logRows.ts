import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import RemoveIcon from '@mui/icons-material/Remove';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import type { BadgeTone } from '../../../components/UserTable/StatusBadge';
import { reasonTranslationKey } from '../../../components/Tenants/AppSettings/PermissionsSettings/CaseHandoverCard/caseHandoverCardUtils';
import type { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import type { CaseSharingChangeEntry } from '../../../types/caseSharingLogs';
import type { InactiveAccountAuditLogEntry } from '../../../types/inactiveAccountAuditLogs';
import type { SupervisorLogEntry } from '../../../types/supervisorLogs';
import {
    auditOutcomeTranslationKey,
    statusColor,
    statusTranslationKey,
    type CaseHandoverTagColor,
} from '../CaseHandoverLogs/caseHandoverLogLabels';

/** Values a log text interpolates: names, IDs, counts, and i18next's `defaultValue`. */
export type LogTextValues = Record<string, string | number>;

/** The translate function the rows need; `react-i18next`'s `t` fits it. */
export type LogT = (key: string, options?: LogTextValues) => string;

/**
 * One log entry in the six common columns (ORISO-Admin#1368, decision 4A): Zeit · Träger · Beratungsstelle ·
 * Wer · Betroffen · Änderung. Every cell is display text: people appear by display name only, never by
 * login or e-mail address; a missing name reads "Unbekannt".
 */
export interface LogRow {
    id: string;
    /** ISO instant; the table formats it in the admin's language. */
    time: string | null;
    tenant: string;
    agency: string;
    actor: string;
    subject: string;
    /** The type of the entry, as a tonal badge in the Änderung column. */
    badge: { tone: BadgeTone; label: string; Icon: typeof CheckIcon };
    /** One line: what changed, old → new, or a short description. */
    change: string;
    /** Optional quieter second line (reason, outcome). */
    detail?: string;
}

const text = (value: string | null | undefined) => (value ?? '').trim();

/** A display name, or "Unbekannt". Logins and e-mail addresses are never a fallback. */
export const shownName = (name: string | null | undefined, t: LogT) => text(name) || t('logs.values.unknown');

/** A person who may be missing: "–" when there is none, "Unbekannt" when only the ID is known. */
const shownPerson = (name: string | null | undefined, id: string | null | undefined, t: LogT) => {
    if (text(name)) return text(name);
    return id ? t('logs.values.unknown') : t('logs.values.none');
};

/** The text for a backend code; a code the Admin has no text for yet stays visible: "Unbekannt (CODE)". */
const codeLabel = (key: string, code: string, t: LogT) =>
    t(key, { defaultValue: t('logs.values.unknownCode', { code }) });

/** A Träger or Beratungsstelle: its name, "Unbekannt" when only the ID is known, "–" when there is none. */
const shownPlace = (name: string | null | undefined, id: number | null | undefined, t: LogT) => {
    if (text(name)) return text(name);
    return id != null ? t('logs.values.unknown') : t('logs.values.none');
};

const HANDOVER_BADGE: Record<CaseHandoverTagColor, { tone: BadgeTone; Icon: typeof CheckIcon }> = {
    green: { tone: 'active', Icon: CheckIcon },
    gold: { tone: 'pending', Icon: HourglassEmptyOutlinedIcon },
    blue: { tone: 'pending', Icon: HourglassEmptyOutlinedIcon },
    red: { tone: 'ended', Icon: CloseIcon },
    default: { tone: 'ended', Icon: CloseIcon },
};

export const caseHandoverRow = (row: CaseHandoverLogEntry, t: LogT): LogRow => {
    const reason = row.reasonCode
        ? t(reasonTranslationKey(row.reasonCode), { defaultValue: row.reasonLabel || row.reasonCode })
        : '';
    // Raw audit codes (ACCESS_REQUEST_WITHDRAWN …) always go through the locale.
    const outcome = row.auditOutcome
        ? codeLabel(auditOutcomeTranslationKey(row.auditOutcome), row.auditOutcome, t)
        : '';
    return {
        id: String(row.requestId),
        time: row.createdAt ?? null,
        tenant: shownPlace(row.tenantName, row.tenantId, t),
        agency: shownPlace(row.agencyName, row.agencyId, t),
        actor: shownName(row.requesterName, t),
        subject: t('logs.values.case', { id: row.sessionId }),
        badge: {
            ...HANDOVER_BADGE[statusColor(row.status)],
            label: codeLabel(statusTranslationKey(row.status), row.status, t),
        },
        change: t('logs.change.fromTo', {
            from: shownPerson(row.previousName, row.previousConsultantId, t),
            to: shownName(row.requesterName, t),
        }),
        detail: reason && outcome ? t('logs.change.detail', { first: reason, second: outcome }) : reason || outcome,
    };
};

const SUPERVISION_BADGE = new Map<string, { tone: BadgeTone; Icon: typeof CheckIcon }>([
    ['ADDED', { tone: 'active', Icon: AddIcon }],
    ['REPLACED', { tone: 'pending', Icon: SwapHorizIcon }],
    ['REMOVED', { tone: 'ended', Icon: RemoveIcon }],
]);

export const supervisorRow = (row: SupervisorLogEntry, t: LogT): LogRow => {
    const supervisor = shownName(row.supervisorName, t);
    let change = t('logs.change.supervisionAdded', { name: supervisor });
    if (row.action === 'REPLACED') {
        change = t('logs.change.fromTo', {
            from: shownPerson(row.previousSupervisorName, row.previousSupervisorConsultantId, t),
            to: supervisor,
        });
    } else if (row.action === 'REMOVED') {
        change = t('logs.change.supervisionRemoved', { name: supervisor });
    }
    return {
        id: `${row.relationId}-${row.action}-${row.eventDate}`,
        time: row.eventDate ?? null,
        tenant: shownPlace(row.tenantName, row.tenantId, t),
        agency: shownPlace(row.agencyName, row.agencyId, t),
        actor: shownName(row.actorName, t),
        subject: t('logs.values.case', { id: row.sessionId }),
        badge: {
            tone: SUPERVISION_BADGE.get(row.action)?.tone ?? 'pending',
            Icon: SUPERVISION_BADGE.get(row.action)?.Icon ?? SwapHorizIcon,
            label: codeLabel(`logs.supervisors.action.${row.action}`, row.action, t),
        },
        change,
        detail: text(row.notes) || undefined,
    };
};

const SHARING_TONE = new Map<string, BadgeTone>([
    ['AGENCY_SETTINGS', 'active'],
    ['AGENCY_TYPE', 'pending'],
    ['PARENT_POLICY', 'pending'],
]);

export const caseSharingRow = (row: CaseSharingChangeEntry, t: LogT): LogRow => {
    const model = (value: string | null | undefined) =>
        value ? codeLabel(`caseSharingLogs.model.${value}`, value, t) : t('logs.values.none');
    const system = row.changedByKind === 'SYSTEM' && !text(row.changedBy);
    return {
        id: String(row.id),
        time: row.changedAt ?? null,
        tenant: shownPlace(row.tenantName, row.tenantId, t),
        agency: shownPlace(row.agencyName, row.agencyId, t),
        actor: system ? t('logs.values.system') : shownName(row.changedBy, t),
        subject: t('logs.values.none'),
        badge: {
            tone: SHARING_TONE.get(row.source) ?? 'ended',
            Icon: TuneOutlinedIcon,
            label: codeLabel(`caseSharingLogs.source.${row.source}`, row.source, t),
        },
        change:
            row.previousModel == null
                ? t('logs.change.sharingStart', { model: model(row.newModel) })
                : t('logs.change.fromTo', { from: model(row.previousModel), to: model(row.newModel) }),
    };
};

const ROLE_TONE = new Map<string, BadgeTone>([
    ['CONSULTANT', 'active'],
    ['ASKER', 'pending'],
    ['ADMIN', 'ended'],
]);

const dispatchText = (dispatched: boolean | null | undefined, recipient: string, t: LogT) => {
    if (dispatched === true) return t('logs.change.inactiveSent', { name: recipient });
    if (dispatched === false) return t('logs.change.inactiveNotSent', { name: recipient });
    return t('logs.change.inactiveUnknown', { name: recipient });
};

export const inactiveAccountRow = (
    row: InactiveAccountAuditLogEntry,
    t: LogT,
    formatDay: (iso: string) => string,
): LogRow => {
    const recipient = shownName(row.recipientAdminName, t);
    return {
        id: String(row.id),
        time: row.createDate ?? null,
        tenant: shownPlace(row.accountTenantName, row.accountTenantId, t),
        // The inactivity log is per account, not per Beratungsstelle.
        agency: t('logs.values.none'),
        // The notice is sent by the nightly job.
        actor: t('logs.values.system'),
        // Advice seekers have no name by contract: their role says who it was.
        subject:
            row.accountRole === 'ASKER' && !text(row.accountName)
                ? t('logs.values.asker')
                : shownName(row.accountName, t),
        badge: {
            tone: ROLE_TONE.get(row.accountRole) ?? 'ended',
            Icon: PersonOutlineIcon,
            label: codeLabel(`inactiveAudit.role.${row.accountRole}`, row.accountRole, t),
        },
        change: row.lastActivityAt
            ? t('logs.change.inactive', { date: formatDay(row.lastActivityAt), days: row.thresholdDays })
            : t('logs.change.inactiveNoActivity', { days: row.thresholdDays }),
        detail: dispatchText(row.emailDispatched, recipient, t),
    };
};
