import type { LinksTabKey } from '../../constants/linksAccess';

/**
 * Shared ORISO product-tour domain contract.
 *
 * The same names and semantics are implemented app-locally in ORISO-Frontend
 * and ORISO-Admin (design: 0 - Docs/plans/2026-07-18-react-joyride-product-tours-design.md).
 * Definitions carry i18n keys and behavior metadata only — never rendered text.
 */

export type TourAudience = 'asker' | 'consultant' | 'agency_admin' | 'tenant_admin' | 'platform_admin';

export type TourStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export type TourPlacement = 'auto' | 'center' | 'top' | 'bottom' | 'left' | 'right';

export interface TourStep {
    id: string;
    /** Route to navigate to before showing this step; relative app path. */
    route?: string;
    /** Earlier navigation or menu-opening step to replay if a saved target is no longer present. */
    resumeVia?: string;
    /**
     * Semantic target name resolved as `[data-tour-target="<name>"]`.
     * Empty string means a centered step without a page target. Names
     * separated by a space scope the last one to the anchors around it.
     */
    target: string;
    titleKey: string;
    contentKey: string;
    placement?: TourPlacement;
    /**
     * The anchor exists only for some roles, layouts or content (e.g. the
     * desktop sidebar). The adapter skips a missing target anyway; the flag
     * documents that the tour must still complete without this step.
     */
    optional?: boolean;
    /**
     * The step finishes through the admin's own click on the target (or on
     * `target` when set) instead of "Weiter". Use it only for controls that
     * navigate or open something harmless; never for save, send or delete.
     */
    advanceOn?: { type: 'click'; target?: string };
    /** No "Zurück" on this step, e.g. right after a click that navigated away. */
    hideBack?: boolean;
    /**
     * An example the tooltip can open in a dialog ("Beispiel ansehen"): a mail,
     * a legal text with a copy button, a version history. Mock data only.
     */
    preview?: TourPreviewId;
    /** Keep the live page inert while a separate rehearsal dialog can receive focus. */
    inertPage?: boolean;
}

/** The examples a tour step may open; see `previews/tourPreviews.tsx`. */
export type TourPreviewId =
    | 'tenant-admin-create-practice'
    | 'tenant-admin-invite-practice'
    | 'tenant-admin-invite-mail'
    | 'counsellor-invite-mail'
    | 'dpa-signature-practice'
    | 'legal-template-compare'
    | 'legal-imprint-sample'
    | 'legal-privacy-sample'
    | 'legal-versions'
    | 'legal-translation'
    | 'legal-ladder'
    | 'feature-ladder'
    | 'journey-practice'
    | 'feature-access-mail-practice'
    | 'feature-access-live-chat-practice'
    | 'agency-go-live'
    | 'legal-send-audience'
    | 'account-delete';

export interface TourDefinition {
    id: string;
    version: number;
    surface: 'frontend' | 'admin';
    audiences: TourAudience[];
    titleKey: string;
    summaryKey: string;
    steps: TourStep[];
    /** A voluntary next tour offered on the final step when its page is available. */
    followUp?: { tourId: string; labelKey: string; requiredLinksTab: LinksTabKey };
}

export interface TourProgress {
    tourId: string;
    tourVersion: number;
    status: TourStatus;
    currentStepId?: string;
    startedAt?: string;
    /**
     * Timestamp of reaching a terminal status — set for BOTH 'completed' and
     * 'skipped'. `status` is the single source of truth for the outcome;
     * consumers must never infer completion from this field alone.
     */
    completedAt?: string;
}

export type TourEvent =
    | 'tour_started'
    | 'step_viewed'
    | 'step_completed'
    | 'tour_skipped'
    | 'tour_completed'
    | 'tour_restarted'
    | 'target_missing';
