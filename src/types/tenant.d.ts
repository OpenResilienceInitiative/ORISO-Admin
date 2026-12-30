export interface TenantSettings {
    activeLanguages?: string[];
    featureAppointmentsEnabled?: boolean | null;
    featureDemographicsEnabled?: boolean | null;
    featureStatisticsEnabled?: boolean | null;
    /** ORISO-Frontend#1870: label on Erstanfragen from the agency link; default on. */
    featureAgencyLinkLabelEnabled?: boolean | null;
    featureGroupChatV2Enabled?: boolean | null;
    featureTeamDiscussionEnabled?: boolean | null;
    /** ORISO-Frontend#2491: the team chat of a case stays open after the enquiry is accepted. */
    featureMultipleSupervisorsEnabled?: boolean | null;
    featureTeamDiscussionAfterAcceptEnabled?: boolean | null;
    featureCentralDataProtectionTemplateEnabled?: boolean | null;
    featureAnonymousChatEnabled?: boolean | null;
    featureCallsEnabled?: boolean | null;
    featureSupervisionEnabled?: boolean | null;
    featureSupervisionAnonymousChatsEnabled?: boolean | null;
    featureSupervisionOneOnOneChatsEnabled?: boolean | null;
    featureAudioCallsEnabled?: boolean | null;
    featureAudioCallsAnonymousChatsEnabled?: boolean | null;
    featureAudioCallsOneOnOneChatsEnabled?: boolean | null;
    featureAudioCallsGroupChatsEnabled?: boolean | null;
    featureAudioCallsSupervisionChatsEnabled?: boolean | null;
    featureVideoCallsEnabled?: boolean | null;
    featureVideoCallsAnonymousChatsEnabled?: boolean | null;
    featureLiveChatAccountConversionEnabled?: boolean | null;
    featureVideoCallsOneOnOneChatsEnabled?: boolean | null;
    featureVideoCallsGroupChatsEnabled?: boolean | null;
    featureVideoCallsSupervisionChatsEnabled?: boolean | null;
    featureThreadsEnabled?: boolean | null;
    featureThreadsAnonymousChatsEnabled?: boolean | null;
    featureThreadsGroupChatsEnabled?: boolean | null;
    featureThreadsOneOnOneEnabled?: boolean | null;
    featureThreadsSupervisionChatsEnabled?: boolean | null;
    featureVoiceMessagesEnabled?: boolean | null;
    featureVoiceMessagesAnonymousChatsEnabled?: boolean | null;
    featureVoiceMessagesOneOnOneChatsEnabled?: boolean | null;
    featureVoiceMessagesGroupChatsEnabled?: boolean | null;
    featureVoiceMessagesSupervisionChatsEnabled?: boolean | null;
    featureMediaUploadEnabled?: boolean | null;
    featureMediaUploadAnonymousChatsEnabled?: boolean | null;
    featureMediaUploadOneOnOneChatsEnabled?: boolean | null;
    featureMediaUploadGroupChatsEnabled?: boolean | null;
    featureMediaUploadSupervisionChatsEnabled?: boolean | null;
    featureMediaInlineDisplayEnabled?: boolean | null;
    featureMediaInlineDisplayAnonymousChatsEnabled?: boolean | null;
    featureMediaInlineDisplayOneOnOneChatsEnabled?: boolean | null;
    featureMediaInlineDisplayGroupChatsEnabled?: boolean | null;
    featureMediaInlineDisplaySupervisionChatsEnabled?: boolean | null;
    featureMediaAiScanEnabled?: boolean | null;
    featureMediaAiScanAnonymousChatsEnabled?: boolean | null;
    featureMediaAiScanOneOnOneChatsEnabled?: boolean | null;
    featureMediaAiScanGroupChatsEnabled?: boolean | null;
    featureMediaAiScanSupervisionChatsEnabled?: boolean | null;
    // ORISO-Frontend#2491: what the team chat on an enquiry offers (policies like supervision).
    featureVideoCallsTeamDiscussionsEnabled?: boolean | null;
    featureAudioCallsTeamDiscussionsEnabled?: boolean | null;
    featureVoiceMessagesTeamDiscussionsEnabled?: boolean | null;
    featureThreadsTeamDiscussionsEnabled?: boolean | null;
    featureMediaUploadTeamDiscussionsEnabled?: boolean | null;
    featureMediaInlineDisplayTeamDiscussionsEnabled?: boolean | null;
    featureMediaAiScanTeamDiscussionsEnabled?: boolean | null;
    featureSystemNotificationEmailsEnabled?: boolean | null;
    /** Missing on legacy tenants until their mail route has been audited. */
    smtpMode?: 'PLATFORM' | 'OWN' | null;
    smtp?: {
        enabled?: boolean | null;
        host?: string | null;
        port?: number | null;
        secure?: boolean | null;
        username?: string | null;
        /** Write-only: sent to set/rotate the password, never returned by the API (#730). */
        password?: string | null;
        /** Read-only: whether an SMTP password is stored for this tenant. */
        passwordSet?: boolean | null;
        from?: string | null;
    };
    tenantAdminControls?: {
        permissionsPageEnabled?: boolean | null;
        allowedPermissionToggles?: TenantAdminPermissionToggles;
        /** Per-feature flags an upper role locks on for lower roles (enforced-on). See ADR-013. */
        enforcedPermissionToggles?: TenantAdminPermissionToggles;
    };
}

interface TenantAdminPermissionToggles {
    anonymousChat?: boolean | null;
    groupChat?: boolean | null;
    appearance?: boolean | null;
    calls?: boolean | null;
    supervision?: boolean | null;
    supervisionAnonymousChats?: boolean | null;
    supervisionOneOnOneChats?: boolean | null;
    audioCalls?: boolean | null;
    audioCallsAnonymousChats?: boolean | null;
    audioCallsOneOnOneChats?: boolean | null;
    audioCallsGroupChats?: boolean | null;
    audioCallsSupervisionChats?: boolean | null;
    videoCalls?: boolean | null;
    videoCallsAnonymousChats?: boolean | null;
    videoCallsOneOnOneChats?: boolean | null;
    videoCallsGroupChats?: boolean | null;
    videoCallsSupervisionChats?: boolean | null;
    threads?: boolean | null;
    threadsAnonymousChats?: boolean | null;
    threadsOneOnOneChats?: boolean | null;
    threadsGroupChats?: boolean | null;
    threadsSupervisionChats?: boolean | null;
    voiceMessages?: boolean | null;
    voiceMessagesAnonymousChats?: boolean | null;
    voiceMessagesOneOnOneChats?: boolean | null;
    voiceMessagesGroupChats?: boolean | null;
    voiceMessagesSupervisionChats?: boolean | null;
    teamDiscussion?: boolean | null;
    multipleSupervisors?: boolean | null;
    teamDiscussionAfterAccept?: boolean | null;
    videoCallsTeamDiscussions?: boolean | null;
    audioCallsTeamDiscussions?: boolean | null;
    voiceMessagesTeamDiscussions?: boolean | null;
    threadsTeamDiscussions?: boolean | null;
    mediaUploadTeamDiscussions?: boolean | null;
    mediaInlineDisplayTeamDiscussions?: boolean | null;
    mediaAiScanTeamDiscussions?: boolean | null;
}

/** Same shape as an agency's `dataProtectionOfficerContact`. */
export interface TenantDataProtectionOfficer {
    nameAndLegalForm?: string | null;
    street?: string | null;
    postcode?: string | null;
    city?: string | null;
    phoneNumber?: string | null;
    email?: string | null;
}

export interface BasicTenantData {
    active?: boolean | null;
    /** T-W12: false while a Träger from public onboarding waits for the platform operator. */
    approved?: boolean | null;
    /** Set while the Träger is being deleted (ORISO-Admin#1525); absent otherwise. */
    deleteDate?: string | null;
    id: number | null;
    key?: number | null;
    name: string;
    beraterCount?: number;
    subdomain?: string;
    /** Optional postal address of the tenant (NEW shared API field). */
    address?: string;
    /** Optional free-text description of the tenant (NEW shared API field). */
    description?: string;
    /**
     * Mail-footer sender block of the Träger (TenantService, Frank 2026-09-23), all optional.
     * Full legal name, e.g. "Caritasverband für die Erzdiözese Musterstadt e.V." (max 255).
     */
    legalName?: string | null;
    /** Contact e-mail address (max 255). */
    contactEmail?: string | null;
    /** Contact phone number (max 64). */
    contactPhone?: string | null;
    /**
     * Optional DPO of the Träger (Admin#1067), inherited by Beratungsstellen without their own.
     * Absent keeps the stored value; all fields blank clears it.
     */
    dataProtectionOfficer?: TenantDataProtectionOfficer | null;
    createDate?: string;
    startServiceDate?: string; // to-do: show startServiceDate instead of createDate
    updateDate?: string;
    isSuperAdmin: boolean;
    userRoles: string[];
    licensing?: {
        allowedNumberOfUsers: number | 0;
        videoFeature?: boolean;
    };
    consultingType?: string; // to-do: define what other consulting types are available besides Beratung
    twoFactorAuth?: boolean; // to-do: toggeable for different usertypes (consultants and advice seekers)
    formalLanguage?: boolean;
    settings: TenantSettings;
}

export interface TenantData extends BasicTenantData {
    theming: {
        assistantName?: string | null;
        assistantIcon?: string | null;
        logo: string;
        favicon: string;
        associationLogo?: string;
        primaryColor: string;
        secondaryColor: string | null;
        accent?: string | null;
        signal?: string | null;
        /** Grautonwärme −12 … +12, 0 neutral. Null: not set here, the platform's value applies. */
        greyWarmth?: number | null;
        /** ORISO-Admin#1527. The effective set in a public read; null or absent reads as animals. */
        avatarSetAskers?: 'animals' | 'geometry' | 'persons' | null;
        avatarSetCounsellors?: 'animals' | 'geometry' | 'persons' | 'initials' | null;
    };
    content: {
        impressum: string | null;
        privacy: string | null;
        termsAndConditions: string | null;
        claim: string;
        /** Stored language maps next to the resolved strings (TenantService `Content`). */
        impressumLanguages?: Record<string, string> | null;
        privacyLanguages?: Record<string, string> | null;
    };
}
