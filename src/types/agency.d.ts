import { PostCodeRange } from '../api/agency/getAgencyPostCodeRange';
import { CounsellingRelation } from '../enums/CounsellingRelation';
import { PermissionToggleVisibility } from './PermissionToggleVisibility';
import { TenantSettings } from './tenant';
import { TopicData } from './topic';
import type { CaseSharingApiMode, PolicyValue } from './permissionPolicy';

/**
 * Platform-wide governance for agency-level toggles (a singleton, super-admin owned). The
 * backend injects it into every agency's `settings` on read; it is never persisted per agency.
 */
export interface AgencyAdminControls {
    permissionsPageEnabled?: boolean;
    allowedPermissionToggles?: PermissionToggleVisibility;
    enforcedPermissionToggles?: PermissionToggleVisibility;
}

/**
 * Agency-level feature settings — the same flag vocabulary as the tenant level (minus
 * tenant-only concerns like SMTP), plus the injected read-only platform controls.
 */
export type AgencySettings = Omit<TenantSettings, 'smtp' | 'tenantAdminControls'> & {
    agencyAdminControls?: AgencyAdminControls;
    /**
     * Centre-owned "Weitere Beratung im Live-Chat empfehlen" (ORISO-Frontend#2251). Absent or null
     * means off; not cascaded from the Träger. Only Träger and platform admins may change it.
     */
    featureLiveChatFurtherCounsellingEnabled?: boolean | null;
    /** The centre's own case sharing choice (ORISO-TenantService#374); absent = none of its own. */
    caseSharingMode?: CaseSharingApiMode | null;
    /** Read-only effective case sharing mode of the centre, resolved by the AgencyService. */
    caseSharing?: PolicyValue<CaseSharingApiMode>;
    /** Read-only effective policies; the agency's own overrides remain the boolean settings. */
    permissionPolicies?: Record<string, PolicyValue<boolean>>;
};

export interface AgencyDemographicsData {
    age?: string[];
    ageFrom?: number;
    ageTo?: number;
    genders?: string[];
}

export interface AgencyContact {
    nameAndLegalForm: string;
    street: string;
    postcode: string;
    city: string;
    phoneNumber: string;
    email: string;
}

/**
 * Whether one Fachbereich (agency × topic) carries legal texts of its own, i.e. has left the
 * inherited agency-wide text. Mirrors `AgencyAdminDepartmentDTO` on the admin agency read.
 */
export interface AgencyDepartmentPublicationState {
    topicId: number;
    hasPublishedDpp?: boolean;
    hasPublishedImprint?: boolean;
}

export interface AgencyData {
    id: string | null;
    name: string;
    city: string;
    counsellingRelations: CounsellingRelation[];
    topics: TopicData[];
    /**
     * One entry per assigned topic with the publication state of that Fachbereich's OWN legal
     * texts (ORISO-AgencyService#259). Lets the Fachbereich switcher mark who has left the
     * inherited text and will therefore not receive a change to the agency-wide one (#583).
     * Absent while that endpoint is not deployed — the switcher then simply shows no markers.
     */
    departments?: AgencyDepartmentPublicationState[];
    // ADR-014: multi-select topic picker — the form field holds the agency's departments as
    // labelInValue Options (or undefined when the field never rendered, which is distinct from an
    // empty array). The lone-Option shape from the former single-select stays accepted.
    topicIds?: { value: string; label: string } | Array<{ value: string; label: string }> | string[];
    consultantIds?: Array<{ value: string; label: string }> | string[];
    consultantAssignmentFailed?: boolean;
    /** The centre was created, but its postcode ranges were not saved. */
    postCodeRangesFailed?: boolean;
    demographics?: AgencyDemographicsData;
    description: string;
    offline: boolean;
    active?: boolean | null;
    ownActive?: boolean;
    tenantActive?: boolean | null;
    restrictions?: string[];
    /** ORISO-Frontend#3068: own texts the centre has not published for at least one topic. */
    missingLegalTexts?: ('PRIVACY' | 'IMPRINT' | 'CONSENT')[];
    /** Topics hidden from advice seekers because one of these texts is missing. */
    legallyBlockedTopicIds?: number[];
    online: boolean;
    postcode: string;
    street?: string;
    houseNumber?: string;
    floorBuilding?: string;
    country?: string;
    phone?: string;
    phoneSecondary?: string;
    email?: string;
    openingHours?: string;
    teamAgency: boolean;
    consultingType: string;
    status: string | undefined;
    deleteDate: string | null | undefined;
    createDate?: string; // Already returned by backend
    updateDate?: string; // Already returned by backend
    postCodes?: PostCodeRange[];
    /** Registration-card choice: false means all postal-code areas. Absent on other card patches. */
    postCodeRangesActive?: boolean;
    dataProtection: {
        dataProtectionResponsibleEntity:
            | 'AGENCY_RESPONSIBLE'
            | 'ALTERNATIVE_REPRESENTATIVE'
            | 'DATA_PROTECTION_OFFICER';
        agencyDataProtectionResponsibleContact: AgencyContact | null;
        alternativeDataProtectionRepresentativeContact: AgencyContact | null;
        dataProtectionOfficerContact: AgencyContact | null;
    };
    content?: {
        impressum?: Record<string, string>;
        privacy?: Record<string, string>;
        /**
         * Beratungsstelle-level consent sentence belonging to `privacy` (ADR-021
         * decision 4), language → sentence. TODO(#250): built by ORISO-AgencyService
         * branch `feat/legal-text-versioning-250`; `undefined` means the deployed
         * backend has no such field and the consent editor stays hidden.
         */
        privacyConsent?: Record<string, string>;
        termsAndConditions?: Record<string, string>;
        confirmPrivacy?: boolean;
        confirmTermsAndConditions?: boolean;
    };
    agencyLogo: string | null;
    tenantId: number;
    tenantName?: string;
    settings?: AgencySettings;
}
