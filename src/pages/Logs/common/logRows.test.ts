import { describe, expect, it } from 'vite-plus/test';
import type { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import type { CaseSharingChangeEntry } from '../../../types/caseSharingLogs';
import type { InactiveAccountAuditLogEntry } from '../../../types/inactiveAccountAuditLogs';
import type { SupervisorLogEntry } from '../../../types/supervisorLogs';
import { caseHandoverRow, caseSharingRow, inactiveAccountRow, supervisorRow, type LogT } from './logRows';

/** Echoes the key with its values, so the test sees which text and which names were chosen. */
const t: LogT = (key, options) => {
    const values: Record<string, unknown> = { ...(options ?? {}) };
    delete values.defaultValue;
    const shown = Object.entries(values)
        .map(([name, value]) => `${name}=${String(value)}`)
        .join(',');
    return shown ? `${key}(${shown})` : key;
};

const LOGINS = /_at_|@|username/i;
const shownText = (row: object) => JSON.stringify(row);

const HANDOVER: CaseHandoverLogEntry = {
    requestId: 7,
    sessionId: 5012,
    tenantId: 3,
    tenantName: 'Caritas Springfield',
    agencyId: 12,
    agencyName: 'Suchtberatung Springfield',
    status: 'WITHDRAWN',
    auditOutcome: 'ACCESS_REQUEST_WITHDRAWN',
    reasonCode: 'PLANNED_ABSENCE',
    reasonLabel: 'Planned absence',
    explanation: '',
    clientConsentRequired: false,
    createdAt: '2026-12-11T13:32:00Z',
    requesterConsultantId: 'c-1',
    requesterUsername: 'marge_at_oriso.org',
    requesterName: 'Marge Simpson',
    previousConsultantId: 'c-2',
    previousUsername: 'ned_at_oriso.org',
    previousName: 'Ned Flanders',
};

describe('caseHandoverRow', () => {
    it('fills the six columns from names only, the case as the affected one', () => {
        const row = caseHandoverRow(HANDOVER, t);
        expect(row).toMatchObject({
            id: '7',
            time: '2026-12-11T13:32:00Z',
            tenant: 'Caritas Springfield',
            agency: 'Suchtberatung Springfield',
            actor: 'Marge Simpson',
            subject: 'logs.values.case(id=5012)',
            badge: { tone: 'ended', label: 'caseHandoverLogs.status.WITHDRAWN' },
            change: 'logs.change.fromTo(from=Ned Flanders,to=Marge Simpson)',
        });
        // The raw audit code is translated, never shown as it is.
        expect(row.detail).toContain('caseHandoverLogs.auditOutcome.ACCESS_REQUEST_WITHDRAWN');
    });

    it('never falls back to a login: a missing name reads "Unbekannt"', () => {
        const row = caseHandoverRow({ ...HANDOVER, requesterName: null, previousName: '  ', tenantName: null }, t);
        expect(row.actor).toBe('logs.values.unknown');
        expect(row.change).toBe('logs.change.fromTo(from=logs.values.unknown,to=logs.values.unknown)');
        expect(row.tenant).toBe('logs.values.unknown');
        expect(shownText(row)).not.toMatch(LOGINS);
    });

    it('shows "–" for a previous counsellor the request has none of, "Unbekannt" only for a known one without name', () => {
        expect(caseHandoverRow({ ...HANDOVER, previousConsultantId: null, previousName: null }, t).change).toBe(
            'logs.change.fromTo(from=logs.values.none,to=Marge Simpson)',
        );
    });

    it('keeps a status the Admin does not know yet visible as "Unbekannt (CODE)"', () => {
        // Like i18next: a key it has no text for falls back to the given defaultValue.
        const missing: LogT = (key, options) =>
            key.includes('NEW_') && options?.defaultValue !== undefined
                ? String(options.defaultValue)
                : t(key, options);
        const row = caseHandoverRow({ ...HANDOVER, status: 'NEW_STATUS', auditOutcome: 'NEW_OUTCOME' }, missing);
        expect(row.badge.label).toBe('logs.values.unknownCode(code=NEW_STATUS)');
        expect(row.detail).toContain('logs.values.unknownCode(code=NEW_OUTCOME)');
    });

    it('shows "–" for a Beratungsstelle the entry has none of', () => {
        expect(caseHandoverRow({ ...HANDOVER, agencyId: null, agencyName: null }, t).agency).toBe('logs.values.none');
    });
});

const SUPERVISION: SupervisorLogEntry = {
    relationId: 4,
    sessionId: 6001,
    tenantName: 'Caritas Springfield',
    agencyName: 'Suchtberatung Springfield',
    action: 'REPLACED',
    eventDate: '2026-12-10T12:00:00Z',
    supervisorConsultantId: 'c-3',
    supervisorUsername: 'edna_at_oriso.org',
    supervisorName: 'Edna Krabappel',
    previousSupervisorUsername: 'helen_at_oriso.org',
    previousSupervisorName: 'Helen Lovejoy',
    actorUsername: 'marge_at_oriso.org',
    actorName: 'Marge Simpson',
    notes: 'Urlaub',
};

describe('supervisorRow', () => {
    it('reads a swap as one change, old → new, with the reason below', () => {
        const row = supervisorRow(SUPERVISION, t);
        expect(row).toMatchObject({
            actor: 'Marge Simpson',
            subject: 'logs.values.case(id=6001)',
            badge: { tone: 'pending', label: 'logs.supervisors.action.REPLACED' },
            change: 'logs.change.fromTo(from=Helen Lovejoy,to=Edna Krabappel)',
            detail: 'Urlaub',
        });
        expect(shownText(row)).not.toMatch(LOGINS);
    });

    it('names the supervisor of an addition and a removal; an unknown actor reads "Unbekannt"', () => {
        expect(supervisorRow({ ...SUPERVISION, action: 'ADDED', notes: null }, t).change).toBe(
            'logs.change.supervisionAdded(name=Edna Krabappel)',
        );
        const removed = supervisorRow({ ...SUPERVISION, action: 'REMOVED', actorName: null }, t);
        expect(removed.change).toBe('logs.change.supervisionRemoved(name=Edna Krabappel)');
        expect(removed.actor).toBe('logs.values.unknown');
        expect(removed.badge.tone).toBe('ended');
    });
});

const SHARING: CaseSharingChangeEntry = {
    id: 9,
    agencyId: 12,
    agencyName: 'Suchtberatung Springfield',
    tenantId: 3,
    tenantName: 'Caritas Springfield',
    changedAt: '2026-12-10T09:12:00Z',
    changedBy: 'Spider Pig',
    changedByKind: 'PERSON',
    previousModel: 'NONE',
    newModel: 'CASE_HANDOVER',
    source: 'AGENCY_SETTINGS',
};

describe('caseSharingRow', () => {
    it('shows the model change old → new and who saved it', () => {
        expect(caseSharingRow(SHARING, t)).toMatchObject({
            actor: 'Spider Pig',
            subject: 'logs.values.none',
            badge: { label: 'caseSharingLogs.source.AGENCY_SETTINGS' },
            change: 'logs.change.fromTo(from=caseSharingLogs.model.NONE,to=caseSharingLogs.model.CASE_HANDOVER)',
        });
    });

    it('names a rule of the Träger or platform as the source, written by the system', () => {
        expect(
            caseSharingRow({ ...SHARING, changedBy: null, changedByKind: 'SYSTEM', source: 'PARENT_POLICY' }, t),
        ).toMatchObject({
            actor: 'logs.values.system',
            badge: { label: 'caseSharingLogs.source.PARENT_POLICY', tone: 'pending' },
        });
    });

    it('says "System" for a system change and "Unbekannt" for a person without name', () => {
        expect(caseSharingRow({ ...SHARING, changedBy: null, changedByKind: 'SYSTEM' }, t).actor).toBe(
            'logs.values.system',
        );
        expect(caseSharingRow({ ...SHARING, changedBy: null, changedByKind: 'PERSON' }, t).actor).toBe(
            'logs.values.unknown',
        );
        expect(caseSharingRow({ ...SHARING, changedBy: null, changedByKind: 'UNKNOWN' }, t).actor).toBe(
            'logs.values.unknown',
        );
    });

    it('names the starting model of a new Beratungsstelle', () => {
        expect(
            caseSharingRow({ ...SHARING, previousModel: null, newModel: 'NONE', source: 'AGENCY_CREATED' }, t).change,
        ).toBe('logs.change.sharingStart(model=caseSharingLogs.model.NONE)');
    });
});

const INACTIVE: InactiveAccountAuditLogEntry = {
    id: 11,
    accountRole: 'CONSULTANT',
    accountId: 'uuid-1',
    accountName: 'Moe Szyslak',
    accountTenantId: 3,
    accountTenantName: 'Caritas Springfield',
    lastActivityAt: '2026-06-01T08:00:00Z',
    thresholdDays: 180,
    recipientAdminId: 'a-1',
    recipientAdminName: 'Spider Pig',
    recipientEmail: 'spider.pig@example.org',
    emailDispatched: true,
    createDate: '2026-12-10T02:00:00Z',
};

describe('inactiveAccountRow', () => {
    it('is a system step about the account; the e-mail address is never shown', () => {
        const row = inactiveAccountRow(INACTIVE, t, (iso) => `day(${iso})`);
        expect(row).toMatchObject({
            actor: 'logs.values.system',
            subject: 'Moe Szyslak',
            tenant: 'Caritas Springfield',
            agency: 'logs.values.none',
            badge: { label: 'inactiveAudit.role.CONSULTANT' },
            change: 'logs.change.inactive(date=day(2026-06-01T08:00:00Z),days=180)',
            detail: 'logs.change.inactiveSent(name=Spider Pig)',
        });
        expect(shownText(row)).not.toMatch(/example\.org|uuid-1/);
    });

    it('reads an advice seeker, who has no name by contract, by the role, never by ID', () => {
        const row = inactiveAccountRow(
            { ...INACTIVE, accountRole: 'ASKER', accountName: null, emailDispatched: false, lastActivityAt: null },
            t,
            (iso) => iso,
        );
        expect(row.subject).toBe('logs.values.asker');
        expect(row.change).toBe('logs.change.inactiveNoActivity(days=180)');
        expect(row.detail).toBe('logs.change.inactiveNotSent(name=Spider Pig)');
    });

    it('says neither "sent" nor "not sent" when the dispatch is unknown', () => {
        const row = inactiveAccountRow({ ...INACTIVE, emailDispatched: null }, t, (iso) => iso);
        expect(row.detail).toBe('logs.change.inactiveUnknown(name=Spider Pig)');
        expect(inactiveAccountRow({ ...INACTIVE, accountName: null }, t, (iso) => iso).subject).toBe(
            'logs.values.unknown',
        );
    });
});
