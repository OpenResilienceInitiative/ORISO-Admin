import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vite-plus/test';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { snackbar as message } from '../../../components/Snackbar';
import { UserEditOrAdd } from './index';
import { UserRole } from '../../../enums/UserRole';
import { PermissionAction } from '../../../enums/PermissionAction';
import { Resource } from '../../../enums/Resource';
import { ChangeConsultantTenantError } from '../../../api/counselor/changeConsultantTenant';
import { appURL } from '../../../appConfig';
import { useConsultantsOrAdminsData } from '../../../hooks/useConsultantsOrAdminsData';

/**
 * Behavioural tests for the consultant create/edit form.
 *
 * They render `UserEditOrAdd` and drive it through the DOM instead of reading
 * `index.tsx` as text: a source-text assertion cannot tell whether a field is
 * rendered for the *right* role, nor what the form actually submits. The two
 * things worth protecting here are exactly those — the admin-remarks role gate
 * (#994) and the stable salutation keys (#994) — plus the dual display names
 * (#996), so every assertion below goes through the rendered control and the
 * payload handed to the mutation.
 */

const mocks = vi.hoisted(() => ({
    mutate: vi.fn(),
    // The options the form handed to the save mutation, so a test can play the server's answer.
    mutationOptions: undefined as undefined | { onSuccess?: (response: unknown) => Promise<void> | void },
    uploadConsultantPicture: vi.fn(),
    navigate: vi.fn(),
    getSingleTenantData: vi.fn(),
    searchTenantData: vi.fn(),
    /** Drives the real `hasRole` logic below, so the role gate is genuinely exercised. */
    roles: [] as string[],
    isSuperAdmin: false,
    changeTenant: vi.fn(),
    /**
     * Query results are held as whole objects and swapped per test rather than
     * rebuilt on every hook call. `agenciesData` is an effect dependency in the
     * page, so handing out a fresh object each render would re-run the effect,
     * set fresh state, and spin the component forever — react-query itself
     * returns a stable reference between renders.
     */
    agenciesResult: { data: { data: [] as any[] }, isLoading: false },
    topicsResult: { data: [] as any[], isLoading: false },
    consultantsResult: { data: { data: [] as any[] }, isLoading: false },
    supervisorCandidatesResult: { data: { data: [] as any[] }, isLoading: false, isError: false },
    counselorResult: { data: undefined as any, isLoading: false },
    /** Swapped per test so the same harness can drive the create AND the edit form. */
    params: { id: 'add', typeOfUsers: 'consultants' } as { id: string; typeOfUsers: string },
    canUpdateAgency: true,
    agencyAdminActions: [] as PermissionAction[],
    useMountedRoute: false,
    addTopicsToAgency: vi.fn(),
    appSettings: {} as Record<string, unknown>,
}));

const TENANT = { id: 7, name: 'Caritas Augsburg' };

const translations: Record<string, string> = {
    firstname: 'Vorname',
    lastname: 'Nachname',
    email: 'E-Mail',
    'counselor.username': 'Benutzername',
    'counselor.password': 'Passwort',
    'counselor.displayName': 'Öffentlicher Anzeigename',
    'counselor.internalDisplayName': 'Interner Anzeigename',
    'counselor.salutation': 'Anrede',
    'counselor.salutation.option.counsellor_female': 'Beraterin',
    'counselor.salutation.option.counsellor_male': 'Berater',
    'counselor.salutation.option.counselling_person': 'Beratende Person',
    'counselor.salutation.option.counsellor_gender_neutral': 'Berater*in',
    'counselor.salutation.option.not_specified': 'Keine Angabe',
    'counselor.position': 'Funktion',
    'counselor.avatar': 'Avatar',
    'counselor.avatar.hint': 'Initialen oder Symbol.',
    'counselor.avatar.initials': 'Initialen',
    'counselor.avatar.initials.empty': 'Initialen',
    'counselor.avatar.motif': 'Symbol',
    'counselor.personalTitle': 'Titel',
    'counselor.adminRemarks': 'Interne Anmerkungen',
    'counselor.absent': 'Abwesend',
    'counselor.absenceMessage': 'Abwesenheitsnotiz',
    'counselor.assignedSupervisor': 'Fester Supervisor',
    'counselor.assignedSupervisor.loadFailed': 'Liste konnte nicht geladen werden.',
    'counselor.assignedSupervisor.detailsUnavailable': 'Gespeicherte Zuweisung nicht ladbar.',
    'counselor.assignedSupervisor.noCandidates': 'Noch niemand freigegeben.',
    'counselor.assignedSupervisor.onlySelf': 'Nur diese Person ist freigegeben.',
    'counselor.assignedSupervisor.truncated': 'Nur die ersten 1000 werden durchsucht.',
    'tenantAdmins.form.tenantAssignment': 'Trägerzuordnung',
    agency: 'Beratungsstelle',
    'topics.title': 'Themen',
    'counselor.topicsAtAgency': 'Themen bei {{agency}}',
    'counselor.topicsAtAgency.notOfferedChip': '{{topic}} – wird hier nicht mehr angeboten',
    'counselor.topicsAtAgency.notOfferedNotice': 'Markierte Themen bietet diese Stelle nicht mehr an.',
    'counselor.topicsAtAgency.notOfferedBlocksChange': 'Erst markierte Themen entfernen.',
    'counselor.topicsAtAgency.flatListOnly':
        'Gilt für alle Stellen gemeinsam, hier auch wählen oder überall entfernen: {{topics}}.',
    'counselor.topicsLostByMove.title': 'Themen passen nicht zur neuen Beratungsstelle',
    'counselor.topicsLostByMove.text': '{{agency}} bietet nicht an: {{topics}}.',
    'counselor.topicsLostByMove.addToTarget': 'Thema bei {{agency}} ergänzen',
    'counselor.topicsLostByMove.drop': 'Thema weglassen',
    'counselor.topicsLostByMove.createCentre': 'Neue Beratungsstelle anlegen',
    'counselor.topicsLostByMove.noAgencyRight': 'Keine Berechtigung für {{agency}}.',
    'counselor.topicsLostByMove.publicAtTarget': 'Wird danach bei {{agency}} öffentlich angeboten.',
    'counselor.topicsLostByMove.oneTopicPerAgency':
        'Nur ein Thema (Fachbereich) pro Stelle: {{agency}} hat schon eins.',
    'counselor.topicsLostByMove.addForbidden': 'Keine Berechtigung, {{agency}} zu ändern.',
    'counselor.topicsLostByMove.addFailed': 'Hinzufügen fehlgeschlagen.',
    'counselor.topicsLostByMove.settingsUnavailable': 'Gerade nicht prüfbar, bitte erneut versuchen.',
    'counselor.topicsLostByMove.addedButNotSaved':
        'Thema bei {{agency}} ergänzt, Person nicht gespeichert. Es bleibt bei {{agency}}.',
    'counselor.changeTenant.title': 'Träger von {{name}} wechseln?',
    'counselor.changeTenant.description':
        '{{name}} wechselt von „{{from}}“ zu „{{to}}“ und arbeitet danach in: {{centres}}.',
    'counselor.changeTenant.cases.unknown': 'Offene Fälle bleiben beim bisherigen Träger „{{from}}“.',
    'counselor.changeTenant.cases.none': 'Es bleiben keine offenen Fälle zurück.',
    'counselor.changeTenant.cases.noneDone': 'Es blieben keine offenen Fälle zurück.',
    'counselor.changeTenant.cases.count': '{{count}} offene Fälle bleiben beim bisherigen Träger „{{from}}“.',
    'counselor.changeTenant.takeover': 'Kolleg:innen können mit „Zuordnung beendet“ übernehmen.',
    'counselor.changeTenant.confirm': 'Träger wechseln',
    'counselor.changeTenant.retry': 'Erneut versuchen',
    'counselor.changeTenant.back': 'Zurück zum Bearbeiten',
    'counselor.changeTenant.done.title': 'Träger gewechselt',
    'counselor.changeTenant.done.close': 'Fertig',
    'counselor.changeTenant.error.LAST_COUNSELLOR_OF_CENTRE': 'Letzte Beratungsperson einer aktiven Stelle.',
    'counselor.changeTenant.error.IDENTITY_PROVIDER_UNAVAILABLE': 'Anmeldedienst lehnt ab, nichts geändert.',
    'counselor.changeTenant.centreRequired': 'Bitte mindestens eine Beratungsstelle des neuen Trägers wählen.',
    'counselor.changeTenant.saveHint': 'Der Wechsel wird für sich gespeichert. Andere Änderungen separat speichern.',
    'counselor.publicSlug': 'Name des öffentlichen Kontakt-Links',
    'counselor.publicSlug.url': 'Öffentlicher Kontakt-Link',
    'counselor.publicSlug.copy': 'Kontakt-Link kopieren',
    'counselor.publicSlug.copied': 'Kontakt-Link kopiert',
    'message.error.publicSlug.format': 'Ungültiger Link-Name',
    'message.error.publicSlug.maxLength': 'Höchstens {{max}} Zeichen',
    'counselor.publicSlug.hint': 'Kleinbuchstaben und Ziffern, bis {{max}} Zeichen',
    save: 'Speichern',
    edit: 'Bearbeiten',
    'btn.cancel': 'Abbrechen',
    'errorPages.accessDenied.title': 'Schade!',
};

const t = (key: string, values?: Record<string, unknown>) =>
    (translations[key] ?? key).replace(/{{(\w+)}}/g, (_match, name) => String(values?.[name] ?? ''));

vi.mock('react-i18next', () => ({
    useTranslation: () => Object.assign([t, {}, true], { t, i18n: { language: 'de' } }),
}));

vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
    return {
        ...actual,
        useNavigate: () => mocks.navigate,
        // Defaults to the consultant *create* form (`id: 'add'`): nothing is read-only and the
        // save button is available without first unlocking the form. Tests that need the edit
        // form set `mocks.params.id` to a consultant id.
        useParams: function useEditorParams() {
            const routeParams = actual.useParams();
            return mocks.useMountedRoute ? routeParams : mocks.params;
        },
    };
});

vi.mock('../../../components/Page', () => {
    const Page = ({ children, isLoading }: { children: React.ReactNode; isLoading?: boolean }) => (
        <div>{isLoading ? 'loading' : children}</div>
    );
    Page.BackWithActions = function PageBackWithActions({ children }: { children: React.ReactNode }) {
        return <div data-testid="page-actions">{children}</div>;
    };
    return { Page };
});

vi.mock('../../../components/Card', () => ({
    Card: function Card({ children, titleKey }: { children: React.ReactNode; titleKey: string }) {
        return (
            <section>
                <h2>{t(titleKey)}</h2>
                {children}
            </section>
        );
    },
}));

vi.mock('../../../components/CreateAgencyModal', () => ({
    CreateAgencyModal: () => <div />,
}));

vi.mock('../../../components/GrantConsultantIdentityModal', () => ({
    GrantConsultantIdentityModal: () => <div />,
}));

vi.mock('../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({
        roles: mocks.roles,
        hasRole: (role: string | string[]) =>
            (Array.isArray(role) ? role : [role]).some((candidate) => mocks.roles.includes(candidate)),
        // Not a super admin unless a test says so, so the tenant is taken from the token instead
        // of being picked in the form — see `parseUserAuthInfo` below.
        isSuperAdmin: mocks.isSuperAdmin,
        isTechnicalAccount: false,
        isTenantScopedAdmin: mocks.roles.includes(UserRole.TenantAdmin),
        tenantId: TENANT.id,
        tokenUnreadable: false,
    }),
}));

vi.mock('../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({
        permissions: {},
        can: (action: PermissionAction, resource: Resource) => {
            if (resource === Resource.AgencyAdminUser) return mocks.agencyAdminActions.includes(action);
            // Grants only "update" on agencies, so another agency action cannot pass by accident.
            return resource !== Resource.Agency || (action === PermissionAction.Update && mocks.canUpdateAgency);
        },
    }),
}));

vi.mock('../../../hooks/useAddOrUpdateConsultantOrAgencyAdmin', () => ({
    useAddOrUpdateConsultantOrAdmin: (options: typeof mocks.mutationOptions) => {
        mocks.mutationOptions = options;
        return { mutate: mocks.mutate };
    },
}));

vi.mock('../../../api/counselor/consultantPicture', async () => {
    const actual = await vi.importActual<typeof import('../../../api/counselor/consultantPicture')>(
        '../../../api/counselor/consultantPicture',
    );
    return { ...actual, uploadConsultantPicture: mocks.uploadConsultantPicture };
});

vi.mock('../../../hooks/useConsultantsOrAdminsData', () => ({
    // The page runs this hook twice: once searching for the edited consultant (`search: id`) and
    // once, unsearched, for the supervisor candidates. They have to be distinguishable, otherwise
    // a candidate-query failure cannot be simulated at all.
    useConsultantsOrAdminsData: vi.fn((args: { search?: string }) =>
        args?.search ? mocks.consultantsResult : mocks.supervisorCandidatesResult,
    ),
}));

vi.mock('../../../hooks/useAgencysData', () => ({
    useAgenciesData: () => mocks.agenciesResult,
}));

vi.mock('../../../hooks/useTenantTopics', () => ({
    useTenantTopics: () => mocks.topicsResult,
}));

vi.mock('../../../hooks/useCounselorById', () => ({
    useCounselorById: () => mocks.counselorResult,
}));

vi.mock('../../../api/agency/addTopicsToAgency', async () => {
    const actual = await vi.importActual<typeof import('../../../api/agency/addTopicsToAgency')>(
        '../../../api/agency/addTopicsToAgency',
    );
    return { ...actual, addTopicsToAgency: mocks.addTopicsToAgency };
});

vi.mock('../../../api/counselor/changeConsultantTenant', async () => {
    const actual = await vi.importActual<typeof import('../../../api/counselor/changeConsultantTenant')>(
        '../../../api/counselor/changeConsultantTenant',
    );
    return { ...actual, changeConsultantTenant: mocks.changeTenant };
});

vi.mock('../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: mocks.appSettings }),
}));

vi.mock('../../../api/tenant/searchTenantData', () => ({
    searchTenantData: mocks.searchTenantData,
}));

vi.mock('../../../api/tenant/getSingleTenantData', () => ({
    getSingleTenantData: mocks.getSingleTenantData,
}));

vi.mock('../../../utils/parseUserAuthInfo', () => ({
    parseUserAuthInfo: () => ({ tenantId: TENANT.id }),
}));

beforeAll(() => {
    // MUI's Autocomplete popper measures and scrolls its list; neither is
    // implemented in jsdom.
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            addEventListener: vi.fn(),
            addListener: vi.fn(),
            dispatchEvent: vi.fn(),
            matches: false,
            media: query,
            onchange: null,
            removeEventListener: vi.fn(),
            removeListener: vi.fn(),
        })),
    });
});

const renderForm = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={queryClient}>
            <UserEditOrAdd />
        </QueryClientProvider>,
    );
};

/**
 * Sets a text field in one change event. `user.type` would re-render this
 * (large) form once per keystroke, which makes the suite minutes-slow for no
 * extra coverage — the controls under test are driven with real clicks below.
 */
const setField = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** Everything the create form insists on before it will submit. */
const fillMandatoryFields = async () => {
    setField('Vorname *', 'Ada');
    setField('Nachname *', 'Lovelace');
    setField('E-Mail *', 'ada.lovelace@example.org');
    setField('Benutzername *', 'ada-lovelace');
    // The tenant is not picked in the form for a non-super-admin; it arrives
    // from the token via getSingleTenantData. Wait for that before submitting,
    // otherwise the required `tenantId` rule rejects the submission.
    await waitFor(() => expect(mocks.getSingleTenantData).toHaveBeenCalledWith(TENANT.id));
};

// Scoped to the header: a page-wide role query recomputes jsdom styles for every button on this
// form, about a second after each render.
const pageButton = (name: string) => within(screen.getByTestId('page-actions')).getByRole('button', { name });

const submit = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(pageButton('Speichern'));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    return mocks.mutate.mock.calls[0][0];
};

/** Picks `optionLabel` in the MUI Autocomplete labelled `fieldLabel`. */
const chooseOption = async (
    user: ReturnType<typeof userEvent.setup>,
    fieldLabel: string,
    optionLabel: string,
): Promise<void> => {
    await user.click(screen.getByLabelText(fieldLabel));
    await user.click(await screen.findByRole('option', { name: optionLabel }));
};

// The tests spy on the module-level snackbar channel (and on QueryClient): put the originals back so
// a pass-through spy never leaks into the next test.
afterEach(() => {
    vi.restoreAllMocks();
});

beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.navigate.mockReset();
    mocks.searchTenantData.mockReset();
    mocks.searchTenantData.mockResolvedValue({ data: [TENANT] });
    mocks.getSingleTenantData.mockReset();
    mocks.getSingleTenantData.mockResolvedValue(TENANT);
    mocks.roles = [UserRole.TenantAdmin];
    mocks.isSuperAdmin = false;
    mocks.changeTenant.mockReset();
    mocks.agenciesResult = { data: { data: [] }, isLoading: false };
    mocks.topicsResult = { data: [], isLoading: false };
    mocks.consultantsResult = { data: { data: [] }, isLoading: false };
    mocks.supervisorCandidatesResult = { data: { data: [] }, isLoading: false, isError: false };
    mocks.counselorResult = { data: undefined, isLoading: false };
    mocks.params = { id: 'add', typeOfUsers: 'consultants' };
    mocks.canUpdateAgency = true;
    mocks.agencyAdminActions = [PermissionAction.Read, PermissionAction.Create, PermissionAction.Update];
    mocks.useMountedRoute = false;
    vi.mocked(useConsultantsOrAdminsData).mockClear();
    mocks.addTopicsToAgency.mockReset();
    mocks.addTopicsToAgency.mockResolvedValue(undefined);
    mocks.appSettings = {};
});

describe('user editor route access', () => {
    const renderEditorRoute = (path: string) => {
        mocks.useMountedRoute = true;
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        return render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <Routes>
                        <Route path="/admin/users/:typeOfUsers/:id" element={<UserEditOrAdd />} />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>,
        );
    };

    it.each(['agency-admins/admin-42', 'agency-admins/add', 'unrecognized/admin-42'])(
        'denies the restricted agency admin at %s before loading any record',
        (path) => {
            mocks.roles = [UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin];
            mocks.agencyAdminActions = [];

            renderEditorRoute(`/admin/users/${path}`);

            expect(screen.getByRole('heading', { name: 'Schade!' })).toBeVisible();
            expect(screen.queryByLabelText(/^Vorname( \*)?$/)).not.toBeInTheDocument();
            expect(useConsultantsOrAdminsData).not.toHaveBeenCalled();
        },
    );

    it('requires update as well as read for an existing agency-admin editor', () => {
        mocks.agencyAdminActions = [PermissionAction.Read];

        renderEditorRoute('/admin/users/agency-admins/admin-42');

        expect(screen.getByRole('heading', { name: 'Schade!' })).toBeVisible();
        expect(useConsultantsOrAdminsData).not.toHaveBeenCalled();
    });

    it('allows agency-admin creation with Create alone and keeps the one-time password', () => {
        mocks.agencyAdminActions = [PermissionAction.Create];

        renderEditorRoute('/admin/users/agency-admins/add');

        expect(screen.getByLabelText('Passwort *')).toBeInTheDocument();
        expect(screen.queryByText('counselor.password.setupEmailHint')).not.toBeInTheDocument();
        expect(pageButton('Speichern')).toBeEnabled();
    });

    it('denies agency-admin creation with only Read and Update', () => {
        mocks.agencyAdminActions = [PermissionAction.Read, PermissionAction.Update];

        renderEditorRoute('/admin/users/agency-admins/add');

        expect(screen.getByRole('heading', { name: 'Schade!' })).toBeVisible();
        expect(screen.queryByLabelText(/^Vorname( \*)?$/)).not.toBeInTheDocument();
        expect(useConsultantsOrAdminsData).not.toHaveBeenCalled();
    });

    it.each([
        ['agency-admins', [PermissionAction.Read, PermissionAction.Update], UserRole.TenantAdmin],
        ['consultants', [], UserRole.RestrictedAgencyAdmin],
    ])('preserves the authorized %s editor', async (section, actions, role) => {
        mocks.roles = [role, UserRole.UserAdmin];
        mocks.agencyAdminActions = actions;
        mocks.consultantsResult = {
            data: { data: [{ id: 'account-42', firstname: 'Ada', lastname: 'Lovelace' }] },
            isLoading: false,
        };

        renderEditorRoute(`/admin/users/${section}/account-42`);

        const name = await screen.findByDisplayValue('Ada');
        expect(name).toBeVisible();
        const accountAccess = screen.getByTestId('entity-status-card');
        expect(name.closest('form')?.nextElementSibling).toBe(accountAccess);
        expect(useConsultantsOrAdminsData).toHaveBeenCalledWith(
            expect.objectContaining({ typeOfUser: section, search: 'account-42', enabled: true }),
        );
        await userEvent.click(pageButton('Bearbeiten'));
        expect(pageButton('Speichern')).toBeEnabled();
        expect(mocks.mutate).not.toHaveBeenCalled();
    });
});

describe('admin remarks are gated on the tenant-level admin role (#994)', () => {
    it.each([
        ['a tenant admin', UserRole.TenantAdmin],
        ['a single-tenant admin', UserRole.SingleTenantAdmin],
    ])('renders the remarks field for %s and submits what was typed into it', async (_label, role) => {
        mocks.roles = [role];
        const user = userEvent.setup();
        renderForm();

        const remarks = screen.getByLabelText('Interne Anmerkungen');
        fireEvent.change(remarks, { target: { value: 'Springt fuer die Kollegin ein.' } });
        await fillMandatoryFields();

        expect(await submit(user)).toMatchObject({ adminRemarks: 'Springt fuer die Kollegin ein.' });
    });

    it.each([
        ['a restricted agency admin', UserRole.RestrictedAgencyAdmin],
        ['a plain agency admin', UserRole.AgencyAdmin],
    ])('omits the remarks field for %s, whose submission carries no remarks', async (_label, role) => {
        // The backend refuses to read or write remarks for these roles, so the
        // field must be absent — not merely disabled. Visibility alone would
        // not prove it: a regression can hide the control and still serialize
        // `adminRemarks`, so the payload is asserted as well.
        mocks.roles = [role];
        const user = userEvent.setup();
        renderForm();

        expect(screen.queryByLabelText('Interne Anmerkungen')).not.toBeInTheDocument();

        await fillMandatoryFields();

        expect(await submit(user)).not.toHaveProperty('adminRemarks');
    });
});

describe('a new counsellor chooses their own password (#1144)', () => {
    it('asks the admin for no password and submits none', async () => {
        // The setup e-mail is the way in; a password the admin typed would be one somebody else knows.
        const user = userEvent.setup();
        renderForm();

        expect(screen.queryByLabelText(/^Passwort( \*)?$/)).not.toBeInTheDocument();
        expect(screen.getByText('counselor.password.setupEmailHint')).toBeInTheDocument();
        await fillMandatoryFields();

        expect(await submit(user)).not.toHaveProperty('password');
    });
});

describe('salutation control (#994)', () => {
    it('submits the stable key behind the chosen label, not the label itself', async () => {
        const user = userEvent.setup();
        renderForm();

        await chooseOption(user, 'Anrede', 'Beratende Person');
        await fillMandatoryFields();

        expect(await submit(user)).toMatchObject({ salutation: 'counselling_person' });
    });

    it('offers "no salutation" as a selectable key rather than a clear affordance', async () => {
        // Clearing the control yields `undefined`, which the API layer omits and
        // the backend reads as "leave unchanged" — the clear button would
        // silently fail to persist. `not_specified` is the explicit way to say it.
        const user = userEvent.setup();
        renderForm();

        await chooseOption(user, 'Anrede', 'Keine Angabe');

        const salutation = screen.getByLabelText('Anrede');
        expect(salutation).toHaveValue('Keine Angabe');
        // MUI only renders the clear button once a value is set, so this is
        // checked with the control populated. Asked for by accessible name
        // (MUI's `clearText`, "Clear") instead of the implementation class the
        // indicator happens to carry today. The sibling popup toggle is
        // asserted first so the absence below cannot pass vacuously: it proves
        // MUI's indicator buttons ARE reachable by role and name here.
        expect(screen.getAllByRole('button', { name: 'Open' }).length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();

        await fillMandatoryFields();

        expect(await submit(user)).toMatchObject({ salutation: 'not_specified' });
    });
});

describe('counsellor avatar (#1046)', () => {
    it('submits the chosen motif as the ICON kind plus its id', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();

        // t is mocked to a single label per key, so every motif tile shares one
        // accessible name here — the first is a real, arbitrary motif.
        await user.click(screen.getAllByRole('radio', { name: 'Symbol' })[0]);

        const submitted = await submit(user);
        expect(submitted.avatarKind).toBe('ICON');
        expect(submitted.avatarId).toEqual(expect.any(String));
        expect(submitted.avatarId).not.toBe('');
    });

    it('submits INITIALS without a motif id', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();

        await user.click(screen.getByRole('radio', { name: 'Initialen' }));

        expect(await submit(user)).toMatchObject({ avatarKind: 'INITIALS', avatarId: '' });
    });

    it('shows the stored choice again when the consultant is reopened', async () => {
        mocks.params = { id: 'consultant-1', typeOfUsers: 'consultants' };
        mocks.counselorResult = {
            data: { id: 'consultant-1', avatarKind: 'ICON', avatarId: 'fox' },
            isLoading: false,
        };
        renderForm();

        const selected = await screen.findByRole('radio', { name: 'Symbol', checked: true });
        expect(selected).toBeInTheDocument();
    });

    it('leaves a consultant who never chose without a selection, and writes nothing', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();

        expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();

        // The field is registered, so the key exists — it must carry no choice.
        const submitted = await submit(user);
        expect(submitted.avatarKind).toBeUndefined();
    });
});

describe('public contact link (ORISO-UserService#1534)', () => {
    it('accepts digits in the link name', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();

        setField('Name des öffentlichen Kontakt-Links', 'qa-shazia-2810');

        expect(await submit(user)).toMatchObject({ publicSlug: 'qa-shazia-2810' });
    });

    it.each(['-qa', 'qa-', 'qa--2810', 'QA-2810', 'qa shazia'])(
        'rejects "%s" with the format message',
        async (slug) => {
            const user = userEvent.setup();
            renderForm();
            await fillMandatoryFields();

            setField('Name des öffentlichen Kontakt-Links', slug);
            await user.click(pageButton('Speichern'));

            expect(await screen.findByText('Ungültiger Link-Name')).toBeInTheDocument();
            expect(mocks.mutate).not.toHaveBeenCalled();
        },
    );

    // ORISO-UserService#1543
    it('limits typing to 50 characters', () => {
        renderForm();

        expect(screen.getByLabelText('Name des öffentlichen Kontakt-Links')).toHaveAttribute('maxLength', '50');
    });

    it('rejects a pasted name longer than 50 characters with the length message', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();

        setField('Name des öffentlichen Kontakt-Links', 'a'.repeat(51));
        await user.click(pageButton('Speichern'));

        expect(await screen.findByText('Höchstens 50 Zeichen')).toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('shows the full public link of the active link name with a copy button', async () => {
        const user = userEvent.setup();
        mocks.params = { id: 'consultant-1', typeOfUsers: 'consultants' };
        mocks.counselorResult = {
            data: { id: 'consultant-1', publicSlug: 'qa-shazia-2810', publicSlugStatus: 'APPROVED' },
            isLoading: false,
        };
        renderForm();

        const expected = `${appURL.replace(/\/$/, '')}/registration?cid=qa-shazia-2810`;
        expect(await screen.findByLabelText('Öffentlicher Kontakt-Link')).toHaveValue(expected);

        await user.click(screen.getByRole('button', { name: 'Kontakt-Link kopieren' }));

        await screen.findByRole('button', { name: 'Kontakt-Link kopiert' });
        await expect(navigator.clipboard.readText()).resolves.toBe(expected);
    });

    it('names the 50-character limit next to the field', () => {
        renderForm();

        expect(screen.getByText('Kleinbuchstaben und Ziffern, bis 50 Zeichen')).toBeInTheDocument();
    });

    it('trusts the loaded detail record over a stale list row when the name was cleared', async () => {
        mocks.params = { id: 'consultant-1', typeOfUsers: 'consultants' };
        mocks.consultantsResult = {
            data: { data: [{ id: 'consultant-1', publicSlug: 'old-name', publicSlugStatus: 'APPROVED' }] },
            isLoading: false,
        };
        mocks.counselorResult = {
            data: { id: 'consultant-1', publicSlug: null, publicSlugStatus: null },
            isLoading: false,
        };
        renderForm();

        expect(await screen.findByLabelText('Name des öffentlichen Kontakt-Links')).toHaveValue('');
        expect(screen.queryByLabelText('Öffentlicher Kontakt-Link')).not.toBeInTheDocument();
    });

    it('shows no link while no link name is active', async () => {
        mocks.params = { id: 'consultant-1', typeOfUsers: 'consultants' };
        mocks.counselorResult = {
            data: { id: 'consultant-1', pendingPublicSlug: 'team-2', publicSlugStatus: 'PENDING' },
            isLoading: false,
        };
        renderForm();

        expect(await screen.findByLabelText('Name des öffentlichen Kontakt-Links')).toBeInTheDocument();
        expect(screen.queryByLabelText('Öffentlicher Kontakt-Link')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Kontakt-Link kopieren' })).not.toBeInTheDocument();
    });
});

describe('public and internal display names (#996)', () => {
    it('submits both names independently', async () => {
        const user = userEvent.setup();
        renderForm();

        setField('Öffentlicher Anzeigename', 'Ada L.');
        setField('Interner Anzeigename', 'Ada Lovelace (Team Nord)');
        await fillMandatoryFields();

        expect(await submit(user)).toMatchObject({
            displayName: 'Ada L.',
            internalDisplayName: 'Ada Lovelace (Team Nord)',
        });
    });
});

describe('assignment fields', () => {
    it('renders tenant, agency and topic assignment exactly once each', async () => {
        // Regression guard: the consultant-topics work once rendered a second
        // copy of the tenant and agency selects.
        mocks.agenciesResult = {
            data: {
                data: [
                    {
                        id: 3,
                        name: 'Beratungsstelle Nord',
                        postcode: '20095',
                        city: 'Hamburg',
                        tenantId: TENANT.id,
                        topics: [],
                    },
                ],
            },
            isLoading: false,
        };
        mocks.topicsResult = { data: [{ id: 11, name: 'Sucht' }], isLoading: false };
        const user = userEvent.setup();
        renderForm();

        expect(screen.getAllByLabelText('Trägerzuordnung *')).toHaveLength(1);
        expect(screen.getAllByLabelText('Beratungsstelle')).toHaveLength(1);
        // Topics only appear once an agency is assigned.
        expect(screen.queryByLabelText('Themen')).not.toBeInTheDocument();

        await waitFor(() => expect(mocks.getSingleTenantData).toHaveBeenCalledWith(TENANT.id));
        await chooseOption(user, 'Beratungsstelle', '20095 Beratungsstelle Nord Hamburg');

        expect(await screen.findAllByLabelText('Themen bei Beratungsstelle Nord (20095 Hamburg)')).toHaveLength(1);
    });
});

describe('topics per centre (#1264)', () => {
    const SUCHT = { id: 11, name: 'Sucht' };
    const SCHULDEN = { id: 12, name: 'Schulden' };
    const FAMILIE = { id: 13, name: 'Familie' };
    const NORD = {
        id: 1,
        name: 'Nord',
        postcode: '20095',
        city: 'Hamburg',
        tenantId: TENANT.id,
        topics: [SUCHT, SCHULDEN],
    };
    const SUED = {
        id: 2,
        name: 'Süd',
        postcode: '80331',
        city: 'München',
        tenantId: TENANT.id,
        topics: [SUCHT, FAMILIE],
    };
    const OST = { id: 3, name: 'Ost', postcode: '10115', city: 'Berlin', tenantId: TENANT.id, topics: [FAMILIE] };
    const WEST = { id: 4, name: 'West', postcode: '50667', city: 'Köln', tenantId: TENANT.id, topics: [SCHULDEN] };
    const ID = 'consultant-7';

    const editConsultant = (agencies: any[], stored: Record<string, unknown>) => {
        const edited = {
            id: ID,
            firstname: 'Ada',
            lastname: 'Lovelace',
            email: 'ada@example.org',
            username: 'ada',
            tenantId: TENANT.id,
            agencies,
            isSupervisor: false,
        };
        mocks.params = { id: ID, typeOfUsers: 'consultants' };
        mocks.consultantsResult = { data: { data: [edited] }, isLoading: false };
        mocks.counselorResult = { data: { ...edited, ...stored }, isLoading: false };
        mocks.agenciesResult = { data: { data: [NORD, SUED, OST, WEST] }, isLoading: false };
        mocks.topicsResult = { data: [SUCHT, SCHULDEN, FAMILIE], isLoading: false };
    };

    const optionsOf = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
        await user.click(screen.getByLabelText(label));
        const names = (await screen.findAllByRole('option')).map((option) => option.textContent);
        await user.keyboard('{Escape}');
        return names;
    };

    const unlock = (user: ReturnType<typeof userEvent.setup>) => user.click(pageButton('Bearbeiten'));

    /** The MUI field labelled `label`, to keep chip queries off the rest of the form. */
    const fieldOf = (label: string) =>
        within(screen.getByLabelText(label).closest('.MuiAutocomplete-root') as HTMLElement);

    const removeChip = async (
        user: ReturnType<typeof userEvent.setup>,
        chipLabel: string,
        scope: Pick<typeof screen, 'getByRole'> = screen,
    ) => {
        const chip = scope.getByRole('button', { name: chipLabel });
        await user.click(chip.querySelector('.MuiChip-deleteIcon') as Element);
    };

    // For tests that walk the whole form: user-event's per-click style check pushed them past CI's 30 s.
    const setupUser = () => userEvent.setup({ delay: null, pointerEventsCheck: PointerEventsCheckLevel.Never });

    it("shows one picker per centre, offering only that centre's topics", async () => {
        editConsultant([NORD, SUED], {
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
        });
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        expect(await optionsOf(user, 'Themen bei Nord (20095 Hamburg)')).toEqual(['Schulden', 'Sucht']);
        expect(await optionsOf(user, 'Themen bei Süd (80331 München)')).toEqual(['Familie', 'Sucht']);
        expect(screen.queryByLabelText('Themen')).not.toBeInTheDocument();
    });

    it('saves the topics per centre, plus their union as flat topicIds', async () => {
        editConsultant([NORD, SUED], {
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
        });
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        expect(await submit(user)).toMatchObject({
            topicIds: ['11', '13'],
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
        });
    });

    it('pre-fills a legacy topic at every centre that offers it', async () => {
        editConsultant([NORD, SUED], { topicsByAgency: [{ topicIds: [11] }] });
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        expect((await submit(user)).topicsByAgency).toEqual([
            { agencyId: 1, topicIds: [11] },
            { agencyId: 2, topicIds: [11] },
        ]);
    });

    // #1302: the search row carries the server's list. Read as a map by centre id, centre 0 resolved
    // to the list's first entry (an object) and the picker threw "t.map is not a function".
    it('opens the editor of a counsellor at centre ID 0 and shows that centre’s topics', async () => {
        const ZERO = {
            id: 0,
            name: 'Null',
            postcode: '10000',
            city: 'Berlin',
            tenantId: TENANT.id,
            topics: [{ id: 14, name: 'Wohnen' }],
        };
        const stored = { topicsByAgency: [{ agencyId: 0, topicIds: [14] }] };
        editConsultant([ZERO], stored);
        mocks.consultantsResult = {
            data: { data: [{ ...mocks.consultantsResult.data.data[0], ...stored }] },
            isLoading: false,
        };
        mocks.agenciesResult = { data: { data: [ZERO, NORD] }, isLoading: false };
        mocks.topicsResult = { data: [{ id: 14, name: 'Wohnen' }], isLoading: false };
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        expect(await optionsOf(user, 'Themen bei Null (10000 Berlin)')).toEqual(['Wohnen']);
        expect((await submit(user)).topicsByAgency).toEqual([{ agencyId: 0, topicIds: [14] }]);
    });

    it('sends only flat topicIds to a server that does not know topicsByAgency', async () => {
        editConsultant([NORD], { topics: [SUCHT] });
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        const payload = await submit(user);
        expect(payload.topicIds).toEqual(['11']);
        expect(payload).not.toHaveProperty('topicsByAgency');
    });

    it('adds a picker for an added centre, preselecting its only topic', async () => {
        editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [11] }] });
        const user = userEvent.setup();
        renderForm();
        await unlock(user);
        await chooseOption(user, 'Beratungsstelle', '50667 West Köln');

        expect(await screen.findByLabelText('Themen bei West (50667 Köln)')).toBeInTheDocument();
        expect((await submit(user)).topicsByAgency).toEqual([
            { agencyId: 1, topicIds: [11] },
            { agencyId: 4, topicIds: [12] },
        ]);
    });

    it('gives a centre that is removed and added again the topics it had when it was removed', async () => {
        // Nord offers two topics, so a fresh picker there would start empty; the admin drops one first.
        editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [11, 12] }] });
        const user = setupUser();
        renderForm();
        await unlock(user);
        await removeChip(user, 'Schulden', fieldOf('Themen bei Nord (20095 Hamburg)'));
        await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));
        await chooseOption(user, 'Beratungsstelle', '20095 Nord Hamburg');
        await user.keyboard('{Escape}');

        expect((await submit(user)).topicsByAgency).toEqual([{ agencyId: 1, topicIds: [11] }]);
    });

    it('keeps the stored topics when the detail record arrives before the search result', async () => {
        // A cached get-by-id (second visit) resolves before the search: the centres are unknown then,
        // and locking the pickers to "no centres" would save an empty topic list.
        editConsultant([NORD, SUED], {
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
        });
        const loaded = mocks.consultantsResult;
        mocks.consultantsResult = { data: undefined, isLoading: true } as any;
        const user = userEvent.setup();
        const { rerender } = renderForm();

        mocks.consultantsResult = loaded;
        rerender(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <UserEditOrAdd />
            </QueryClientProvider>,
        );
        await unlock(user);

        expect(await screen.findByRole('button', { name: 'Sucht' })).toBeInTheDocument();
        expect(await submit(user)).toMatchObject({
            topicIds: ['11', '13'],
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
        });
    });

    it('keeps the stored topics of a centre that is missing from the centre list', async () => {
        editConsultant([NORD, SUED], {
            topicsByAgency: [
                { agencyId: 1, topicIds: [11] },
                { agencyId: 2, topicIds: [13] },
            ],
            topics: [SUCHT, FAMILIE],
        });
        // Süd is assigned but not in the list (other tenant, deleted, beyond the page).
        mocks.agenciesResult = { data: { data: [NORD, OST, WEST] }, isLoading: false };
        const user = userEvent.setup();
        renderForm();
        await unlock(user);

        // null = "keep what is stored"; a flat list would be redistributed, or rejected.
        const payload = await submit(user);
        expect(payload.topicIds).toBeNull();
        expect(payload).not.toHaveProperty('topicsByAgency');
    });

    it('shows a stored topic, and lets it be removed, when the tenant topic list is empty', async () => {
        editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [11] }] });
        // Empty when every tenant topic is inactive or the list failed to load; the centres still list theirs.
        mocks.topicsResult = { data: [], isLoading: false };
        const user = setupUser();
        renderForm();
        await unlock(user);
        await removeChip(user, 'Sucht', fieldOf('Themen bei Nord (20095 Hamburg)'));

        expect(await submit(user)).toMatchObject({ topicIds: [], topicsByAgency: [{ agencyId: 1, topicIds: [] }] });
    });

    it('still shows no picker when the tenant topic list is empty and the counsellor holds no topic', async () => {
        editConsultant([NORD], { topicsByAgency: [] });
        mocks.topicsResult = { data: [], isLoading: false };
        const user = setupUser();
        renderForm();
        await unlock(user);

        expect(screen.queryByLabelText('Themen bei Nord (20095 Hamburg)')).not.toBeInTheDocument();
    });

    describe('a hidden picker assigns no topic', () => {
        // Hidden: the tenant topic list is empty and the counsellor holds no topic. West offers a
        // single topic, which a shown picker pre-selects.
        it('when creating a counsellor', async () => {
            mocks.agenciesResult = { data: { data: [NORD, WEST] }, isLoading: false };
            mocks.topicsResult = { data: [], isLoading: false };
            const user = setupUser();
            renderForm();
            await fillMandatoryFields();
            await chooseOption(user, 'Beratungsstelle', '50667 West Köln');
            await user.keyboard('{Escape}');

            expect(screen.queryByLabelText('Themen bei West (50667 Köln)')).not.toBeInTheDocument();
            expect((await submit(user)).topicIds).toEqual([]);
        });

        it('when a centre is added to a counsellor', async () => {
            editConsultant([NORD], { topicsByAgency: [] });
            mocks.topicsResult = { data: [], isLoading: false };
            const user = setupUser();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Beratungsstelle', '50667 West Köln');
            await user.keyboard('{Escape}');

            expect(screen.queryByLabelText('Themen bei West (50667 Köln)')).not.toBeInTheDocument();
            // The centres changed, so the save sends the (empty) topics instead of keeping the stored ones.
            expect(await submit(user)).toMatchObject({
                topicIds: [],
                topicsByAgency: [
                    { agencyId: 1, topicIds: [] },
                    { agencyId: 4, topicIds: [] },
                ],
            });
        });
    });

    describe('a stored topic the centre no longer offers', () => {
        const editWithDroppedTopic = async (user: ReturnType<typeof userEvent.setup>) => {
            // Nord offers Sucht and Schulden; Familie was stored there before Nord dropped it.
            editConsultant([NORD], {
                topicsByAgency: [{ agencyId: 1, topicIds: [11, 13] }],
                topics: [SUCHT, FAMILIE],
            });
            renderForm();
            await unlock(user);
        };

        it('shows it as a marked chip with a notice, and keeps it on an unrelated save', async () => {
            const user = userEvent.setup();
            await editWithDroppedTopic(user);

            expect(
                screen.getByRole('button', { name: 'Familie – wird hier nicht mehr angeboten' }),
            ).toBeInTheDocument();
            expect(screen.getByText('Markierte Themen bietet diese Stelle nicht mehr an.')).toBeInTheDocument();
            const payload = await submit(user);
            expect(payload.topicIds).toBeNull();
            expect(payload).not.toHaveProperty('topicsByAgency');
        });

        it('saves without it once the admin removed it', async () => {
            const user = userEvent.setup();
            await editWithDroppedTopic(user);
            await removeChip(user, 'Familie – wird hier nicht mehr angeboten');

            expect(await submit(user)).toMatchObject({
                topicIds: ['11'],
                topicsByAgency: [{ agencyId: 1, topicIds: [11] }],
            });
        });

        it('asks to remove it before other topic changes are saved', async () => {
            const user = userEvent.setup();
            await editWithDroppedTopic(user);
            await chooseOption(user, 'Themen bei Nord (20095 Hamburg)', 'Schulden');
            await user.keyboard('{Escape}');
            await user.click(pageButton('Speichern'));

            expect(await screen.findByText('Erst markierte Themen entfernen.')).toBeInTheDocument();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });
    });

    describe('moving a counsellor to a centre that lacks a topic (Admin#1034)', () => {
        const moveNordToOst = async (user: ReturnType<typeof userEvent.setup>) => {
            editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [12] }] });
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Beratungsstelle', '10115 Ost Berlin');
            await user.keyboard('{Escape}');
            await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));
            expect(screen.queryByLabelText('Themen bei Nord (20095 Hamburg)')).not.toBeInTheDocument();
            await user.click(pageButton('Speichern'));
            return screen.findByRole('dialog');
        };

        it('asks before saving and names the uncovered topic', async () => {
            const user = setupUser();
            const dialog = await moveNordToOst(user);

            expect(dialog).toHaveTextContent('Themen passen nicht zur neuen Beratungsstelle');
            expect(dialog).toHaveTextContent('Schulden');
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('"Thema weglassen" saves without the topic', async () => {
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema weglassen' }));

            await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
            // Ost's only topic is preselected when the centre is added.
            expect(mocks.mutate.mock.calls[0][0].topicsByAgency).toEqual([{ agencyId: 3, topicIds: [13] }]);
            expect(mocks.addTopicsToAgency).not.toHaveBeenCalled();
        });

        it('"Thema bei Ost ergänzen" adds it to the centre, then saves it there', async () => {
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
            expect(mocks.addTopicsToAgency).toHaveBeenCalledWith('3', ['12']);
            expect(mocks.mutate.mock.calls[0][0].topicsByAgency).toEqual([{ agencyId: 3, topicIds: [13, 12] }]);
        });

        it('disables adding the topic, with the reason, without the right to edit that centre', async () => {
            mocks.canUpdateAgency = false;
            const user = setupUser();
            const dialog = await moveNordToOst(user);

            expect(
                within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }),
            ).toBeDisabled();
            expect(dialog).toHaveTextContent('Keine Berechtigung für Ost (10115 Berlin).');
        });

        it('says the topic becomes publicly offered at the new centre', async () => {
            const user = setupUser();
            const dialog = await moveNordToOst(user);

            expect(dialog).toHaveTextContent('Wird danach bei Ost (10115 Berlin) öffentlich angeboten.');
        });

        it('disables adding the topic, with the reason, when a centre may hold only one topic', async () => {
            mocks.appSettings = { oneTopicPerAgencyEnabled: true };
            const user = setupUser();
            const dialog = await moveNordToOst(user);

            expect(
                within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }),
            ).toBeDisabled();
            expect(dialog).toHaveTextContent(
                'Nur ein Thema (Fachbereich) pro Stelle: Ost (10115 Berlin) hat schon eins.',
            );
        });

        it('explains a refused right to edit the centre and does not save', async () => {
            const { ADD_TOPICS_ERRORS } = await import('../../../api/agency/addTopicsToAgency');
            mocks.addTopicsToAgency.mockRejectedValue(new Error(ADD_TOPICS_ERRORS.FORBIDDEN));
            const toast = vi.spyOn(message, 'error');
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            await waitFor(() =>
                expect(toast).toHaveBeenCalledWith(
                    expect.objectContaining({ content: 'Keine Berechtigung, Ost (10115 Berlin) zu ändern.' }),
                ),
            );
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('asks to try again when the one-topic switch cannot be read', async () => {
            const { ADD_TOPICS_ERRORS } = await import('../../../api/agency/addTopicsToAgency');
            mocks.addTopicsToAgency.mockRejectedValue(new Error(ADD_TOPICS_ERRORS.SETTINGS_UNAVAILABLE));
            const toast = vi.spyOn(message, 'error');
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            await waitFor(() =>
                expect(toast).toHaveBeenCalledWith(
                    expect.objectContaining({ content: 'Gerade nicht prüfbar, bitte erneut versuchen.' }),
                ),
            );
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('reloads the centres after a failed add, which may still have reached the server', async () => {
            const { ADD_TOPICS_ERRORS } = await import('../../../api/agency/addTopicsToAgency');
            mocks.addTopicsToAgency.mockRejectedValue(new Error(ADD_TOPICS_ERRORS.FAILED));
            const toast = vi.spyOn(message, 'error');
            const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
            onTestFinished(() => invalidate.mockRestore());
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            await waitFor(() =>
                expect(toast).toHaveBeenCalledWith(expect.objectContaining({ content: 'Hinzufügen fehlgeschlagen.' })),
            );
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ['AGENCIES'] });
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ['AGENCY', '3'] });
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('says the topic stays at the centre when the person is then not saved, and saves on the next try', async () => {
            // The PUT lands: from now on the centre list shows Ost offering Schulden.
            mocks.addTopicsToAgency.mockImplementation(async () => {
                mocks.agenciesResult = {
                    data: { data: [NORD, SUED, { ...OST, topics: [FAMILIE, SCHULDEN] }, WEST] },
                    isLoading: false,
                };
            });
            mocks.mutate.mockImplementationOnce((_payload, options) => options?.onError?.(new Error('500')));
            const warning = vi.spyOn(message, 'warning');
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            await waitFor(() =>
                expect(warning).toHaveBeenCalledWith(
                    expect.objectContaining({
                        content:
                            'Thema bei Ost (10115 Berlin) ergänzt, Person nicht gespeichert. Es bleibt bei Ost (10115 Berlin).',
                    }),
                ),
            );
            await user.click(pageButton('Speichern'));

            await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(2));
            expect(mocks.mutate.mock.calls[1][0].topicsByAgency).toEqual([{ agencyId: 3, topicIds: [13, 12] }]);
            expect(mocks.addTopicsToAgency).toHaveBeenCalledTimes(1);
        });

        it('cannot be closed while the topic is being added', async () => {
            mocks.addTopicsToAgency.mockReturnValue(new Promise(() => {}));
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));
            fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape', keyCode: 27 });

            expect(screen.getByRole('dialog')).toBeInTheDocument();
            expect(within(dialog).getByRole('button', { name: 'Thema weglassen' })).toBeDisabled();
        });

        it('"Neue Beratungsstelle anlegen" opens the agency create page without saving', async () => {
            const user = setupUser();
            const dialog = await moveNordToOst(user);
            await user.click(within(dialog).getByRole('button', { name: 'Neue Beratungsstelle anlegen' }));

            expect(mocks.navigate).toHaveBeenCalledWith('/admin/agency/add');
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('pre-selects a held topic the new centre offers, names only the others, and saves it there', async () => {
            // Süd offers Sucht among several topics, so its picker would otherwise start empty.
            editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [11, 12] }] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Beratungsstelle', '80331 Süd München');
            await user.keyboard('{Escape}');
            await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));

            expect(
                await fieldOf('Themen bei Süd (80331 München)').findByRole('button', { name: 'Sucht' }),
            ).toBeInTheDocument();
            await user.click(pageButton('Speichern'));
            const dialog = await screen.findByRole('dialog');
            expect(dialog).toHaveTextContent('Süd (80331 München) bietet nicht an: Schulden.');
            await user.click(within(dialog).getByRole('button', { name: 'Thema weglassen' }));

            await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
            expect(mocks.mutate.mock.calls[0][0].topicsByAgency).toEqual([{ agencyId: 2, topicIds: [11] }]);
        });

        it('does not pick again a topic the admin removed at the new centre before the move', async () => {
            // West's only topic is pre-selected when West is added; the admin removes it there first.
            editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [12] }] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Beratungsstelle', '50667 West Köln');
            await user.keyboard('{Escape}');
            await removeChip(user, 'Schulden', fieldOf('Themen bei West (50667 Köln)'));
            await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));

            expect((await submit(user)).topicsByAgency).toEqual([{ agencyId: 4, topicIds: [] }]);
        });

        it('neither carries nor names topics the admin removed at the old centre before the move', async () => {
            editConsultant([NORD], { topicsByAgency: [{ agencyId: 1, topicIds: [11, 12] }] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await removeChip(user, 'Sucht', fieldOf('Themen bei Nord (20095 Hamburg)'));
            await removeChip(user, 'Schulden', fieldOf('Themen bei Nord (20095 Hamburg)'));
            await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));
            await chooseOption(user, 'Beratungsstelle', '80331 Süd München');
            await user.keyboard('{Escape}');

            // Süd offers Sucht, so it would be carried; it lacks Schulden, so the dialog would name it.
            expect(fieldOf('Themen bei Süd (80331 München)').queryByRole('button', { name: 'Sucht' })).toBeNull();
            expect((await submit(user)).topicsByAgency).toEqual([{ agencyId: 2, topicIds: [] }]);
        });
    });

    describe('a save that stores one topic list for all centres', () => {
        // An older UserService (no topicsByAgency in the GET) and every create keep only the union,
        // valid at each centre that offers the topic.
        const savedForAll = (topics: string) =>
            `Gilt für alle Stellen gemeinsam, hier auch wählen oder überall entfernen: ${topics}.`;

        it('refuses a topic removed at only one of two centres that offer it', async () => {
            editConsultant([NORD, SUED], { topics: [SUCHT] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await removeChip(user, 'Sucht', fieldOf('Themen bei Süd (80331 München)'));
            await user.click(pageButton('Speichern'));

            expect(
                await fieldOf('Themen bei Süd (80331 München)').findByText(savedForAll('Sucht')),
            ).toBeInTheDocument();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('saves a topic removed at every centre that offers it', async () => {
            editConsultant([NORD, SUED], { topics: [SUCHT] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await removeChip(user, 'Sucht', fieldOf('Themen bei Nord (20095 Hamburg)'));
            await removeChip(user, 'Sucht', fieldOf('Themen bei Süd (80331 München)'));

            const payload = await submit(user);
            expect(payload.topicIds).toEqual([]);
            expect(payload).not.toHaveProperty('topicsByAgency');
        });

        it('refuses a topic picked at only one of two centres when creating a counsellor', async () => {
            mocks.agenciesResult = { data: { data: [NORD, SUED] }, isLoading: false };
            mocks.topicsResult = { data: [SUCHT, SCHULDEN, FAMILIE], isLoading: false };
            const user = setupUser();
            renderForm();
            await fillMandatoryFields();
            await chooseOption(user, 'Beratungsstelle', '20095 Nord Hamburg');
            await user.click(await screen.findByRole('option', { name: '80331 Süd München' }));
            await user.keyboard('{Escape}');
            await chooseOption(user, 'Themen bei Nord (20095 Hamburg)', 'Sucht');
            await user.keyboard('{Escape}');
            await user.click(pageButton('Speichern'));

            expect(
                await fieldOf('Themen bei Süd (80331 München)').findByText(savedForAll('Sucht')),
            ).toBeInTheDocument();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('refuses before adding a lost topic to the new centre, so that centre stays unchanged', async () => {
            // West offers Schulden, but the admin removed it there: adding it at Ost would store it at West again.
            editConsultant([NORD, WEST], { topics: [SCHULDEN] });
            const user = setupUser();
            renderForm();
            await unlock(user);
            await removeChip(user, 'Schulden', fieldOf('Themen bei West (50667 Köln)'));
            await chooseOption(user, 'Beratungsstelle', '10115 Ost Berlin');
            await user.keyboard('{Escape}');
            await removeChip(user, '20095 Nord Hamburg', fieldOf('Beratungsstelle'));
            await user.click(pageButton('Speichern'));
            const dialog = await screen.findByRole('dialog');
            await user.click(within(dialog).getByRole('button', { name: 'Thema bei Ost (10115 Berlin) ergänzen' }));

            expect(
                await fieldOf('Themen bei West (50667 Köln)').findByText(savedForAll('Schulden')),
            ).toBeInTheDocument();
            expect(mocks.addTopicsToAgency).not.toHaveBeenCalled();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });
    });
});

describe('topic assignment on edit (#1026)', () => {
    const editConsultantWithTopics = () => {
        mocks.params = { id: 'consultant-1', typeOfUsers: 'consultants' };
        mocks.consultantsResult = {
            data: {
                data: [
                    {
                        id: 'consultant-1',
                        firstname: 'Ada',
                        lastname: 'Lovelace',
                        email: 'ada.lovelace@example.org',
                        username: 'ada-lovelace',
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                ],
            },
            isLoading: false,
        };
        mocks.counselorResult = { data: { id: 'consultant-1', topics: [{ id: 11, name: 'Sucht' }] }, isLoading: false };
    };

    // ADR-003: a topic only saves when one of the consultant's agencies offers it.
    const showTopicField = () => {
        const agency = { id: 3, name: 'Nord', postcode: '20095', city: 'Hamburg', tenantId: TENANT.id };
        mocks.agenciesResult = {
            data: { data: [{ ...agency, topics: [{ id: 11, name: 'Sucht' }] }] },
            isLoading: false,
        };
        mocks.consultantsResult.data.data[0].agencies = [agency];
        mocks.topicsResult = { data: [{ id: 11, name: 'Sucht' }], isLoading: false };
    };

    it('submits no topicIds when the topic field was never shown', async () => {
        // No centre is assigned, so no topic picker shows although the consultant holds
        // topics; the save must leave them alone.
        editConsultantWithTopics();
        const user = userEvent.setup();
        renderForm();

        expect(screen.queryByLabelText(/^Themen/)).not.toBeInTheDocument();
        await user.click(pageButton('Bearbeiten'));

        // null = keep the stored topics (editCounselorData sends it as-is).
        expect((await submit(user)).topicIds).toBeNull();
    });

    it('submits the shown topics when the field was on screen', async () => {
        editConsultantWithTopics();
        showTopicField();
        const user = userEvent.setup();
        renderForm();

        expect(await screen.findByLabelText('Themen bei Nord (20095 Hamburg)')).toBeInTheDocument();
        await user.click(pageButton('Bearbeiten'));

        expect((await submit(user)).topicIds).toEqual(['11']);
    });

    it('submits an emptied topic field as [], so a deliberate removal still reaches the backend', async () => {
        editConsultantWithTopics();
        showTopicField();
        const user = userEvent.setup();
        renderForm();

        await screen.findByLabelText('Themen bei Nord (20095 Hamburg)');
        await user.click(pageButton('Bearbeiten'));
        await user.click(screen.getByLabelText('Themen bei Nord (20095 Hamburg)'));
        await user.keyboard('{Backspace}');

        expect((await submit(user)).topicIds).toEqual([]);
    });
});

describe('standing supervisor (ADR-008 "Supervision (auto-assigned)")', () => {
    const CONSULTANT_ID = 'consultant-1';
    const SUPERVISOR_ID = 'supervisor-9';

    const editExistingConsultant = (counselorData: any) => {
        mocks.params = { id: CONSULTANT_ID, typeOfUsers: 'consultants' };
        const edited = {
            id: CONSULTANT_ID,
            firstname: 'Ada',
            lastname: 'Lovelace',
            email: 'ada.lovelace@example.org',
            username: 'ada-lovelace',
            tenantId: TENANT.id,
            agencies: [],
            // Ada may BE a supervisor for others — that must still not let her supervise herself.
            isSupervisor: true,
            // The list endpoint never fills this — see the comment in index.tsx.
            assignedSupervisorId: null,
        };
        mocks.consultantsResult = { data: { data: [edited] }, isLoading: false };
        mocks.supervisorCandidatesResult = {
            data: {
                data: [
                    edited,
                    {
                        id: SUPERVISOR_ID,
                        firstname: 'Grace',
                        lastname: 'Hopper',
                        isSupervisor: true,
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'colleague-plain',
                        firstname: 'Plain',
                        lastname: 'Colleague',
                        isSupervisor: false,
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'supervisor-disabled',
                        firstname: 'Disabled',
                        lastname: 'Supervisor',
                        isSupervisor: true,
                        active: false,
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'supervisor-absent-disabled',
                        firstname: 'AbsentDisabled',
                        lastname: 'Supervisor',
                        isSupervisor: true,
                        // Absent AND disabled: resolveDisplayStatus reports ABSENT and never looks
                        // at `active`, which is exactly how this one used to slip through.
                        absent: true,
                        active: false,
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'supervisor-absent-only',
                        firstname: 'AbsentOnly',
                        lastname: 'Supervisor',
                        isSupervisor: true,
                        // Absence alone is temporary; ADR-008 lets supervision lapse rather than
                        // block, so this one must stay assignable.
                        absent: true,
                        active: true,
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'supervisor-deleting',
                        firstname: 'Deleting',
                        lastname: 'Supervisor',
                        isSupervisor: true,
                        status: 'IN_DELETION',
                        tenantId: TENANT.id,
                        agencies: [],
                    },
                    {
                        id: 'supervisor-foreign',
                        firstname: 'Foreign',
                        lastname: 'Supervisor',
                        isSupervisor: true,
                        tenantId: TENANT.id + 1,
                        agencies: [],
                    },
                ],
            },
            isLoading: false,
            isError: false,
        };
        mocks.counselorResult = { data: counselorData, isLoading: false };
    };

    const unlockAndSubmit = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(pageButton('Bearbeiten'));
        return submit(user);
    };

    /**
     * The dangerous case. Only `GET /useradmin/consultants/{id}` carries the stored assignment;
     * when it fails the form still renders. Sending `assignedSupervisorId: ''` then would clear a
     * standing supervisor the admin never touched, on any unrelated edit.
     */
    it('never writes the field when the stored assignment could not be read', async () => {
        const user = userEvent.setup();
        editExistingConsultant(undefined);
        renderForm();

        expect(await unlockAndSubmit(user)).not.toHaveProperty('assignedSupervisorId');
    });

    it('clears the assignment when the admin empties the field', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: SUPERVISOR_ID });
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        // Hover is what a real admin does to reveal the clear affordance.
        await user.hover(screen.getByLabelText('Fester Supervisor'));
        // Query it by its visible title rather than MUI's internal class, so a class rename in
        // the library cannot silently turn this assertion into a no-op. `getByRole` is not usable
        // here: MUI keeps the button mounted at `visibility: hidden` and reveals it through a CSS
        // `:hover` rule that jsdom never applies, and dom-accessibility-api computes no accessible
        // name for a visibility-hidden element — so role+name finds nothing even with
        // `hidden: true`. `fireEvent` for the same reason: user-event refuses to click an element
        // it considers invisible.
        fireEvent.click(screen.getByTitle('Clear'));

        // '' is the backend's "clear it" signal; undefined would leave the supervisor in place.
        expect(await submit(user)).toMatchObject({ assignedSupervisorId: '' });
    });

    /**
     * The field is written only on a deliberate change. Anything else risks submitting a value we
     * did not actually know — a stale detail cache is enough — and '' means "clear it" to the
     * backend, so an unrelated edit could drop a supervisor nobody touched.
     */
    it('leaves the stored assignment alone when the admin does not touch the field', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: SUPERVISOR_ID });
        renderForm();

        expect(await unlockAndSubmit(user)).not.toHaveProperty('assignedSupervisorId');
    });

    /**
     * Three predicates, one list: the colleague must hold the supervisor capability, must not be
     * the consultant being edited, and must sit in the same tenant. A platform admin's search
     * spans tenants, and a foreign assignment is stored but never honoured at accept time — it
     * would look configured and supervise nothing.
     */
    it("offers only eligible supervisors from the edited consultant's own tenant", async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, tenantId: TENANT.id, assignedSupervisorId: undefined });
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        await user.click(screen.getByLabelText('Fester Supervisor'));

        expect(await screen.findByRole('option', { name: 'Grace Hopper' })).toBeTruthy();
        // Ada herself, even though she holds the capability.
        expect(screen.queryByRole('option', { name: 'Ada Lovelace' })).toBeNull();
        // A colleague without the capability.
        expect(screen.queryByRole('option', { name: 'Plain Colleague' })).toBeNull();
        // A supervisor in another tenant.
        expect(screen.queryByRole('option', { name: 'Foreign Supervisor' })).toBeNull();
        // Accounts that cannot work: they keep the capability flag but would supervise nothing.
        expect(screen.queryByRole('option', { name: 'Disabled Supervisor' })).toBeNull();
        expect(screen.queryByRole('option', { name: 'Deleting Supervisor' })).toBeNull();
        expect(screen.queryByRole('option', { name: 'AbsentDisabled Supervisor' })).toBeNull();
        // Absence on its own is not a reason to exclude anybody.
        expect(screen.queryByRole('option', { name: 'AbsentOnly Supervisor' })).toBeTruthy();
    });

    /**
     * An outage must not read as "nobody is eligible". The candidate search swallows failures into
     * an empty list unless the query opts into rethrowing, so without this the admin would be told
     * there is nobody to pick while the API was down — and could not tell the difference.
     */
    it('says the list could not be loaded, and locks the field, when the candidate query fails', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        mocks.supervisorCandidatesResult = { data: undefined, isLoading: false, isError: true };
        renderForm();

        await user.click(pageButton('Bearbeiten'));

        expect(screen.getByText('Liste konnte nicht geladen werden.')).toBeTruthy();
        expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('disabled', true);
    });

    /**
     * OBP 2.1 #105: the tester enabled "Supervisor" on the counsellor she was editing and was told
     * nobody had been enabled. Nobody can supervise themselves, so the list is rightly empty, but the
     * hint has to say why instead of suggesting the capability was not saved.
     */
    it('says the edited counsellor is the only supervisor, rather than that nobody is enabled', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        mocks.supervisorCandidatesResult = {
            data: { data: [{ id: CONSULTANT_ID, firstname: 'Self', lastname: 'Supervisor', isSupervisor: true }] },
            isLoading: false,
            isError: false,
        };
        renderForm();

        await user.click(pageButton('Bearbeiten'));

        expect(screen.getByText('Nur diese Person ist freigegeben.')).toBeTruthy();
        expect(screen.queryByText('Noch niemand freigegeben.')).toBeNull();
    });

    it('locks the field and says so when the stored assignment could not be read', async () => {
        const user = userEvent.setup();
        editExistingConsultant(undefined);
        renderForm();

        await user.click(pageButton('Bearbeiten'));

        expect(screen.getByText('Gespeicherte Zuweisung nicht ladbar.')).toBeTruthy();
        expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('disabled', true);
    });

    /**
     * The candidate query reads one page. Beyond it, eligible supervisors exist that the admin
     * cannot select — so the short list must not be presented as if it were complete.
     */
    it('warns when there are more consultants than the candidate query reads', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        mocks.supervisorCandidatesResult = {
            ...mocks.supervisorCandidatesResult,
            data: { ...mocks.supervisorCandidatesResult.data, total: 1001 },
        };
        renderForm();

        await user.click(pageButton('Bearbeiten'));

        expect(screen.getByText('Nur die ersten 1000 werden durchsucht.')).toBeTruthy();
    });

    /**
     * antd applies `initialValues` once, at mount, and the detail query is invalidated on every
     * save — so without an explicit sync the selector keeps showing what the form mounted with
     * while the backend already holds something else.
     */
    it('picks up the stored assignment when the detail record arrives after mount', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        const { rerender } = renderForm();

        await user.click(pageButton('Bearbeiten'));
        await waitFor(() => expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('value', ''));

        mocks.counselorResult = {
            data: { id: CONSULTANT_ID, assignedSupervisorId: SUPERVISOR_ID },
            isLoading: false,
        };
        rerender(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <UserEditOrAdd />
            </QueryClientProvider>,
        );

        await waitFor(() => expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('value', 'Grace Hopper'));

        // The sync must not count as an admin edit. If `setFieldsValue` marked the field touched,
        // this unrelated save would start writing a value nobody chose — the same data-loss shape
        // the touched-field guard exists to prevent.
        expect(await submit(user)).not.toHaveProperty('assignedSupervisorId');
    });

    /**
     * The other half of the sync: a background refetch must never overwrite what the admin just
     * picked. Otherwise their selection silently reverts to whatever the server last said, and
     * they save a value they did not choose.
     */
    it("keeps the admin's pick when a detail refetch brings a different value", async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        const { rerender } = renderForm();

        await user.click(pageButton('Bearbeiten'));
        await chooseOption(user, 'Fester Supervisor', 'Grace Hopper');
        await user.click(await screen.findByRole('button', { name: 'supervision.privacyConfirm.confirm' }));

        // A refetch lands, saying somebody else is stored.
        mocks.counselorResult = {
            data: { id: CONSULTANT_ID, assignedSupervisorId: 'supervisor-other' },
            isLoading: false,
        };
        rerender(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <UserEditOrAdd />
            </QueryClientProvider>,
        );

        expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('value', 'Grace Hopper');
    });

    /**
     * OBP 2.1 #107: a standing supervisor reads every case of this counsellor, so assigning the
     * first one reminds the admin that supervision belongs in the privacy policy.
     */
    it('asks about the privacy policy before the first standing supervisor is assigned', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        await chooseOption(user, 'Fester Supervisor', 'Grace Hopper');

        expect(await screen.findByText('supervision.privacyConfirm.title')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'supervision.privacyConfirm.cancel' }));

        expect(screen.getByLabelText('Fester Supervisor')).toHaveProperty('value', '');
        expect(await submit(user)).not.toHaveProperty('assignedSupervisorId', SUPERVISOR_ID);
    });

    /**
     * A stored supervisor who has since been disabled must stay VISIBLE — the admin has to see the
     * stale assignment to correct it — but must not be selectable again, or they could switch away
     * and pick it straight back, storing an assignment that supervises nothing.
     */
    it('shows a stale stored supervisor but does not let it be picked again', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: 'supervisor-disabled' });
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        await user.click(screen.getByLabelText('Fester Supervisor'));

        const staleOption = await screen.findByRole('option', { name: 'Disabled Supervisor' });
        expect(staleOption.getAttribute('aria-disabled')).toBe('true');
    });

    /**
     * Both conditions at once. The locked field is what stops the admin working, so that has to be
     * what the field says — a truncation note would send them looking in the wrong place.
     */
    it('explains the locked field rather than the capped search when both apply', async () => {
        const user = userEvent.setup();
        editExistingConsultant(undefined);
        mocks.supervisorCandidatesResult = {
            ...mocks.supervisorCandidatesResult,
            data: { ...mocks.supervisorCandidatesResult.data, total: 1001 },
        };
        renderForm();

        await user.click(pageButton('Bearbeiten'));

        expect(screen.getByText('Gespeicherte Zuweisung nicht ladbar.')).toBeTruthy();
        expect(screen.queryByText('Nur die ersten 1000 werden durchsucht.')).toBeNull();
    });

    it('writes the new supervisor when the admin picks one', async () => {
        const user = userEvent.setup();
        editExistingConsultant({ id: CONSULTANT_ID, assignedSupervisorId: undefined });
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        await chooseOption(user, 'Fester Supervisor', 'Grace Hopper');
        // OBP 2.1 #107: the first standing supervisor is confirmed against the privacy policy.
        await user.click(await screen.findByRole('button', { name: 'supervision.privacyConfirm.confirm' }));

        expect(await submit(user)).toMatchObject({ assignedSupervisorId: SUPERVISOR_ID });
    });
});

// antd resolves only REGISTERED fields in `onFinish`. This form shows the absence note but
// not the toggle, so `absent` has to be registered and hidden or it arrives as `undefined`.
describe('absence survives an unrelated edit', () => {
    const ABSENCE_NOTE = 'Bin bis zum 30.09. nicht erreichbar.';
    const absentConsultant = {
        id: 'consultant-absent',
        firstname: 'Ada',
        lastname: 'Lovelace',
        email: 'ada.lovelace@example.org',
        username: 'ada-lovelace',
        tenantId: TENANT.id,
        agencies: [],
        absent: true,
        absenceMessage: ABSENCE_NOTE,
    };

    const openAbsentConsultant = () => {
        mocks.params = { id: absentConsultant.id, typeOfUsers: 'consultants' };
        mocks.consultantsResult = { data: { data: [absentConsultant] }, isLoading: false };
        mocks.counselorResult = { data: absentConsultant, isLoading: false };
    };

    it('submits the stored absence when the admin only changed the e-mail', async () => {
        const user = userEvent.setup();
        openAbsentConsultant();
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        // The reason the admin opened the page at all: something unrelated.
        setField('E-Mail *', 'ada.neu@example.org');

        const payload = await submit(user);

        expect(payload.email).toBe('ada.neu@example.org');
        expect(payload.absent).toBe(true);
        expect(payload.absenceMessage).toBe(ABSENCE_NOTE);
    });

    it('shows the stored note, and submits what was typed into it', async () => {
        // The note is rendered on this screen even though the toggle is not, so it has to be
        // a field that actually saves — not a box that quietly discards what is typed.
        const user = userEvent.setup();
        openAbsentConsultant();
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        expect(screen.getByLabelText('Abwesenheitsnotiz *')).toHaveValue(ABSENCE_NOTE);

        setField('Abwesenheitsnotiz *', 'Zurueck ab dem 01.10.');

        const payload = await submit(user);
        expect(payload.absent).toBe(true);
        expect(payload.absenceMessage).toBe('Zurueck ab dem 01.10.');
    });

    it('leaves a present counsellor present, with no note on screen', async () => {
        const user = userEvent.setup();
        const present = { ...absentConsultant, id: 'consultant-present', absent: false, absenceMessage: undefined };
        mocks.params = { id: present.id, typeOfUsers: 'consultants' };
        mocks.consultantsResult = { data: { data: [present] }, isLoading: false };
        mocks.counselorResult = { data: present, isLoading: false };
        renderForm();

        await user.click(pageButton('Bearbeiten'));
        expect(screen.queryByLabelText(/^Abwesenheitsnotiz( \*)?$/)).not.toBeInTheDocument();

        expect(await submit(user)).toMatchObject({ absent: false });
    });
});

describe('existing consultant username validation', () => {
    it('saves added agency membership without revalidating or changing an immutable email-style username', async () => {
        const topic = { id: 2, name: 'Kinder und Jugendliche' };
        const originalAgency = {
            id: 12,
            name: 'Original agency',
            postcode: '10115',
            city: 'Berlin',
            tenantId: TENANT.id,
            topics: [topic],
        };
        const addedAgency = { ...originalAgency, id: 14, name: 'Isolated test agency' };
        const existing = {
            id: 'bart',
            firstname: 'Bart',
            lastname: 'Simpson',
            email: 'bart.simpson@example.org',
            username: 'bart.simpson@example.org',
            tenantId: TENANT.id,
            agencies: [originalAgency],
            isSupervisor: false,
        };
        mocks.params = { id: existing.id, typeOfUsers: 'consultants' };
        mocks.consultantsResult = { data: { data: [existing] }, isLoading: false };
        mocks.counselorResult = { data: { ...existing, topics: [topic] }, isLoading: false };
        mocks.agenciesResult = { data: { data: [originalAgency, addedAgency] }, isLoading: false };
        mocks.topicsResult = { data: [topic], isLoading: false };
        const user = userEvent.setup();
        renderForm();
        await user.click(pageButton('Bearbeiten'));
        expect(screen.getByLabelText('Benutzername')).toBeDisabled();
        expect(screen.getByLabelText('Benutzername')).toHaveValue(existing.username);
        await chooseOption(user, 'Beratungsstelle', '10115 Isolated test agency Berlin');
        const payload = await submit(user);
        expect(payload.username).toBe(existing.username);
        expect(payload.agencies.map(({ value }: { value: number }) => Number(value)).sort()).toEqual([12, 14]);
        expect(payload).toMatchObject({
            firstname: existing.firstname,
            lastname: existing.lastname,
            email: existing.email,
            isSupervisor: false,
        });
        expect(screen.getByLabelText('Benutzername')).toBeDisabled();
    });
});

describe('platform admin changes the Träger of a counsellor (Admin#1216)', () => {
    const OTHER = { id: 12, name: 'Diakonie Nord' };
    const SUCHT = { id: 11, name: 'Sucht' };
    const FAMILIE = { id: 13, name: 'Familie' };
    const NORD = { id: 1, name: 'Nord', postcode: '20095', city: 'Hamburg', tenantId: TENANT.id, topics: [SUCHT] };
    const SUED = { id: 2, name: 'Süd', postcode: '80331', city: 'München', tenantId: TENANT.id, topics: [SUCHT] };
    const MITTE = {
        id: 21,
        name: 'Mitte',
        postcode: '30159',
        city: 'Hannover',
        tenantId: OTHER.id,
        topics: [SUCHT, FAMILIE],
    };
    const KUESTE = { id: 22, name: 'Küste', postcode: '24103', city: 'Kiel', tenantId: OTHER.id, topics: [FAMILIE] };
    const ID = 'consultant-7';
    const MOVED = {
        consultantId: ID,
        previousTenantId: TENANT.id,
        tenantId: OTHER.id,
        agencyIds: [21],
        casesLeftWithPreviousTenant: 3,
        matrixAccessRevocationsQueued: 2,
    };

    const editAs = (role: 'platform' | 'tenant') => {
        const edited = {
            id: ID,
            firstname: 'Ada',
            lastname: 'Lovelace',
            email: 'ada@example.org',
            username: 'ada',
            tenantId: TENANT.id,
            agencies: [NORD],
            isSupervisor: false,
        };
        mocks.isSuperAdmin = role === 'platform';
        mocks.roles = role === 'platform' ? [UserRole.AgencyAdmin, UserRole.TenantAdmin] : [UserRole.TenantAdmin];
        mocks.params = { id: ID, typeOfUsers: 'consultants' };
        mocks.consultantsResult = { data: { data: [edited] }, isLoading: false };
        mocks.counselorResult = {
            data: { ...edited, topicsByAgency: [{ agencyId: 1, topicIds: [11] }] },
            isLoading: false,
        };
        mocks.agenciesResult = { data: { data: [NORD, SUED, MITTE, KUESTE] }, isLoading: false };
        mocks.topicsResult = { data: [SUCHT, FAMILIE], isLoading: false };
        mocks.searchTenantData.mockResolvedValue({ data: [TENANT, OTHER] });
        mocks.changeTenant.mockResolvedValue(MOVED);
    };

    const setup = () => userEvent.setup({ delay: null, pointerEventsCheck: PointerEventsCheckLevel.Never });
    const unlock = (user: ReturnType<typeof userEvent.setup>) => user.click(pageButton('Bearbeiten'));
    const centresOffered = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getByLabelText('Beratungsstelle'));
        const names = (await screen.findAllByRole('option')).map((option) => option.textContent);
        await user.keyboard('{Escape}');
        return names;
    };
    /** Opens the confirmation: new Träger, then one of its centres, then Save. */
    const reviewMoveTo = async (user: ReturnType<typeof userEvent.setup>, centre = '30159 Mitte Hannover') => {
        await unlock(user);
        await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');
        await chooseOption(user, 'Beratungsstelle', centre);
        await user.keyboard('{Escape}');
        await user.click(pageButton('Speichern'));
        return screen.findByRole('dialog', { name: /Träger von Ada Lovelace wechseln/ });
    };

    describe('the Träger field', () => {
        it('stays locked until the form is unlocked with "Bearbeiten"', async () => {
            editAs('platform');
            renderForm();

            expect(await screen.findByLabelText('Trägerzuordnung *')).toBeDisabled();
        });

        it('can be changed by a platform admin once the form is unlocked', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);

            expect(await screen.findByLabelText('Trägerzuordnung *')).toBeEnabled();
        });

        it('stays read-only for a Träger admin, even when the form is unlocked', async () => {
            editAs('tenant');
            const user = setup();
            renderForm();
            await unlock(user);

            expect(await screen.findByLabelText('Trägerzuordnung *')).toBeDisabled();
        });
    });

    describe('the counselling centres after choosing another Träger', () => {
        it("offers only that Träger's centres", async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);
            expect(await centresOffered(user)).toEqual(['20095 Nord Hamburg', '80331 Süd München']);

            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');

            expect(await centresOffered(user)).toEqual(['24103 Küste Kiel', '30159 Mitte Hannover']);
        });

        it('drops the centres of the old Träger instead of carrying them along', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);

            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');

            expect(screen.queryByRole('button', { name: '20095 Nord Hamburg' })).not.toBeInTheDocument();
        });

        it('asks for at least one centre of the new Träger before anything is sent', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');

            await user.click(pageButton('Speichern'));

            expect(
                await screen.findByText('Bitte mindestens eine Beratungsstelle des neuen Trägers wählen.'),
            ).toBeInTheDocument();
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(mocks.changeTenant).not.toHaveBeenCalled();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('returns to the centres the counsellor has when the old Träger is chosen again', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');

            await chooseOption(user, 'Trägerzuordnung *', 'Caritas Augsburg');

            expect(screen.getByRole('button', { name: '20095 Nord Hamburg' })).toBeInTheDocument();
        });
    });

    describe('saving', () => {
        it('asks first: names both Träger, the new centre, and that open cases stay behind', async () => {
            editAs('platform');
            const user = setup();
            renderForm();

            const dialog = await reviewMoveTo(user);

            expect(dialog).toHaveTextContent('Caritas Augsburg');
            expect(dialog).toHaveTextContent('Diakonie Nord');
            expect(dialog).toHaveTextContent('Mitte (30159 Hannover)');
            expect(dialog).toHaveTextContent('Offene Fälle bleiben beim bisherigen Träger „Caritas Augsburg“.');
            expect(mocks.changeTenant).not.toHaveBeenCalled();
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('sends the move only after "Träger wechseln"', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            const dialog = await reviewMoveTo(user);

            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));

            await waitFor(() => expect(mocks.changeTenant).toHaveBeenCalledTimes(1));
            expect(mocks.changeTenant).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({ tenantId: '12', centreIds: ['21'] }),
            );
            expect(mocks.mutate).not.toHaveBeenCalled();
        });

        it('sends the topics picked at the new centre', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');
            await chooseOption(user, 'Beratungsstelle', '24103 Küste Kiel');
            await user.keyboard('{Escape}');
            await user.click(pageButton('Speichern'));
            const dialog = await screen.findByRole('dialog', { name: /Träger von Ada Lovelace wechseln/ });

            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));

            // Küste offers one topic only, which is pre-selected like when adding a centre.
            await waitFor(() => expect(mocks.changeTenant).toHaveBeenCalledTimes(1));
            expect(mocks.changeTenant).toHaveBeenCalledWith(ID, {
                tenantId: '12',
                centreIds: ['22'],
                topicIds: ['13'],
            });
        });

        it('refuses a topic picked at only one of two new centres that offer it', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);
            await chooseOption(user, 'Trägerzuordnung *', 'Diakonie Nord');
            await chooseOption(user, 'Beratungsstelle', '24103 Küste Kiel');
            // The list stays open for a further centre.
            await user.click(await screen.findByRole('option', { name: '30159 Mitte Hannover' }));
            await user.keyboard('{Escape}');
            await user.click(pageButton('Speichern'));

            // Küste pre-selects Familie, Mitte offers it too but has nothing picked.
            expect(await screen.findByText(/Gilt für alle Stellen gemeinsam.*Familie/)).toBeInTheDocument();
            expect(screen.queryByRole('dialog', { name: /Träger von Ada Lovelace wechseln/ })).not.toBeInTheDocument();
            expect(mocks.changeTenant).not.toHaveBeenCalled();
        });

        it('does not carry the topics of the old Träger along', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            const dialog = await reviewMoveTo(user);

            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));

            // Mitte offers two topics, none of them picked: the old "Sucht" must not come with the move.
            await waitFor(() => expect(mocks.changeTenant).toHaveBeenCalledTimes(1));
            expect(mocks.changeTenant.mock.calls[0][1].topicIds).toEqual([]);
        });

        it('reports how many open cases the server left behind, then returns to the list', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            const dialog = await reviewMoveTo(user);

            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));

            const done = await screen.findByRole('dialog', { name: /Träger gewechselt/ });
            expect(done).toHaveTextContent('3 offene Fälle bleiben beim bisherigen Träger „Caritas Augsburg“.');
            expect(mocks.navigate).not.toHaveBeenCalled();
            await user.click(within(done).getByRole('button', { name: 'Fertig' }));
            expect(mocks.navigate).toHaveBeenCalledWith('/admin/users/consultants');
        });

        it('keeps the edit when the server refuses: says why, and the choices are still there', async () => {
            editAs('platform');
            mocks.changeTenant.mockRejectedValue(new ChangeConsultantTenantError('LAST_COUNSELLOR_OF_CENTRE'));
            const user = setup();
            renderForm();
            const dialog = await reviewMoveTo(user);

            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));

            // The refusal is announced in the dialog and also raised as a pop-up on the snackbar channel.
            await waitFor(() =>
                expect(within(dialog).getByRole('alert')).toHaveTextContent(
                    'Letzte Beratungsperson einer aktiven Stelle.',
                ),
            );
            expect(
                await within(await screen.findByTestId('snackbar-host')).findByText(/Letzte Beratungsperson/),
            ).toBeVisible();
            expect(mocks.navigate).not.toHaveBeenCalled();
            await user.click(within(dialog).getByRole('button', { name: 'Zurück zum Bearbeiten' }));
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(screen.getByLabelText('Trägerzuordnung *')).toHaveValue('Diakonie Nord');
            expect(screen.getByRole('button', { name: '30159 Mitte Hannover' })).toBeInTheDocument();
        });

        it('can be retried after a refusal that may pass on the next try', async () => {
            editAs('platform');
            mocks.changeTenant.mockRejectedValueOnce(new ChangeConsultantTenantError('IDENTITY_PROVIDER_UNAVAILABLE'));
            const user = setup();
            renderForm();
            const dialog = await reviewMoveTo(user);
            await user.click(within(dialog).getByRole('button', { name: 'Träger wechseln' }));
            // The refusal text itself, not just an alert region: the region exists before any text does.
            await waitFor(() =>
                expect(within(dialog).getByRole('alert')).toHaveTextContent('Anmeldedienst lehnt ab, nichts geändert.'),
            );

            await user.click(within(dialog).getByRole('button', { name: 'Erneut versuchen' }));

            expect(await screen.findByRole('dialog', { name: /Träger gewechselt/ })).toBeInTheDocument();
            expect(mocks.changeTenant).toHaveBeenCalledTimes(2);
        });

        it('saves the form the usual way when the Träger was not changed', async () => {
            editAs('platform');
            const user = setup();
            renderForm();
            await unlock(user);

            await user.click(pageButton('Speichern'));

            await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
            expect(mocks.changeTenant).not.toHaveBeenCalled();
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
    });
});

describe('a photo chosen while creating a counsellor', () => {
    const png = () => new File(['photo'], 'portrait.png', { type: 'image/png' });

    beforeEach(() => {
        mocks.uploadConsultantPicture.mockReset();
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
    });

    const createWithPhoto = async () => {
        const user = userEvent.setup();
        renderForm();
        await user.upload(screen.getByTestId('consultant-picture-input'), png());
        await fillMandatoryFields();
        await submit(user);
        return user;
    };

    it('stores the photo on the new account, then returns to the list', async () => {
        mocks.uploadConsultantPicture.mockResolvedValue(new Response(null, { status: 204 }));
        await createWithPhoto();

        await mocks.mutationOptions?.onSuccess?.({ id: 'new-7' });

        expect(mocks.uploadConsultantPicture).toHaveBeenCalledWith('new-7', expect.any(File));
        expect(mocks.navigate).toHaveBeenCalledWith('/admin/users/consultants');
    });

    it('keeps the new account and opens it when the virus check is unavailable (503)', async () => {
        const warning = vi.spyOn(message, 'warning');
        mocks.uploadConsultantPicture.mockRejectedValue(
            new Response(JSON.stringify({ reason: 'PICTURE_SCAN_UNAVAILABLE' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        await createWithPhoto();

        await mocks.mutationOptions?.onSuccess?.({ id: 'new-7' });

        expect(warning).toHaveBeenCalledWith(
            expect.objectContaining({ content: 'message.counselor.picture.partialCreateScanUnavailable' }),
        );
        // The account is not created again: the admin lands on it to add the photo later.
        expect(mocks.mutate).toHaveBeenCalledTimes(1);
        expect(mocks.navigate).toHaveBeenCalledWith('/admin/users/consultants/new-7');
        expect(mocks.navigate).not.toHaveBeenCalledWith('/admin/users/consultants');
    });

    it('sends no photo request when none was chosen', async () => {
        const user = userEvent.setup();
        renderForm();
        await fillMandatoryFields();
        await submit(user);

        await mocks.mutationOptions?.onSuccess?.({ id: 'new-7' });

        expect(mocks.uploadConsultantPicture).not.toHaveBeenCalled();
        expect(mocks.navigate).toHaveBeenCalledWith('/admin/users/consultants');
    });
});
