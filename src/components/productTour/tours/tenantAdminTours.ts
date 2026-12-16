import routePathNames from '../../../appConfig';
import { FIRST_AGENCY_PARAM } from '../tourRouteParams';
import type { TourDefinition, TourStep } from '../types';

/**
 * Träger-admin walkthroughs (ORISO-Admin, use-case tours). Each tour walks one
 * journey on the real pages. Watch steps keep the page inert; a click step
 * ("Klicken Sie auf …") only ever targets navigation, never save, send or
 * delete. Examples with mock data open from the tooltip.
 *
 * Every step after a click carries its own route, so "Zurück", a phone layout
 * without the sidebar, or a role without that link still lands on the page.
 * A tab click step carries none: the tabs exist on every page of the section,
 * and a route would move the admin away from the page they just opened.
 * Role-, data- or layout-dependent anchors are optional: the tour completes
 * on any Träger account.
 */
const keys = (tourId: string, stepId: string): Pick<TourStep, 'titleKey' | 'contentKey'> => ({
    titleKey: `productTour.${tourId}.step.${stepId}.title`,
    contentKey: `productTour.${tourId}.step.${stepId}.content`,
});

const tour = (
    id: string,
    i18nId: string,
    steps: Array<Omit<TourStep, 'titleKey' | 'contentKey'> & Partial<TourStep>>,
): TourDefinition => ({
    id,
    version: 1,
    surface: 'admin',
    audiences: ['tenant_admin', 'platform_admin'],
    titleKey: `productTour.${i18nId}.title`,
    summaryKey: `productTour.${i18nId}.summary`,
    steps: steps.map((step) => ({ ...keys(i18nId, step.id), ...step })),
});

const intro = (route: string) => ({ id: 'intro', route, target: '', placement: 'center' as const });
const done = { id: 'done', target: '', placement: 'center' as const };

/** 1 — Add further Träger admins: create directly, or invite by e-mail. */
export const tenantAdminsTour: TourDefinition = {
    ...tour('tenant-admins-add', 'tenantAdmins', [
        intro(routePathNames.home),
        {
            id: 'open-accounts',
            target: 'admin-nav-counselors',
            placement: 'right',
            advanceOn: { type: 'click' },
            optional: true,
        },
        {
            id: 'list',
            route: routePathNames.tenantAdmins,
            target: 'tab-tenant-admins',
            advanceOn: { type: 'click' },
            optional: true,
        },
        { id: 'new', route: routePathNames.tenantAdmins, target: 'users-new', advanceOn: { type: 'click' } },
        {
            id: 'form',
            route: `${routePathNames.tenantAdmins}/add`,
            target: 'user-form',
            placement: 'right',
            preview: 'tenant-admin-create-practice',
            inertPage: true,
        },
        {
            id: 'open-invite',
            target: 'admin-nav-links',
            placement: 'right',
            advanceOn: { type: 'click' },
            optional: true,
        },
        // "Einladen" opens on the provider invitations: nothing to click.
        { id: 'invite', route: routePathNames.linksTenants, target: 'tab-tenants', optional: true },
        {
            id: 'invite-form',
            route: routePathNames.linksTenants,
            target: 'invite-panel',
            placement: 'right',
            preview: 'tenant-admin-invite-practice',
            inertPage: true,
        },
        { id: 'board', route: routePathNames.linksTenants, target: 'invite-board', placement: 'left', optional: true },
        { id: 'progress', route: routePathNames.linksTenants, target: 'invite-row-progress', optional: true },
        {
            id: 'row-actions',
            route: routePathNames.linksTenants,
            target: 'invite-row-actions',
            placement: 'left',
            optional: true,
        },
        done,
    ]),
    followUp: {
        tourId: 'counsellor-accounts',
        labelKey: 'productTour.tenantAdmins.followUp',
        requiredLinksTab: 'counsellor',
    },
};

/** 2 — Counsellor accounts: invite (with the send options and the overview), or create directly. */
export const counsellorAccountsTour = tour('counsellor-accounts', 'counsellorAccounts', [
    intro(routePathNames.home),
    {
        id: 'open-invite',
        target: 'admin-nav-links',
        placement: 'right',
        advanceOn: { type: 'click' },
        optional: true,
    },
    // "Einladen" opens on the provider invitations; the admin switches tabs.
    { id: 'tab', target: 'tab-counsellor', advanceOn: { type: 'click' }, optional: true },
    { id: 'who', route: routePathNames.linksCounsellor, target: 'invite-fields', placement: 'right' },
    { id: 'role', route: routePathNames.linksCounsellor, target: 'invite-role', placement: 'right', optional: true },
    {
        id: 'template',
        route: routePathNames.linksCounsellor,
        target: 'invite-template',
        placement: 'right',
        preview: 'counsellor-invite-mail',
        optional: true,
    },
    { id: 'send', route: routePathNames.linksCounsellor, target: 'invite-send', placement: 'right' },
    {
        id: 'send-menu',
        route: routePathNames.linksCounsellor,
        target: 'invite-send split-menu',
        placement: 'right',
        advanceOn: { type: 'click' },
        optional: true,
    },
    {
        id: 'send-options',
        resumeVia: 'send-menu',
        target: 'split-menu-list',
        placement: 'right',
        optional: true,
    },
    { id: 'board', route: routePathNames.linksCounsellor, target: 'invite-board', placement: 'left', optional: true },
    { id: 'progress', route: routePathNames.linksCounsellor, target: 'invite-row-progress', optional: true },
    { id: 'row-role', route: routePathNames.linksCounsellor, target: 'invite-row-role', optional: true },
    {
        id: 'row-actions',
        route: routePathNames.linksCounsellor,
        target: 'invite-row-actions',
        placement: 'left',
        optional: true,
    },
    {
        id: 'open-accounts',
        target: 'admin-nav-counselors',
        placement: 'right',
        advanceOn: { type: 'click' },
        optional: true,
    },
    {
        id: 'direct',
        target: 'tab-counsellors',
        advanceOn: { type: 'click' },
        optional: true,
    },
    { id: 'new', route: routePathNames.consultants, target: 'users-new', advanceOn: { type: 'click' } },
    { id: 'form', route: `${routePathNames.consultants}/add`, target: 'user-form', placement: 'right' },
    done,
]);

/** 3 — Edit and delete accounts; the same works for every role you may manage. */
export const editAccountsTour = tour('accounts-edit-delete', 'editAccounts', [
    intro(routePathNames.consultants),
    { id: 'list', route: routePathNames.consultants, target: 'users-list', placement: 'top' },
    // Table layout only; phones show cards without this anchor.
    {
        id: 'actions',
        route: routePathNames.consultants,
        target: 'users-row-actions',
        placement: 'left',
        optional: true,
    },
    {
        id: 'open-account',
        route: routePathNames.consultants,
        target: 'users-row-edit',
        placement: 'left',
        advanceOn: { type: 'click' },
        optional: true,
    },
    // The account page has an id in its route; after the click there is no way back.
    {
        id: 'edit',
        resumeVia: 'open-account',
        target: 'user-edit',
        placement: 'bottom',
        hideBack: true,
        optional: true,
    },
    { id: 'delete', target: '', placement: 'center', preview: 'account-delete' },
    { id: 'restore', target: '', placement: 'center' },
    { id: 'other-roles', route: routePathNames.agencyAdmins, target: 'tab-agency-admins', optional: true },
    done,
]);

const legalRoute = `${routePathNames.themeSettings}/legal`;
const appearanceRoute = `${routePathNames.themeSettings}/general`;
const agencyRoute = (section: string) => `${routePathNames.agency}/${FIRST_AGENCY_PARAM}/${section}`;

/**
 * The way to one centre, shown instead of jumping there: "Beratungsstellen"
 * in the sidebar, then the pencil of the first centre. Optional, so a phone
 * layout or a missing link falls through to the next step's route.
 */
const toFirstAgency = (withNav: boolean): Array<Omit<TourStep, 'titleKey' | 'contentKey'>> => [
    ...(withNav
        ? [
              {
                  id: 'agency-nav',
                  target: 'admin-nav-agency',
                  placement: 'right' as const,
                  advanceOn: { type: 'click' as const },
                  optional: true,
              },
          ]
        : []),
    {
        id: 'agency-open',
        route: routePathNames.agency,
        target: 'agency-row-edit',
        placement: 'left',
        advanceOn: { type: 'click' },
        optional: true,
    },
];

/** A tab of the centre page, clicked by the admin. No route: the tabs exist on every tab of the centre. */
const agencyTab = (id: string, tab: string): Omit<TourStep, 'titleKey' | 'contentKey'> => ({
    id,
    target: tab,
    advanceOn: { type: 'click' },
    optional: true,
});

/** 4 — Träger legal texts: what they are for, write, version, translate, publish, pass on. */
/** Jobs only a Träger does: its own legal texts, its contract documents, putting its centres live. */
const forTraeger = (definition: TourDefinition): TourDefinition => ({ ...definition, audiences: ['tenant_admin'] });

/** A tour that gained steps is a fresh progress scope, so admins who finished it are offered it again. */
const gainedSteps = (definition: TourDefinition): TourDefinition => ({ ...definition, version: 2 });

/**
 * A centre's own texts, folded into the one legal-texts tour (Frank, 9 Dec): open the centre imprint,
 * adopt the Träger template, write one for a department. Ids carry an `agency-` prefix so they stay
 * unique next to the Träger steps; the texts are the former centre tour's.
 */
const centreLegalSteps = (): Array<Omit<TourStep, 'titleKey' | 'contentKey'> & Partial<TourStep>> =>
    [
        {
            id: 'open-imprint',
            route: agencyRoute('legal-settings'),
            target: 'agency-legal-imprint-open',
            advanceOn: { type: 'click' as const },
            optional: true,
        },
        // A reload closes the imprint editor: continuing here replays the opener first.
        {
            id: 'adopt',
            target: 'agency-legal-imprint legal-proposal-adopt',
            placement: 'top' as const,
            resumeVia: 'agency-open-imprint',
            optional: true,
        },
        {
            id: 'department',
            target: 'agency-legal-imprint legal-department',
            resumeVia: 'agency-open-imprint',
            optional: true,
        },
    ].map((step) => ({ ...step, id: `agency-${step.id}`, ...keys('agencyLegal', step.id) }));

export const tenantLegalTour = gainedSteps(
    forTraeger(
        tour('tenant-legal-texts', 'tenantLegal', [
            intro(legalRoute),
            { id: 'tab', route: legalRoute, target: 'tab-legal', optional: true },
            {
                id: 'open-imprint',
                route: legalRoute,
                target: 'legal-imprint-open',
                advanceOn: { type: 'click' },
                optional: true,
            },
            { id: 'status', route: legalRoute, target: 'legal-imprint-head', optional: true },
            { id: 'edit', target: 'legal-imprint legal-edit', advanceOn: { type: 'click' }, optional: true },
            // The function bar is only on screen once the editor is open.
            { id: 'template', target: 'legal-imprint legal-tools', preview: 'legal-imprint-sample', optional: true },
            {
                id: 'compare',
                resumeVia: 'open-imprint',
                target: 'legal-imprint legal-tools',
                preview: 'legal-template-compare',
                inertPage: true,
                optional: true,
            },
            { id: 'save', target: 'legal-imprint legal-actions', preview: 'legal-versions', optional: true },
            { id: 'translate', target: 'legal-imprint legal-language', preview: 'legal-translation', optional: true },
            { id: 'publish', target: 'legal-imprint legal-publish', optional: true },
            { id: 'forward', target: 'legal-imprint legal-forward', preview: 'legal-send-audience', optional: true },
            {
                id: 'open-privacy',
                route: legalRoute,
                target: 'legal-privacy-open',
                advanceOn: { type: 'click' },
                optional: true,
            },
            { id: 'edit-privacy', target: 'legal-privacy legal-edit', advanceOn: { type: 'click' }, optional: true },
            { id: 'consent', target: 'legal-privacy legal-consent', preview: 'legal-privacy-sample', optional: true },
            ...toFirstAgency(true),
            agencyTab('agency-tab', 'tab-legal-settings'),
            {
                id: 'for-agency',
                route: agencyRoute('legal-settings'),
                target: 'agency-legal-imprint-head',
                preview: 'legal-ladder',
                optional: true,
            },
            ...centreLegalSteps(),
            done,
        ]),
    ),
);

/** 5 — A centre's own legal texts: adopt the Träger template, adapt, consent, versions, translations. */
export const agencyLegalTour = tour('agency-legal-texts', 'agencyLegal', [
    intro(routePathNames.agency),
    { id: 'who-publishes', route: routePathNames.agency, target: '', placement: 'center', preview: 'legal-ladder' },
    ...toFirstAgency(false),
    agencyTab('tab', 'tab-legal-settings'),
    {
        id: 'open-imprint',
        route: agencyRoute('legal-settings'),
        target: 'agency-legal-imprint-open',
        advanceOn: { type: 'click' },
        optional: true,
    },
    { id: 'status', route: agencyRoute('legal-settings'), target: 'agency-legal-imprint-head', optional: true },
    { id: 'adopt', target: 'agency-legal-imprint legal-proposal-adopt', placement: 'top', optional: true },
    { id: 'department', target: 'agency-legal-imprint legal-department', optional: true },
    { id: 'edit', target: 'agency-legal-imprint legal-edit', advanceOn: { type: 'click' }, optional: true },
    {
        id: 'template',
        target: 'agency-legal-imprint legal-tools',
        preview: 'legal-imprint-sample',
        optional: true,
    },
    {
        id: 'compare',
        resumeVia: 'open-imprint',
        target: 'agency-legal-imprint legal-tools',
        preview: 'legal-template-compare',
        inertPage: true,
        optional: true,
    },
    { id: 'save', target: 'agency-legal-imprint legal-actions', preview: 'legal-versions', optional: true },
    {
        id: 'open-privacy',
        route: agencyRoute('legal-settings'),
        target: 'agency-legal-privacy-open',
        advanceOn: { type: 'click' },
        optional: true,
    },
    { id: 'edit-privacy', target: 'agency-legal-privacy legal-edit', advanceOn: { type: 'click' }, optional: true },
    { id: 'consent', target: 'agency-legal-privacy legal-consent', preview: 'legal-privacy-sample', optional: true },
    { id: 'translate', target: 'agency-legal-privacy legal-language', preview: 'legal-translation', optional: true },
    done,
]);

/** 6 — Visual style: images, assistant icon, languages, colours, conversation-type icons. */
export const appearanceTour = tour('tenant-appearance', 'appearance', [
    intro(appearanceRoute),
    { id: 'tab', route: appearanceRoute, target: 'tab-general', optional: true },
    { id: 'images', route: appearanceRoute, target: 'appearance-logoAndFavicon' },
    { id: 'assistant', route: appearanceRoute, target: 'appearance-assistantIdentity', optional: true },
    { id: 'languages', route: appearanceRoute, target: 'appearance-languages', optional: true },
    { id: 'colours', route: appearanceRoute, target: 'appearance-themeBuilder' },
    { id: 'open-permissions', target: 'tab-permissions', advanceOn: { type: 'click' }, optional: true },
    {
        id: 'type-icons',
        route: routePathNames.permissionsSettings,
        target: 'permissions-oneOnOne-head',
        optional: true,
    },
    { id: 'locked', target: '', placement: 'center' },
    done,
]);

/** 7 — Funktionszugriff: what can be set and the platform → Träger → centre cascade. */
export const featureAccessTour = tour('feature-access', 'featureAccess', [
    intro(routePathNames.permissionsSettings),
    { id: 'tab', route: routePathNames.permissionsSettings, target: 'tab-permissions', optional: true },
    { id: 'tiles', route: routePathNames.permissionsSettings, target: 'permissions-oneOnOne-head' },
    {
        id: 'open-tile',
        route: routePathNames.permissionsSettings,
        target: 'permissions-oneOnOne-open',
        advanceOn: { type: 'click' },
        optional: true,
    },
    { id: 'policy', target: 'permissions-oneOnOne permission-policy', optional: true },
    {
        id: 'cascade',
        target: '',
        placement: 'center',
        preview: 'feature-access-mail-practice',
        inertPage: true,
    },
    {
        id: 'live-chat',
        target: '',
        placement: 'center',
        preview: 'feature-access-live-chat-practice',
        inertPage: true,
    },
    { id: 'icons', route: routePathNames.permissionsSettings, target: 'permissions-oneOnOne-head', optional: true },
    ...toFirstAgency(true),
    agencyTab('agency', 'tab-functionalities'),
    {
        id: 'agency-view',
        route: agencyRoute('functionalities'),
        target: 'permissions-oneOnOne-head',
        optional: true,
    },
    done,
]);

/** 8 — Put a centre live; the contract documents come first. */
export const agencyGoLiveTour = gainedSteps(
    forTraeger(
        tour('agency-go-live', 'goLive', [
            { ...intro(routePathNames.home), preview: 'agency-go-live' },
            { id: 'checklist', route: routePathNames.home, target: 'home-checklist', optional: true },
            { id: 'contract', route: legalRoute, target: 'legal-dpa-head' },
            {
                id: 'contract-signing',
                target: '',
                placement: 'center',
                preview: 'dpa-signature-practice',
                inertPage: true,
            },
            {
                id: 'agency-nav',
                target: 'admin-nav-agency',
                placement: 'right',
                advanceOn: { type: 'click' },
                optional: true,
            },
            { id: 'new', route: routePathNames.agency, target: 'agency-new', optional: true },
            ...toFirstAgency(false),
            { id: 'status', route: agencyRoute('general'), target: 'section-agency-status', optional: true },
            { id: 'counsellors', route: agencyRoute('general'), target: 'agency-counsellors', optional: true },
            { id: 'where', route: agencyRoute('general'), target: 'agency-postcodes', optional: true },
            { id: 'topics', route: agencyRoute('general'), target: 'section-agency-offer-head', optional: true },
            agencyTab('legal', 'tab-legal-settings'),
            { id: 'agency-contracts', route: agencyRoute('legal-settings'), target: 'legal-dpa-head', optional: true },
            done,
        ]),
    ),
);

/** Träger-admin tours in launcher order. The centre legal tour lives on inside `tenantLegalTour`. */
export const tenantAdminTours: TourDefinition[] = [
    tenantAdminsTour,
    counsellorAccountsTour,
    editAccountsTour,
    tenantLegalTour,
    appearanceTour,
    featureAccessTour,
    agencyGoLiveTour,
];
