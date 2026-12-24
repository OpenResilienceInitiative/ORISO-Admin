import { CounsellorAvatarKind } from '../utils/counsellorAvatar';
import { AgencyData } from './agency';
import { Status } from './status';
import { TopicData } from './topic';

export interface CounselorData {
    lastname: string;
    firstname: string;
    email: string;
    /** Read-only login flag; null/omitted means that the identity status is unknown. */
    active?: boolean | null;
    gender: string;
    id: string;
    phone: string;
    agencies: Array<Partial<AgencyData>>;
    agencyIds: string[];
    username: string;
    key: string;
    formalLanguage: boolean;
    absent: boolean;
    absenceMessage?: string;
    deleteDate?: string | null;
    /** The account was deleted at once: the server refuses to cancel that (ORISO-Frontend#2974). */
    deletionImmediate?: boolean;
    status: Status;
    twoFactorAuth?: boolean;
    isGroupchatConsultant?: boolean;
    isSupervisor?: boolean;
    /**
     * Supervision (auto-assigned), ADR-008: the consultant id of this counsellor's standing
     * supervisor, auto-attached read-only to every case the counsellor accepts. At most one.
     * Backend semantics: omitted/null keeps the stored value, '' clears it.
     */
    assignedSupervisorId?: string;
    /** The PUBLIC display name — the name advice seekers see. */
    displayName?: string;
    /** Optional internal display name; internal surfaces fall back to displayName when empty. */
    internalDisplayName?: string;
    salutation?: string;
    position?: string;
    title?: string;
    /**
     * The counsellor avatar (#1046) — the PUBLIC face shown to advice seekers.
     * `ICON` carries a motif id in `avatarId`; `INITIALS` carries none;
     * `PICTURE` is the reserved extension point for the upload of #1048/#1049.
     * Both absent = the counsellor never chose; rendering falls back to initials.
     */
    avatarKind?: CounsellorAvatarKind | null;
    avatarId?: string | null;
    /** Only present/writable for tenant-level admins (tenant admin / platform admin). */
    adminRemarks?: string;
    publicSlug?: string;
    pendingPublicSlug?: string;
    publicSlugStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
    rejectPendingPublicSlug?: boolean;
    hasOtherIdentity?: boolean;
    otherIdentityTypes?: ('TENANT_ADMIN' | 'AGENCY_ADMIN')[];
    tenantId: string;
    tenantName: string;
    tenantSubdomain?: string;
    createDate?: string;
    updateDate?: string;
    topics?: TopicData[];
    /** null = keep the stored topics. */
    topicIds?: Array<{ value: string; label: string }> | string[] | null;
    /** #1264: topics per centre; an entry without agencyId is legacy and valid at every centre. */
    topicsByAgency?: Array<{ agencyId?: number | null; topicIds?: number[] }>;
}
