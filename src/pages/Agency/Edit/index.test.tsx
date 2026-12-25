import i18next from 'i18next';
import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Form } from 'antd';
import { snackbar as notification } from '../../../components/Snackbar';
import { PermissionAction } from '../../../enums/PermissionAction';
import { Resource } from '../../../enums/Resource';
import { UserRole } from '../../../enums/UserRole';
import { normalizeTopicIds } from '../../../api/agency/normalizeTopicIds';
import { AgencyPageEdit } from './index';

// Render AgencyPageEdit inside a QueryClientProvider so child components that use
// react-query (e.g. RegistrationSettings → useConsultantsOrAdminsData) don't throw
// "No QueryClient set". Retries are off so a missing queryFn never hangs the test.
const renderWithClient = (ui: React.ReactElement<any>) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(ui, {
        wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
    });
};

// Every test here mounts the whole agency edit page and drives it through real antd
// interactions. The heaviest take ~16s of CPU on an idle machine, which leaves no room
// under the project's 30s budget once CI runs files in parallel: the same test measures
// 16.2s on dev, and a run whose wall time is half its cumulative test time doubles that.
vi.setConfig({ testTimeout: 60_000 });

const mocks = vi.hoisted(() => ({
    mutate: vi.fn(),
    cardRecovery: vi.fn(),
    statusHttp: vi.fn(),
    statusOwnActive: null as boolean | null,
    mutateAsync: vi.fn(),
    isAgencySaving: false,
    navigate: vi.fn(),
    searchTenantData: vi.fn(),
    canCreateAgency: true,
    userRoles: {
        hasRole: () => true,
        isSuperAdmin: true,
        isTechnicalAccount: false,
        isTenantScopedAdmin: false,
        roles: [] as UserRole[],
        tenantId: 0,
    },
    dpaGate: { dpaPublished: true, dpaSigned: true },
    routeId: 'add',
    agencyData: undefined as any,
    createConsultantProps: undefined as any,
    tenantTopicsLoading: false,
    tenantTopicsError: false,
    tenantTopics: [] as Array<{ id: number; name: string; status: string }>,
    consultants: [] as Array<{ id: number; firstname: string; lastname: string; email: string }>,
    hasConsultants: false,
    consultantSearchFilters: [] as Array<unknown>,
    consultantSearchCalls: [] as Array<{ filters?: unknown; enabled?: boolean; rethrowOnFailure?: boolean }>,
    consultantSearchFailed: false,
    // Per Träger (the `tenantId` filter of the request): its search has not answered yet or failed.
    consultantSearchByTenant: {} as Record<string, 'pending' | 'failed'>,
    consultantSearchRefetch: vi.fn(),
    // Mounted copies of the mocked search hook, so a test can make a retry re-render them.
    consultantSearchListeners: new Set<() => void>(),
    authTenantId: 0,
    cardSaveOnError: vi.fn(),
    legalForm: {
        setFields: vi.fn(),
        scrollToField: vi.fn(),
        // The responsible card renders the responsible contact, so the service error lands there.
        getFieldsValue: () => ({
            dataProtection: { agencyDataProtectionResponsibleContact: { nameAndLegalForm: undefined } },
        }),
    },
    agencyLegalProps: undefined as any,
    agencyTabs: undefined as Array<{ to: string; titleKey: string } | false | null> | undefined,
}));

beforeEach(() => {
    mocks.canCreateAgency = true;
    mocks.consultantSearchFilters = [];
    mocks.consultantSearchCalls = [];
    mocks.consultantSearchFailed = false;
    mocks.consultantSearchByTenant = {};
    mocks.consultantSearchRefetch.mockReset();
    mocks.authTenantId = 0;
});

const translations: Record<string, string> = {
    'agency.edit.general.headline': 'Zur Übersicht',
    'agency.edit.settings.general.title': 'Allgemeine Informationen',
    'agency.edit.general.general_information': 'Allgemeine Informationen',
    'agency.edit.general.general_information.name': 'Name',
    'agency.edit.general.general_information.description': 'Beschreibung',
    'agency.edit.general.address.postcode': 'PLZ',
    'agency.edit.general.address.city': 'Stadt',
    'agency.edit.settings.title': 'Einstellungen zum Beratungsangebot',
    'agency.edit.general.more_settings.tenant.title': 'Trägerzuordnung',
    'agency.edit.form.validationFailed':
        'Die Beratungsstelle wurde nicht gespeichert. Bitte füllen Sie die markierten Pflichtfelder aus:',
    'agency.form.registrationSettings.title': 'Sichtbarkeit in der Registrierung',
    'agency.form.registrationSettings.onlineWarning': 'Beratungsstelle sichtbar machen',
    'agency.form.registrationSettings.onlineDescription': 'Sichtbar stellen',
    'agency.form.registrationSettings.consultants.label': 'Berater:innen hinzufügen',
    'agency.form.registrationSettings.consultants.selectTenantFirst':
        'Wählen Sie zuerst die Trägerzuordnung, dann können Sie Berater:innen dieses Trägers zuweisen.',
    'agency.form.registrationSettings.consultants.loadError': 'Die Berater:innen konnten nicht geladen werden.',
    'agency.form.registrationSettings.consultants.retry': 'Erneut laden',
    'agency.form.registrationSettings.consultants.noneInTenant':
        'In diesem Träger gibt es keine weiteren Berater:innen zur Auswahl.',
    'agency.form.registrationSettings.onlineNeedsConsultant':
        'Wählen Sie mindestens eine:n Berater:in aus, bevor Sie die Beratungsstelle in der Registrierung sichtbar machen.',
    'entityStatus.activationNoTopic':
        'Ordnen Sie zuerst mindestens ein Thema zu. Ohne Thema lässt sich die Beratungsstelle nicht aktiv schalten.',
    'entityStatus.activationNoActiveTopic':
        'Es gibt noch kein aktives Thema. Bitten Sie Ihre Plattform-Administration, ein Thema anzulegen oder zu aktivieren. Danach ordnen Sie es der Beratungsstelle zu und schalten sie aktiv.',
    'topics.title': 'Themen',
    'agency.edit.settings.departments': 'Themen',
    'agency.form.registrationSettings.postCodeTitle': 'Für welches Gebiet ist die Beratungsstelle sichtbar?',
    'agency.form.registrationSettings.allPostCode': 'Für alle PLZ-Gebiete',
    'agency.form.registrationSettings.onlySelectedPostCodes': 'PLZ-Gebiete definieren',
    'agency.postcode.minimum': 'Die PLZ muss aus 5 Zahlen bestehen.',
    'btn.cancel': 'Abbrechen',
    'form.errors.required': 'Bitte füllen Sie das markierte Feld aus.',
    plsSelect: 'Bitte wählen',
    save: 'Speichern',
    edit: 'Bearbeiten',
    'entityStatus.control': 'Aktiv (eigener Status)',
    'entityStatus.error.assignCounsellor': 'Ordnen Sie der Beratungsstelle zuerst mindestens eine beratende Person zu.',
    'entityStatus.error.save': 'Die Änderung wurde nicht bestätigt. Bitte den Status prüfen und erneut versuchen.',
    'agency.dpaGate.title': 'AVV-Unterschrift erforderlich',
    'agency.dpaGate.description': 'Unterschreiben Sie zuerst den AVV.',
    'errorPages.accessDenied.title': 'Schade!',
};

const t = (key: string) => translations[key] || key;
// Exercise the real status client; only the remote HTTP transport is replaced.
vi.mock('../../../api/fetchData', async (original) => ({
    ...(await original<typeof import('../../../api/fetchData')>()),
    fetchData: (...args: unknown[]) => mocks.statusHttp(...args),
}));
beforeEach(() => {
    mocks.statusOwnActive = null;
    mocks.tenantTopicsLoading = false;
    mocks.tenantTopicsError = false;
    mocks.statusHttp
        .mockReset()
        .mockImplementation(async ({ url, method, bodyData }: { url: string; method: string; bodyData?: string }) => {
            const id = /agencies\/([^/]+)\/status/.exec(url)?.[1];
            if (!id) throw new Error('Unexpected status authority route');
            if (method === 'PUT') {
                const command = JSON.parse(bodyData ?? '{}');
                if (Object.keys(command).join(',') !== 'active') throw new Error('Status command must stay narrow');
                if (command.active && mocks.hasConsultants === false)
                    return Promise.reject(
                        new Response(null, {
                            status: 400,
                            headers: { 'X-Reason': 'AGENCY_CONTAINS_NO_CONSULTANTS' },
                        }),
                    );
                if (command.active && mocks.hasConsultants === undefined)
                    return Promise.reject(new Response(null, { status: 502 }));
                mocks.statusOwnActive = command.active;
            }
            const active = mocks.statusOwnActive ?? !mocks.agencyData?.offline;
            return { agencyId: id, active, ownActive: active, restrictions: [] };
        });
});
const statusWrites = () => mocks.statusHttp.mock.calls.filter(([request]) => request.method === 'PUT');
const startStatusActivation = async (user: ReturnType<typeof userEvent.setup>) => {
    await waitFor(() => expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false'));
    await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
    await user.click(screen.getByRole('switch', { name: 'Aktiv (eigener Status)' }));
    await user.click(within(screen.getByTestId('entity-status-save')).getByRole('button'));
};

vi.mock('react-i18next', () => ({
    useTranslation: () => Object.assign([t], { t, i18n: { language: 'de' } }),
}));

vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
    return {
        ...actual,
        useNavigate: () => mocks.navigate,
        useParams: () => ({ id: mocks.routeId }),
    };
});

vi.mock('../../../components/Page', () => {
    const Page = ({ children, isLoading }: { children: React.ReactNode; isLoading?: boolean }) => (
        <div data-testid="page">{isLoading ? 'loading' : children}</div>
    );
    Page.BackWithActions = function PageBackWithActions({
        children,
        title,
        tabs,
    }: {
        children: React.ReactNode;
        title?: React.ReactNode;
        tabs?: typeof mocks.agencyTabs;
    }) {
        mocks.agencyTabs = tabs;
        return (
            <div>
                <h1>{title}</h1>
                {children}
            </div>
        );
    };
    return { Page };
});

vi.mock('../../../components/Card', () => ({
    Card: function Card({
        children,
        titleKey,
        cardTitleChildren,
        footer,
    }: {
        children: React.ReactNode;
        titleKey: string;
        cardTitleChildren?: React.ReactNode;
        footer?: React.ReactNode;
    }) {
        return (
            <section>
                <h2>{t(titleKey)}</h2>
                {cardTitleChildren}
                {children}
                {footer}
            </section>
        );
    },
}));

vi.mock('../../../components/CardEditable', () => ({
    CardEditable: function CardEditable({
        children,
        initialValues,
        onSave,
        titleKey,
    }: {
        children: any;
        initialValues?: object;
        onSave?: (data: unknown, options: { onError: () => void; form: unknown }) => void;
        titleKey?: string;
    }) {
        // The real card hands its own form instance to onSave, so service field errors can
        // land on it. Mirror that, or a field missing from the card is not observable.
        const [form] = Form.useForm();
        return (
            <Form
                form={form}
                initialValues={initialValues}
                onFinish={(values) => onSave?.(values, { onError: mocks.cardSaveOnError, form })}
            >
                {typeof children === 'function'
                    ? children({ editing: true, form: undefined, startEditing: vi.fn() })
                    : children}
                {onSave && <button type="submit">{`${t(titleKey)} save`}</button>}
            </Form>
        );
    },
}));

vi.mock('../../../components/Tenants/AppSettings/PermissionsSettings', () => ({
    PermissionsSettings: () => <div />,
}));

vi.mock('../../../components/Tenants/LegalSettings/components/DataProcessingAgreementContainer', () => ({
    DataProcessingAgreementContainer: () => <div />,
}));
vi.mock('../../../components/Tenants/LegalSettings/components/AgencyLegalTextContainer', () => ({
    AgencyLegalTextContainer: (props: unknown) => {
        mocks.agencyLegalProps = props;
        return <div data-testid="agency-legal-text" />;
    },
}));

vi.mock('../../../context/FeatureContext', () => ({
    useFeatureContext: () => ({ isEnabled: () => false }),
}));

vi.mock('../../../hooks/useReleasesToggle.hook', () => ({
    useReleasesToggle: () => ({ isEnabled: () => false }),
}));

vi.mock('../../../hooks/useAgencyData', () => ({
    useAgencyData: () => ({ data: mocks.agencyData, isLoading: false }),
}));

vi.mock('./components/ResponsibleSettings', () => ({
    ResponsibleSettings: ({
        onSave,
    }: {
        onSave: (data: unknown, options: { onError: () => void; form: typeof mocks.legalForm }) => void;
    }) => (
        <button
            type="button"
            onClick={() =>
                onSave(
                    {
                        dataProtection: {
                            agencyDataProtectionResponsibleContact: {
                                nameAndLegalForm: 'E2E Responsible Operator gGmbH',
                            },
                        },
                    },
                    {
                        onError: mocks.cardRecovery,
                        form: mocks.legalForm,
                    },
                )
            }
        >
            Save responsible card
        </button>
    ),
}));

vi.mock('../../../hooks/useAgencyPostCodesData', () => ({
    useAgencyPostCodesData: () => ({ data: [], isLoading: false }),
}));

vi.mock('../../../hooks/useAgencyUpdate', () => ({
    useAgencyUpdate: () => ({ mutate: mocks.mutate, mutateAsync: mocks.mutateAsync, isPending: mocks.isAgencySaving }),
}));

vi.mock('../../../hooks/useAgencyLegalDataMissing', () => ({
    useAgencyLegalDataMissing: () => false,
}));

vi.mock('../../../hooks/useAgencyConsultants', () => ({
    AGENCY_CONSULTANTS_KEY: 'AGENCY_CONSULTANTS',
    useAgencyConsultants: () => ({ data: [], isLoading: false, isError: false }),
}));

vi.mock('../../../hooks/useAgencyHasConsultants', () => ({
    useAgencyHasConsultants: () => ({ data: mocks.hasConsultants, isLoading: false }),
}));

vi.mock('../../../hooks/useTenantTopics', () => ({
    // Like react-query: a disabled query has no data and is not a success.
    useTenantTopics: (_onlyActive?: boolean, enabled = true) =>
        enabled
            ? {
                  data: mocks.tenantTopicsLoading ? undefined : mocks.tenantTopics,
                  isLoading: mocks.tenantTopicsLoading,
                  isError: mocks.tenantTopicsError,
                  isSuccess: !mocks.tenantTopicsLoading && !mocks.tenantTopicsError,
              }
            : { data: undefined, isLoading: false, isError: false, isSuccess: false },
}));

vi.mock('../../../hooks/useConsultantsOrAdminsData', () => ({
    useConsultantsOrAdminsData: (props: { filters?: unknown; enabled?: boolean; rethrowOnFailure?: boolean }) => {
        const [, rerender] = React.useReducer((count: number) => count + 1, 0);
        React.useEffect(() => {
            mocks.consultantSearchListeners.add(rerender);
            return () => {
                mocks.consultantSearchListeners.delete(rerender);
            };
        }, []);
        mocks.consultantSearchFilters.push(props.filters);
        mocks.consultantSearchCalls.push(props);
        const tenantKey = String((props.filters as { tenantId?: string } | undefined)?.tenantId);
        const byTenant = props.enabled !== false ? mocks.consultantSearchByTenant[tenantKey] : undefined;
        if (byTenant === 'pending') {
            return { data: undefined, isLoading: true, isError: false, refetch: mocks.consultantSearchRefetch };
        }
        // A disabled query has no data; a failed one (rethrowOnFailure) has none either.
        const failed = byTenant === 'failed' || (mocks.consultantSearchFailed && props.rethrowOnFailure);
        const hasData = props.enabled !== false && !failed;
        return {
            data: hasData ? { data: mocks.consultants } : undefined,
            isLoading: false,
            isError: props.enabled !== false && (byTenant === 'failed' || mocks.consultantSearchFailed),
            refetch: mocks.consultantSearchRefetch,
        };
    },
}));

vi.mock('../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => mocks.userRoles,
}));

vi.mock('../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({
        can: (action: PermissionAction, resource: Resource) =>
            // The status block checks Update on the centre; creating one stays gated by `canCreateAgency`.
            resource === Resource.Agency &&
            (action === PermissionAction.Update || (action === PermissionAction.Create && mocks.canCreateAgency)),
    }),
}));

vi.mock('../../../hooks/useDpaGate.hook', () => ({
    useDpaGate: () => ({ data: mocks.dpaGate, isLoading: false, isError: false }),
}));

vi.mock('../../../api/tenant/searchTenantData', () => ({
    searchTenantData: mocks.searchTenantData,
}));

vi.mock('../../../components/CreateConsultantModal', () => ({
    CreateConsultantModal: (props: unknown) => {
        mocks.createConsultantProps = props;
        return <div data-testid="create-consultant-modal" />;
    },
}));

vi.mock('../../../utils/parseUserAuthInfo', () => ({
    parseUserAuthInfo: () => ({ tenantId: mocks.authTenantId }),
}));

// `reportSaveFailure` translates outside React; without this `i18next.t` returns nothing.
beforeAll(async () => {
    if (!i18next.isInitialized) await i18next.init({ lng: 'de', resources: {} });
});

describe('AgencyPageEdit create flow', () => {
    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.mutateAsync.mockReset().mockResolvedValue(undefined);
        mocks.navigate.mockReset();
        mocks.searchTenantData.mockReset();
        mocks.searchTenantData.mockResolvedValue({
            data: [{ id: 7, name: 'Caritas Augsburg' }],
        });
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: true,
            isTechnicalAccount: false,
            isTenantScopedAdmin: false,
            roles: [],
            tenantId: 0,
        };
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.routeId = 'add';
        mocks.agencyData = undefined;
        mocks.createConsultantProps = undefined;
        mocks.tenantTopics = [];
        mocks.consultants = [];
        mocks.hasConsultants = false;
        mocks.cardSaveOnError.mockReset();
        mocks.legalForm.setFields.mockReset();
        mocks.legalForm.scrollToField.mockReset();
        mocks.agencyLegalProps = undefined;
        mocks.isAgencySaving = false;
    });

    it('renders the tenant assignment field for super-admin agency creation', async () => {
        const { container } = renderWithClient(<AgencyPageEdit />);

        // Required field: MuiSelectField mirrors MuiFormField's M3 label
        // convention (a visible " *" appended to the text) instead of antd's
        // CSS-only pseudo-asterisk. Assert the *accessible* label — MUI paints
        // the text twice (the <label>, plus the aria-hidden notched-outline
        // <legend>), so a plain text query matches both.
        expect(await screen.findByLabelText('Trägerzuordnung *')).toBeInTheDocument();
        // #620: create flow lays its three cards out in the responsive CardGrid —
        // cards share the row width and wrap/stack below the floor.
        expect(container.querySelector('[data-admin-card-grid]')).toBeInTheDocument();
        expect(mocks.searchTenantData).toHaveBeenCalledWith({ perPage: 1000 });
    });

    it('denies the direct add route without the agency creation permission', () => {
        mocks.canCreateAgency = false;
        mocks.userRoles = {
            ...mocks.userRoles,
            isSuperAdmin: false,
            roles: [UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin],
            tenantId: 2,
        };

        renderWithClient(<AgencyPageEdit />);

        expect(screen.getByRole('heading', { name: 'Schade!' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
    });

    it('keeps an existing agency readable without the agency creation permission', async () => {
        mocks.canCreateAgency = false;
        mocks.routeId = '2';
        mocks.agencyData = { id: 2, name: 'Springfield QA Dev Beratungsstelle', tenantId: 2 };

        await act(async () => renderWithClient(<AgencyPageEdit />));

        expect(screen.getByRole('heading', { name: 'Springfield QA Dev Beratungsstelle' })).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Schade!' })).not.toBeInTheDocument();
    });

    // T-W7 (Dev flow test, 30 Nov): "Cancel / Save" were two small text links in the header.
    // Save is the page's main action and takes the filled primary button, as in the other edit shells.
    it('shows Save as the filled primary action and Cancel as a secondary text action', () => {
        renderWithClient(<AgencyPageEdit />);

        expect(screen.getByRole('button', { name: 'Speichern' })).toHaveClass('ant-btn-primary');
        expect(screen.getByRole('button', { name: 'Abbrechen' })).not.toHaveClass('ant-btn-primary');
    });

    it('does not submit a new agency without a selected tenant', async () => {
        renderWithClient(<AgencyPageEdit />);

        fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Neue Beratungsstelle' } });
        fireEvent.change(screen.getByLabelText('PLZ *'), { target: { value: '86161' } });
        fireEvent.change(screen.getByLabelText('Stadt *'), { target: { value: 'Augsburg' } });
        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        // Generous timeout: the error surfaces via antd async validation plus a
        // notification render; the 1s findBy default is too tight on loaded CI
        // runners (observed flake in run 29576826138).
        expect(
            await screen.findByText('Bitte füllen Sie das markierte Feld aus.', undefined, { timeout: 5000 }),
        ).toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
    });

    it('names the missing required field in a notification when the save is blocked', async () => {
        const notificationSpy = vi.spyOn(notification, 'error').mockImplementation(() => undefined as never);
        renderWithClient(<AgencyPageEdit />);

        fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Neue Beratungsstelle' } });
        fireEvent.change(screen.getByLabelText('PLZ *'), { target: { value: '86161' } });
        fireEvent.change(screen.getByLabelText('Stadt *'), { target: { value: 'Augsburg' } });
        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        // Without this the only feedback is the inline marker on a field that sits
        // below the fold — from the top of the form, Save looked like a no-op.
        await waitFor(
            () =>
                expect(notificationSpy).toHaveBeenCalledWith({
                    message:
                        'Die Beratungsstelle wurde nicht gespeichert. Bitte füllen Sie die markierten Pflichtfelder aus:',
                    description: 'Trägerzuordnung',
                }),
            { timeout: 5000 },
        );
        expect(mocks.mutate).not.toHaveBeenCalled();
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
        notificationSpy.mockRestore();
    });

    it('blocks the direct add route for a tenant admin whose DPA is unsigned', () => {
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: false,
            isTechnicalAccount: false,
            isTenantScopedAdmin: true,
            roles: [],
            tenantId: 84,
        };
        mocks.dpaGate = { dpaPublished: true, dpaSigned: false };

        renderWithClient(<AgencyPageEdit />);

        expect(screen.getByText('AVV-Unterschrift erforderlich')).toBeInTheDocument();
        expect(screen.queryByLabelText('Name *')).not.toBeInTheDocument();
    });

    it('requires saving a new agency before quick-creating its consultant', async () => {
        renderWithClient(<AgencyPageEdit />);

        await waitFor(() => expect(mocks.createConsultantProps).toBeDefined());
        expect(mocks.createConsultantProps).toMatchObject({
            disabled: true,
            disabledReasonKey: 'agency.form.registrationSettings.createConsultant.saveAgencyFirst',
        });
    });

    it('passes the persisted agency and its topic into consultant quick-create', async () => {
        mocks.routeId = '282';
        mocks.agencyData = {
            id: 282,
            name: 'E2E Agency',
            tenantId: 84,
            topics: [{ id: 7, name: 'Debt counselling' }],
        };

        renderWithClient(<AgencyPageEdit />);

        await waitFor(() =>
            expect(mocks.createConsultantProps).toMatchObject({
                agencyId: '282',
                topicIds: ['7'],
                disabled: false,
            }),
        );
    });

    it('submits a legal card as a narrow patch so later saves cannot wipe sibling legal data', () => {
        mocks.routeId = '282';
        mocks.agencyData = {
            id: 282,
            name: 'E2E Agency',
            tenantId: 84,
            topics: [],
            dataProtection: {
                agencyDataProtectionResponsibleContact: null,
                dataProtectionOfficerContact: null,
            },
            content: { impressum: { en: '<p>existing</p>' } },
        };

        renderWithClient(<AgencyPageEdit section="legal" />);
        fireEvent.click(screen.getByRole('button', { name: 'Save responsible card' }));

        expect(mocks.mutate).toHaveBeenCalledWith(
            {
                dataProtection: {
                    agencyDataProtectionResponsibleContact: {
                        nameAndLegalForm: 'E2E Responsible Operator gGmbH',
                    },
                },
            },
            expect.any(Object),
        );
    });

    it('hands the pending agency update to the legal editor as saving', async () => {
        mocks.routeId = '282';
        mocks.agencyData = { id: 282, name: 'E2E Agency', tenantId: 84, topics: [], content: {} };
        mocks.isAgencySaving = true;
        renderWithClient(<AgencyPageEdit section="legal" />);
        await waitFor(() => expect(mocks.agencyLegalProps?.saving).toBe(true));
    });

    it('renders a structured service validation error on the responsible field and focuses it', async () => {
        mocks.routeId = '282';
        mocks.agencyData = {
            id: 282,
            name: 'E2E Agency',
            tenantId: 84,
            topics: [],
            dataProtection: {
                agencyDataProtectionResponsibleContact: {
                    nameAndLegalForm: 'E2E Responsible Operator gGmbH',
                },
            },
        };

        renderWithClient(<AgencyPageEdit section="legal" />);
        fireEvent.click(screen.getByRole('button', { name: 'Save responsible card' }));

        const mutationOptions = mocks.mutate.mock.calls[0][1];
        await mutationOptions.onError(
            new Response(
                JSON.stringify({
                    field: 'dataProtection',
                    reason: 'DATA_PROTECTION_RESPONSIBLE_IS_EMPTY',
                    message: 'A responsible contact is required.',
                }),
                { status: 400, headers: { 'Content-Type': 'application/json' } },
            ),
        );

        const fieldName = ['dataProtection', 'agencyDataProtectionResponsibleContact', 'nameAndLegalForm'];
        expect(mocks.legalForm.setFields).toHaveBeenCalledWith([
            { name: fieldName, errors: ['agency.edit.settings.legal.validation.responsible_required'] },
        ]);
        expect(mocks.legalForm.scrollToField).toHaveBeenCalledWith(fieldName, { focus: true });
    });

    it('shows the generic error notification for an unsupported service validation reason', async () => {
        const notificationSpy = vi.spyOn(notification, 'error').mockImplementation(() => undefined as never);
        mocks.routeId = '282';
        mocks.agencyData = { id: 282, name: 'E2E Agency', tenantId: 84, topics: [] };

        renderWithClient(<AgencyPageEdit section="legal" />);
        fireEvent.click(screen.getByRole('button', { name: 'Save responsible card' }));
        await mocks.mutate.mock.calls[0][1].onError(
            new Response(JSON.stringify({ field: 'dataProtection', reason: 'A_NEW_REASON' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            }),
        );

        await waitFor(() =>
            expect(notificationSpy).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'message.error.save.title' }),
            ),
        );
        notificationSpy.mockRestore();
    });

    // #1476: no failed save ends in silence, whatever the cause.
    it.each([
        ['400', new Response(null, { status: 400 })],
        ['500', new Error('API call error: 500 ')],
        ['network', new TypeError('Failed to fetch')],
    ])('reopens a card and says the save failed on %s', async (_name, rejection) => {
        const notificationSpy = vi.spyOn(notification, 'error').mockImplementation(() => undefined as never);
        mocks.routeId = '282';
        mocks.agencyData = { id: 282, name: 'E2E Agency', tenantId: 84, topics: [] };
        mocks.cardRecovery.mockClear();

        renderWithClient(<AgencyPageEdit section="legal" />);
        fireEvent.click(screen.getByRole('button', { name: 'Save responsible card' }));
        await mocks.mutate.mock.calls[0][1].onError(rejection);

        expect(mocks.cardRecovery).toHaveBeenCalledTimes(1);
        expect(notificationSpy).toHaveBeenCalledWith(expect.objectContaining({ message: 'message.error.save.title' }));
        notificationSpy.mockRestore();
    });
});

const TOPIC = { id: 7, name: 'Debt counselling', status: 'ACTIVE' };
const NO_TOPIC =
    'Ordnen Sie zuerst mindestens ein Thema zu. Ohne Thema lässt sich die Beratungsstelle nicht aktiv schalten.';
const CONSULTANT = { id: 1, firstname: 'Erika', lastname: 'Beispiel', email: 'erika@example.org', tenantId: '7' };
const FOREIGN_CONSULTANT = {
    id: 2,
    firstname: 'Fremd',
    lastname: 'Mandant',
    email: 'fremd@example.org',
    tenantId: '99',
};
const CONSULTANT_LABEL = 'Erika Beispiel erika@example.org';

// user-event's pointer-events check walks every ancestor's computed style on
// each pointer action; nothing here relies on pointer-events: none, so skip it.
const setupUser = () => userEvent.setup({ delay: null, pointerEventsCheck: PointerEventsCheckLevel.Never });

const fillRequiredCreateFields = async (user: ReturnType<typeof userEvent.setup>) => {
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Neue Beratungsstelle' } });
    fireEvent.change(screen.getByLabelText('PLZ *'), { target: { value: '86161' } });
    fireEvent.change(screen.getByLabelText('Stadt *'), { target: { value: 'Augsburg' } });

    await user.click(screen.getByRole('combobox', { name: /Trägerzuordnung/ }));
    await user.click(await screen.findByRole('option', { name: 'Caritas Augsburg' }));
};

const assignConsultant = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('combobox', { name: 'Berater:innen hinzufügen' }));
    await user.click(await screen.findByRole('option', { name: CONSULTANT_LABEL }));
};

const goLiveWithTopicsAvailable = async (user: ReturnType<typeof userEvent.setup>) => {
    mocks.tenantTopics = [TOPIC];
    mocks.consultants = [CONSULTANT];
    renderWithClient(<AgencyPageEdit />);
    await fillRequiredCreateFields(user);
    await assignConsultant(user);
    await user.click(screen.getByRole('switch', { name: 'Sichtbar stellen' }));
};

// The full page with AntD selects takes 20-30 s on the parallel CI runner.
// ORISO-Frontend#2926 (Frank, 2026-12-11): topics are always on, and a Beratungsstelle cannot be active
// without a topic. There is no "activate anyway" any more; the page says what is missing instead.
describe('AgencyPageEdit activation needs a topic', { timeout: 60_000 }, () => {
    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.mutateAsync.mockReset().mockResolvedValue(undefined);
        mocks.navigate.mockReset();
        mocks.searchTenantData.mockReset();
        mocks.searchTenantData.mockResolvedValue({
            data: [{ id: 7, name: 'Caritas Augsburg' }],
        });
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: true,
            isTechnicalAccount: false,
            isTenantScopedAdmin: false,
            roles: [],
            tenantId: 0,
        };
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.routeId = 'add';
        mocks.agencyData = undefined;
        mocks.createConsultantProps = undefined;
        mocks.tenantTopics = [];
        mocks.consultants = [];
        mocks.hasConsultants = false;
        mocks.consultantSearchFilters = [];
        mocks.consultantSearchCalls = [];
        mocks.consultantSearchFailed = false;
        mocks.consultantSearchRefetch.mockReset();
        mocks.authTenantId = 0;
        mocks.cardSaveOnError.mockReset();
    });

    it('does not save a new centre that goes live without a topic and says what is missing', async () => {
        const user = setupUser();
        await goLiveWithTopicsAvailable(user);

        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        expect(await screen.findByText(NO_TOPIC)).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
        expect(screen.getByLabelText('Name *')).toHaveValue('Neue Beratungsstelle');
        expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled();
    });

    it('does not block a new centre when the Träger offers no topic, so no topic field is shown', async () => {
        // AgencyService creates new centres offline anyway; without a topic field there is nothing to fix here.
        const user = setupUser();
        mocks.tenantTopics = [];
        mocks.consultants = [CONSULTANT];
        renderWithClient(<AgencyPageEdit />);
        await fillRequiredCreateFields(user);
        await assignConsultant(user);
        await user.click(screen.getByRole('switch', { name: 'Sichtbar stellen' }));
        expect(screen.queryByRole('combobox', { name: /^Themen$/ })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledTimes(1));
        expect(screen.queryByText(NO_TOPIC)).not.toBeInTheDocument();
    });

    it('says a topic is missing when the service refuses the full-form save for that reason', async () => {
        const user = setupUser();
        mocks.tenantTopics = [];
        mocks.consultants = [CONSULTANT];
        mocks.mutateAsync.mockRejectedValue(
            new Response(JSON.stringify({ field: 'offline', reason: 'AGENCY_CONTAINS_NO_TOPICS' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json', 'X-Reason': 'AGENCY_CONTAINS_NO_TOPICS' },
            }),
        );
        renderWithClient(<AgencyPageEdit />);
        await fillRequiredCreateFields(user);
        await assignConsultant(user);
        await user.click(screen.getByRole('switch', { name: 'Sichtbar stellen' }));

        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledTimes(1));
        expect(await screen.findByText(NO_TOPIC)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled();
    });

    it.each([
        ['400', new Response(null, { status: 400 })],
        ['500', new Error('API call error: 500 ')],
        ['network', new TypeError('Failed to fetch')],
    ])('keeps the entries and says the new centre was not saved on %s (#1476)', async (_name, rejection) => {
        const notificationSpy = vi.spyOn(notification, 'error').mockImplementation(() => undefined as never);
        const user = setupUser();
        mocks.consultants = [CONSULTANT];
        mocks.mutateAsync.mockRejectedValue(rejection);
        renderWithClient(<AgencyPageEdit />);
        await fillRequiredCreateFields(user);

        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() =>
            expect(notificationSpy).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'message.error.save.title' }),
            ),
        );
        expect(screen.getByLabelText('Name *')).toHaveValue('Neue Beratungsstelle');
        expect(mocks.navigate).not.toHaveBeenCalled();
        notificationSpy.mockRestore();
    });

    it('saves a new centre that goes live with a topic selected', async () => {
        const user = setupUser();
        await goLiveWithTopicsAvailable(user);

        await user.click(screen.getByRole('combobox', { name: /^Themen$/ }));
        await user.click(await screen.findByRole('option', { name: 'Debt counselling' }));
        fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(mocks.mutateAsync.mock.calls[0][0]).toEqual(
            expect.objectContaining({ offline: false, topicIds: ['7'] }),
        );
    });

    const renderOfflineAgencyEdit = (topics: Array<{ id: number; name: string }> = []) => {
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.hasConsultants = true;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            // The tile saves all three topics together, so its required address fields must be filled.
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics,
            tenantId: 7,
        };
        return renderWithClient(<AgencyPageEdit />);
    };

    it('blocks activating a centre without a topic in the status block and sends no status command', async () => {
        const user = setupUser();
        renderOfflineAgencyEdit();
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false'),
        );
        await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
        await user.click(screen.getByRole('switch', { name: 'Aktiv (eigener Status)' }));

        const save = within(screen.getByTestId('entity-status-save')).getByRole('button');
        expect(save).toBeDisabled();
        expect(screen.getByTestId('entity-status-activation-blocked')).toHaveTextContent(NO_TOPIC);
        await user.click(save);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(statusWrites()).toHaveLength(0);
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('blocks the same way while the offered topics are still loading', async () => {
        const user = setupUser();
        mocks.tenantTopicsLoading = true;
        renderOfflineAgencyEdit();
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false'),
        );
        await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
        await user.click(screen.getByRole('switch', { name: 'Aktiv (eigener Status)' }));

        expect(within(screen.getByTestId('entity-status-save')).getByRole('button')).toBeDisabled();
        expect(screen.getByTestId('entity-status-activation-blocked')).toHaveTextContent(NO_TOPIC);
        expect(statusWrites()).toHaveLength(0);
    });

    it('activates a centre with a persisted topic, even while the offered topics are still loading', async () => {
        const user = setupUser();
        mocks.tenantTopicsLoading = true;
        renderOfflineAgencyEdit([{ id: 7, name: 'Debt counselling' }]);
        await startStatusActivation(user);
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'true'),
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(statusWrites()).toHaveLength(1);
        expect(JSON.parse(statusWrites()[0][0].bodyData)).toEqual({ active: true });
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('allows pausing an active centre without a topic', async () => {
        const user = setupUser();
        mocks.statusOwnActive = true;
        renderOfflineAgencyEdit();
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'true'),
        );
        await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
        await user.click(screen.getByRole('switch', { name: 'Aktiv (eigener Status)' }));
        await user.click(within(screen.getByTestId('entity-status-save')).getByRole('button'));
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false'),
        );
        expect(JSON.parse(statusWrites()[0][0].bodyData)).toEqual({ active: false });
    });

    it('does not block an unchanged active own status even when ordinary metadata is stale', async () => {
        const user = setupUser();
        mocks.statusOwnActive = true;
        renderOfflineAgencyEdit();
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'true'),
        );
        expect(mocks.agencyData.offline).toBe(true);
        await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
        await user.click(within(screen.getByTestId('entity-status-save')).getByRole('button'));
        await waitFor(() => expect(screen.getByTestId('entity-status-edit')).toBeInTheDocument());
        expect(statusWrites()).toHaveLength(1);
        expect(JSON.parse(statusWrites()[0][0].bodyData)).toEqual({ active: true });
    });

    it('offers no clear button on the topic, so a save cannot delete the department and its legal texts', async () => {
        // ORISO-Admin#1769: a cleared topic was sent as topicIds=[]. AgencyService then deleted the
        // agency_topic row, and with it the department's Impressum and Datenschutzerklärung.
        const user = setupUser();
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.hasConsultants = true;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics: [TOPIC],
            tenantId: 7,
        };
        const sentBodies: Record<string, unknown>[] = [];
        mocks.mutate.mockImplementation((data) => {
            sentBodies.push(data);
        });
        renderWithClient(<AgencyPageEdit />);

        const topicField = await screen.findByRole('combobox', { name: /^Themen$/ });
        const topicSelect = topicField.closest('.MuiAutocomplete-root') as HTMLElement;
        await waitFor(() => expect(within(topicSelect).getByText('Debt counselling')).toBeInTheDocument());
        expect(within(topicSelect).queryByTitle('Clear')).not.toBeInTheDocument();

        // Emptying the text box does not remove the stored topic either.
        await user.clear(topicField);
        fireEvent.click(screen.getByRole('button', { name: 'Allgemeine Informationen save' }));
        await waitFor(() => expect(sentBodies).toHaveLength(1));
        expect(normalizeTopicIds(sentBodies[0].topicIds)).not.toEqual([]);
    });
});

describe('AgencyPageEdit registration visibility needs a counsellor', () => {
    const NEEDS_CONSULTANT =
        'Wählen Sie mindestens eine:n Berater:in aus, bevor Sie die Beratungsstelle in der Registrierung sichtbar machen.';

    const saveRegistrationCard = () => {
        fireEvent.click(screen.getByRole('button', { name: 'Allgemeine Informationen save' }));
    };

    const renderAgencyWithoutAssignedConsultants = () => {
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT];
        mocks.hasConsultants = false;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            // The tile saves all three topics together, so its required address fields must be filled.
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics: [TOPIC],
            tenantId: 7,
        };
        renderWithClient(<AgencyPageEdit />);
    };

    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.mutateAsync.mockReset().mockResolvedValue(undefined);
        mocks.navigate.mockReset();
        mocks.searchTenantData.mockReset();
        mocks.searchTenantData.mockResolvedValue({ data: [{ id: 7, name: 'Caritas Augsburg' }] });
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: true,
            isTechnicalAccount: false,
            isTenantScopedAdmin: false,
            roles: [],
            tenantId: 0,
        };
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.agencyData = undefined;
        mocks.createConsultantProps = undefined;
        mocks.tenantTopics = [];
        mocks.consultants = [];
        mocks.hasConsultants = false;
        mocks.cardSaveOnError.mockReset();
    });

    it('lets status be requested and explains the authoritative missing-counsellor refusal', async () => {
        const user = setupUser();
        renderAgencyWithoutAssignedConsultants();
        await startStatusActivation(user);
        expect(await screen.findByTestId('entity-status-error')).toHaveTextContent(
            'Ordnen Sie der Beratungsstelle zuerst mindestens eine beratende Person zu.',
        );
        expect(statusWrites()).toHaveLength(1);
        expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false');
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('does not claim activation when the owning prerequisite authority has not answered', async () => {
        const user = setupUser();
        renderAgencyWithoutAssignedConsultants();
        mocks.hasConsultants = undefined;
        await startStatusActivation(user);
        expect(await screen.findByTestId('entity-status-error')).toHaveTextContent(
            translations['entityStatus.error.save'],
        );
        expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false');
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('still saves registration metadata when lookup is unknown without issuing a status command', async () => {
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT];
        mocks.hasConsultants = undefined;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            postcode: '10115',
            city: 'Berlin',
            offline: false,
            topics: [TOPIC],
            tenantId: 7,
        };
        renderWithClient(<AgencyPageEdit />);
        fireEvent.click(screen.getByRole('button', { name: 'Allgemeine Informationen save' }));
        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(statusWrites()).toHaveLength(0);
        expect(screen.queryByText(NEEDS_CONSULTANT)).not.toBeInTheDocument();
    });

    it('offers no counsellor to a platform admin until the Träger is chosen', async () => {
        mocks.routeId = 'add';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
        mocks.hasConsultants = false;
        renderWithClient(<AgencyPageEdit />);

        // Every Träger's counsellors came back here before; nobody may be picked blind.
        expect(await screen.findByRole('combobox', { name: 'Berater:innen hinzufügen' })).toBeDisabled();
        expect(screen.getByText(/Wählen Sie zuerst die Trägerzuordnung/)).toBeInTheDocument();
    });

    it('asks the backend for the chosen Träger only and offers just its counsellors', async () => {
        const user = setupUser();
        mocks.routeId = 'add';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
        mocks.hasConsultants = false;
        renderWithClient(<AgencyPageEdit />);

        await fillRequiredCreateFields(user);
        await user.click(screen.getByRole('combobox', { name: 'Berater:innen hinzufügen' }));

        expect(await screen.findByRole('option', { name: CONSULTANT_LABEL })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Fremd Mandant/ })).not.toBeInTheDocument();
        expect(mocks.consultantSearchFilters.at(-1)).toEqual({ tenantId: '7' });
    });

    it('does not ask the server for counsellors until the Träger is chosen', async () => {
        mocks.routeId = 'add';
        mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
        renderWithClient(<AgencyPageEdit />);

        await screen.findByRole('combobox', { name: 'Berater:innen hinzufügen' });
        expect(mocks.consultantSearchCalls.length).toBeGreaterThan(0);
        expect(mocks.consultantSearchCalls.every(({ enabled }) => enabled === false)).toBe(true);
    });

    it('offers a Träger admin only their own counsellors from the start on a new centre', async () => {
        const user = setupUser();
        mocks.routeId = 'add';
        mocks.tenantTopics = [TOPIC];
        mocks.authTenantId = 7;
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: false,
            isTechnicalAccount: false,
            isTenantScopedAdmin: true,
            roles: [],
            tenantId: 7,
        };
        mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
        renderWithClient(<AgencyPageEdit />);

        const picker = await screen.findByRole('combobox', { name: 'Berater:innen hinzufügen' });
        expect(picker).toBeEnabled();
        await user.click(picker);

        expect(await screen.findByRole('option', { name: CONSULTANT_LABEL })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Fremd Mandant/ })).not.toBeInTheDocument();
        expect(mocks.consultantSearchFilters.at(-1)).toEqual({ tenantId: '7' });
    });

    it('shows an error with a retry, not the empty hint, when the counsellor search fails', async () => {
        const user = setupUser();
        mocks.routeId = 'add';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT];
        mocks.consultantSearchFailed = true;
        // The retry succeeds: the hook stops failing and answers with the Träger's counsellors.
        mocks.consultantSearchRefetch.mockImplementation(() => {
            mocks.consultantSearchFailed = false;
            mocks.consultantSearchListeners.forEach((rerender) => rerender());
        });
        renderWithClient(<AgencyPageEdit />);

        await fillRequiredCreateFields(user);

        expect(await screen.findByText('Die Berater:innen konnten nicht geladen werden.')).toBeInTheDocument();
        expect(screen.queryByText(/keine weiteren Berater:innen/)).not.toBeInTheDocument();
        expect(mocks.consultantSearchCalls.at(-1)?.rethrowOnFailure).toBe(true);

        await user.click(screen.getByRole('button', { name: 'Erneut laden' }));
        expect(mocks.consultantSearchRefetch).toHaveBeenCalledTimes(1);
        await waitFor(() =>
            expect(screen.queryByText('Die Berater:innen konnten nicht geladen werden.')).not.toBeInTheDocument(),
        );
        await user.click(screen.getByRole('combobox', { name: 'Berater:innen hinzufügen' }));
        expect(await screen.findByRole('option', { name: CONSULTANT_LABEL })).toBeInTheDocument();
    });

    it.each(['pending', 'failed'] as const)(
        'drops the counsellor of the old Träger as soon as the Träger changes, while the new search is %s',
        async (newTenantSearch) => {
            const user = setupUser();
            mocks.routeId = 'add';
            mocks.tenantTopics = [TOPIC];
            mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
            mocks.hasConsultants = false;
            mocks.searchTenantData.mockResolvedValue({
                data: [
                    { id: 7, name: 'Caritas Augsburg' },
                    { id: 8, name: 'Caritas Berlin' },
                ],
            });
            // Träger 8 has not answered (or cannot): the old pick must not wait for that answer to go.
            mocks.consultantSearchByTenant = { '8': newTenantSearch };
            renderWithClient(<AgencyPageEdit />);

            await fillRequiredCreateFields(user);
            await assignConsultant(user);
            await user.keyboard('{Escape}');
            await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
            expect(screen.getByText(CONSULTANT_LABEL)).toBeInTheDocument();

            await user.click(screen.getByRole('combobox', { name: /Trägerzuordnung/ }));
            await user.click(await screen.findByRole('option', { name: 'Caritas Berlin' }));

            await waitFor(() => expect(screen.queryByText(CONSULTANT_LABEL)).not.toBeInTheDocument());
            expect(mocks.consultantSearchFilters.at(-1)).toEqual({ tenantId: '8' });

            fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
            await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledTimes(1));
            const saved = mocks.mutateAsync.mock.calls[0][0] as { tenantId?: unknown; consultantIds?: unknown[] };
            expect(JSON.stringify(saved.tenantId)).toContain('8');
            // Nothing of Träger 7 may reach addAgencyData -> assignAgencyToConsultants for Träger 8.
            expect(saved.consultantIds ?? []).toEqual([]);
        },
    );

    it('keeps a stored counsellor when the search fails', async () => {
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [];
        mocks.consultantSearchFailed = true;
        mocks.hasConsultants = true;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            // The tile saves all three topics together, so its required address fields must be filled.
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics: [TOPIC],
            tenantId: 7,
            consultantIds: [{ value: '1', label: CONSULTANT_LABEL }],
        };
        renderWithClient(<AgencyPageEdit />);

        expect(await screen.findByText('Die Berater:innen konnten nicht geladen werden.')).toBeInTheDocument();
        expect(screen.getByText(CONSULTANT_LABEL)).toBeInTheDocument();
    });

    it('says so when the chosen Träger has no counsellor left to offer', async () => {
        const user = setupUser();
        mocks.routeId = 'add';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [FOREIGN_CONSULTANT];
        mocks.hasConsultants = false;
        renderWithClient(<AgencyPageEdit />);

        await fillRequiredCreateFields(user);

        expect(
            await screen.findByText('In diesem Träger gibt es keine weiteren Berater:innen zur Auswahl.'),
        ).toBeInTheDocument();
    });

    it('does not offer a counsellor from another tenant', async () => {
        const user = setupUser();
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        // The platform admin's consultant search spans tenants; the agency belongs to tenant 7.
        mocks.consultants = [CONSULTANT, FOREIGN_CONSULTANT];
        mocks.hasConsultants = false;
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics: [TOPIC],
            tenantId: 7,
        };
        renderWithClient(<AgencyPageEdit />);

        await user.click(await screen.findByRole('combobox', { name: 'Berater:innen hinzufügen' }));

        expect(await screen.findByRole('option', { name: CONSULTANT_LABEL })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Fremd Mandant/ })).not.toBeInTheDocument();
    });

    it('warns on failed assignment and still refuses a separate status activation', async () => {
        const user = setupUser();
        const warn = vi.spyOn(notification, 'warning').mockImplementation(() => undefined as never);
        const success = vi.spyOn(notification, 'success').mockImplementation(() => undefined as never);
        mocks.mutate.mockImplementation((_data, options) =>
            options?.onSuccess?.({ id: 282, consultantAssignmentFailed: true }),
        );
        renderAgencyWithoutAssignedConsultants();
        await assignConsultant(user);
        saveRegistrationCard();
        await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
        expect(warn.mock.calls[0][0]).toEqual(
            expect.objectContaining({ message: 'message.agency.consultantAssignmentFailed' }),
        );
        expect(success).toHaveBeenCalledTimes(1);
        await startStatusActivation(user);
        expect(await screen.findByTestId('entity-status-error')).toHaveTextContent(
            'Ordnen Sie der Beratungsstelle zuerst mindestens eine beratende Person zu.',
        );
        expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false');
        warn.mockRestore();
        success.mockRestore();
    });

    it('saves the assignment first and activates only after the owning backend confirms staffing', async () => {
        const user = setupUser();
        renderAgencyWithoutAssignedConsultants();
        await assignConsultant(user);
        saveRegistrationCard();
        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(mocks.mutate.mock.calls[0][0].consultantIds).toHaveLength(1);
        await startStatusActivation(user);
        expect(await screen.findByTestId('entity-status-error')).toHaveTextContent(
            'Ordnen Sie der Beratungsstelle zuerst mindestens eine beratende Person zu.',
        );
        expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false');
        mocks.hasConsultants = true;
        await user.click(within(screen.getByTestId('entity-status-save')).getByRole('button'));
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'true'),
        );
        expect(JSON.parse(statusWrites()[1][0].bodyData)).toEqual({ active: true });
    });
});

// ORISO-Admin#1243: a platform admin switched a centre offline, AgencyService answered 400 because
// the stored data protection contact was incomplete, and the registration card swallowed it — the
// switch jumped back to online without a word.
describe('AgencyPageEdit registration card service validation errors', () => {
    const OFFICER_REQUIRED = 'agency.edit.settings.legal.validation.officer_required';

    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.navigate.mockReset();
        mocks.searchTenantData.mockReset();
        mocks.searchTenantData.mockResolvedValue({ data: [{ id: 7, name: 'Caritas Augsburg' }] });
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.routeId = '282';
        mocks.tenantTopics = [TOPIC];
        mocks.consultants = [CONSULTANT];
        mocks.hasConsultants = true;
        mocks.cardSaveOnError.mockReset();
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            // The tile saves all three topics together, so its required address fields must be filled.
            postcode: '10115',
            city: 'Berlin',
            offline: false,
            topics: [TOPIC],
            tenantId: 7,
            dataProtection: { dataProtectionResponsibleEntity: 'DATA_PROTECTION_OFFICER' },
        };
    });

    it('names a data protection error that has no field on the registration card', async () => {
        const notificationSpy = vi.spyOn(notification, 'error').mockImplementation(() => undefined as never);
        mocks.mutate.mockImplementation((_data, options) =>
            options?.onError?.(
                new Response(JSON.stringify({ field: 'dataProtection', reason: 'DATA_PROTECTION_OFFICER_IS_EMPTY' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' },
                }),
            ),
        );
        renderWithClient(<AgencyPageEdit />);

        // A persisted centre's visibility is switched in the status block, not on this card any more; the
        // card's own save still has to name a service error that belongs to no field on it.
        expect(screen.queryByRole('switch', { name: 'Sichtbar stellen' })).not.toBeInTheDocument();
        fireEvent.click(await screen.findByRole('button', { name: 'Allgemeine Informationen save' }));

        await waitFor(() => expect(notificationSpy).toHaveBeenCalledWith({ message: OFFICER_REQUIRED }));
        expect(mocks.cardSaveOnError).toHaveBeenCalledTimes(1);
        notificationSpy.mockRestore();
    });
});

// ORISO-Admin#1312: every Beratungsstelle view carries the section menu, whoever opens it. The tab
// list has no role condition, so the roles that reach this page must all see the same sections.
describe('AgencyPageEdit section menu', () => {
    const roles = {
        'platform admin': { isSuperAdmin: true, isTenantScopedAdmin: false },
        'Träger admin': { isSuperAdmin: false, isTenantScopedAdmin: true },
        'Beratungsstelle admin': { isSuperAdmin: false, isTenantScopedAdmin: false },
    };
    const tabTargets = () => (mocks.agencyTabs || []).filter(Boolean).map((tab) => (tab as { to: string }).to);

    beforeEach(() => {
        mocks.agencyTabs = undefined;
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.agencyData = { id: 282, name: 'E2E Agency', tenantId: 84, topics: [] };
    });

    it.each(Object.entries(roles))(
        'offers Stammdaten, Rechtliches, Einführung Ratsuchende and Funktionszugang to the %s',
        (_name, flags) => {
            mocks.userRoles = { ...mocks.userRoles, ...flags, tenantId: flags.isTenantScopedAdmin ? 84 : 0 };
            mocks.routeId = '282';

            renderWithClient(<AgencyPageEdit />);

            expect(tabTargets()).toEqual([
                '/admin/agency/282/general',
                '/admin/agency/282/legal-settings',
                '/admin/agency/282/erstantwort',
                '/admin/agency/282/functionalities',
            ]);
        },
    );

    it('offers only Stammdaten while the Beratungsstelle is being created (the other sections need a saved one)', () => {
        mocks.userRoles = { ...mocks.userRoles, ...roles['platform admin'], tenantId: 0 };
        mocks.routeId = 'add';

        renderWithClient(<AgencyPageEdit />);

        expect(tabTargets()).toEqual(['/admin/agency/add/general']);
    });
});

// ORISO-Frontend#2251: the switch must survive the real Edit save and reload path, not only a local form.
describe('AgencyPageEdit live-chat further counselling', () => {
    const SWITCH_NAME = 'agency.form.settings.liveChatFurtherCounselling.title';
    const FIELD = 'featureLiveChatFurtherCounsellingEnabled';
    const roles = {
        trägerAdmin: { isSuperAdmin: false, isTenantScopedAdmin: true, tenantId: 7 },
        restrictedAdmin: { isSuperAdmin: false, isTenantScopedAdmin: false, tenantId: 7 },
    };

    const renderEdit = (settings: Record<string, unknown>, flags = roles.trägerAdmin) => {
        mocks.userRoles = { ...mocks.userRoles, ...flags };
        mocks.routeId = '282';
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            postcode: '10115',
            city: 'Berlin',
            offline: false,
            topics: [TOPIC],
            tenantId: 7,
            settings,
        };
        return renderWithClient(<AgencyPageEdit />);
    };
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Allgemeine Informationen save' }));
    const savedSettings = () => mocks.mutate.mock.calls[0][0].settings;

    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.searchTenantData.mockReset();
        mocks.searchTenantData.mockResolvedValue({ data: [{ id: 7, name: 'Caritas Augsburg' }] });
        mocks.dpaGate = { dpaPublished: true, dpaSigned: true };
        mocks.tenantTopics = [TOPIC];
        mocks.hasConsultants = true;
    });

    it.each([
        ['enables', false, true],
        ['disables', true, false],
    ])('%s it through the update payload and shows the saved value after a reload', async (_label, stored, next) => {
        const user = setupUser();
        const view = renderEdit({ [FIELD]: stored });

        await user.click(screen.getByRole('switch', { name: SWITCH_NAME }));
        save();
        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(savedSettings()).toMatchObject({ [FIELD]: next });

        // Reload with what the server now holds.
        view.unmount();
        renderEdit(savedSettings());
        const reloaded = screen.getByRole('switch', { name: SWITCH_NAME });
        if (next) expect(reloaded).toBeChecked();
        else expect(reloaded).not.toBeChecked();
    });

    it('shows a stored null as off', () => {
        renderEdit({ [FIELD]: null });

        expect(screen.getByRole('switch', { name: SWITCH_NAME })).not.toBeChecked();
    });

    it("leaves a stored true out of a restricted admin's unrelated save", async () => {
        renderEdit({ [FIELD]: true }, roles.restrictedAdmin);

        expect(screen.queryByRole('switch', { name: SWITCH_NAME })).not.toBeInTheDocument();
        save();
        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        // Not sent, so useAgencyUpdate keeps the stored value (see its test) instead of overwriting it.
        expect(savedSettings()?.[FIELD]).toBeUndefined();
    });
});

describe('AgencyPageEdit activation without any active topic', { timeout: 60_000 }, () => {
    const NO_ACTIVE_TOPIC =
        'Es gibt noch kein aktives Thema. Bitten Sie Ihre Plattform-Administration, ein Thema anzulegen oder zu aktivieren. Danach ordnen Sie es der Beratungsstelle zu und schalten sie aktiv.';

    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.routeId = '282';
        mocks.hasConsultants = true;
        mocks.userRoles = {
            hasRole: () => true,
            isSuperAdmin: false,
            isTechnicalAccount: false,
            isTenantScopedAdmin: true,
            roles: [],
            tenantId: 7,
        };
        mocks.agencyData = {
            id: 282,
            name: 'Bestehende Stelle',
            postcode: '10115',
            city: 'Berlin',
            offline: true,
            topics: [],
            tenantId: 7,
        };
    });

    const blockedActivationText = async () => {
        const user = setupUser();
        renderWithClient(<AgencyPageEdit />);
        await waitFor(() =>
            expect(screen.getByTestId('entity-status-confirmed')).toHaveAttribute('data-active', 'false'),
        );
        await user.click(within(screen.getByTestId('entity-status-edit')).getByRole('button'));
        await user.click(screen.getByRole('switch', { name: 'Aktiv (eigener Status)' }));
        expect(within(screen.getByTestId('entity-status-save')).getByRole('button')).toBeDisabled();
        return screen.getByTestId('entity-status-activation-blocked').textContent;
    };

    it('says to ask the platform administration when no active topic exists', async () => {
        mocks.tenantTopics = [];
        expect(await blockedActivationText()).toBe(NO_ACTIVE_TOPIC);
        expect(statusWrites()).toHaveLength(0);
    });

    it('keeps asking to assign a topic when the Träger offers one but the centre has none selected', async () => {
        mocks.tenantTopics = [TOPIC];
        expect(await blockedActivationText()).toBe(NO_TOPIC);
    });

    // Review (high): the shared topic query turns a failing topic service into [], which must not read as
    // "this Träger has no topic".
    it('keeps the general message when the topic service failed', async () => {
        mocks.tenantTopics = [];
        mocks.tenantTopicsError = true;
        expect(await blockedActivationText()).toBe(NO_TOPIC);
    });

    // Review (high): the topic endpoint answers for the signed-in tenant, not for the centre's Träger.
    it('keeps the general message for an admin signed in to another Träger', async () => {
        mocks.tenantTopics = [];
        mocks.userRoles = { ...mocks.userRoles, isSuperAdmin: true, isTenantScopedAdmin: false, tenantId: 0 };
        mocks.searchTenantData.mockResolvedValue({ data: [{ id: 7, name: 'Caritas Augsburg' }] });
        expect(await blockedActivationText()).toBe(NO_TOPIC);
    });
});
