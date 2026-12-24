import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { X_REASON } from '../../../../../api/fetchData';
import { clearSessionTokens, setSessionTokens } from '../../../../../api/auth/tokenSessionStore';
import { SnackbarHost } from '../../../../../components/Snackbar';
import i18n from '../../../../../i18n';
import type { ConsultantDeletionPreview, ConsultantDeletionRequest } from '../../../../../types/ConsultantDeletion';
import { deletionPreviewFixture, nobodyEligible, teamChatFixture } from './fixtures';
import { DeleteUserModal } from './index';

const NOW = '*/service/useradmin/consultants/:id/deletion';
const DELAYED = '*/service/useradmin/consultants/:id';

const immediate = vi.fn<(request: ConsultantDeletionRequest) => void>();
const delayed = vi.fn<(url: string) => void>();

const refuse = (reason: string, status = 409) =>
    HttpResponse.json({ reason }, { status, headers: { 'X-Reason': reason } });

const server = setupServer();
/** The preview, the immediate deletion and the former DELETE of one UserService. */
const serve = (
    preview: ConsultantDeletionPreview,
    answer: () => Response = () => new HttpResponse(null, { status: 204 }),
) =>
    server.use(
        http.get(NOW, () => HttpResponse.json(preview)),
        http.post(NOW, async ({ request }) => {
            immediate((await request.json()) as ConsultantDeletionRequest);
            return answer();
        }),
        http.delete(DELAYED, ({ request }) => {
            delayed(new URL(request.url).search);
            return new HttpResponse(null, { status: 200 });
        }),
    );

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
afterEach(() => {
    server.resetHandlers();
    clearSessionTokens();
});
beforeEach(async () => {
    immediate.mockReset();
    delayed.mockReset();
    setSessionTokens(`header.${btoa(JSON.stringify({ realm_access: { roles: ['agency-admin'] } }))}.signature`, null);
    await i18n.changeLanguage('de');
});

const open = (typeOfUser: 'consultants' | 'admins' = 'consultants', immediateDeletion?: boolean) => {
    const onClose = vi.fn();
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <SnackbarHost />
            <DeleteUserModal
                typeOfUser={typeOfUser}
                deleteUserId="consultant-1"
                immediateDeletion={immediateDeletion}
                onClose={onClose}
            />
        </QueryClientProvider>,
    );
    return { onClose, user: userEvent.setup() };
};

const button = (name: string) => screen.getByRole('button', { name });
const circle = async (topic: string) => within(await screen.findByRole('group', { name: topic }));
const choose = async (topic: string, option: string) => {
    fireEvent.mouseDown((await circle(topic)).getByRole('combobox'));
    const listed = await screen.findAllByText(option);
    fireEvent.click(listed[listed.length - 1]);
};

const GRIEF = 'Trauergruppe am Montag';
const RELATIVES = 'Angehörige psychisch Erkrankter';
const TEAM = teamChatFixture.topic;

describe('deleting a counsellor at once', () => {
    it('says that the deletion is immediate and final, without asking about circles there are none of', async () => {
        serve(deletionPreviewFixture({ circles: [] }));
        const { onClose, user } = open();
        expect(await screen.findByText(/Das Konto wird sofort gelöscht/)).toBeVisible();
        expect(screen.queryByText(/48 Stunden/)).toBeNull();
        expect(screen.queryByText(/leitet noch Gesprächskreise/)).toBeNull();

        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [],
        });
        expect(delayed).not.toHaveBeenCalled();
    });

    it('warns about every circle and proposes a colleague for each', async () => {
        serve(deletionPreviewFixture());
        const { onClose, user } = open();
        expect(await screen.findByText(/leitet noch Gesprächskreise/)).toBeVisible();
        expect((await circle(GRIEF)).getByText('Anna Beispiel')).toBeVisible();
        expect((await circle(GRIEF)).getByText(/Nächster Termin: 28\. Dezember 2026/)).toBeVisible();
        expect((await circle(RELATIVES)).getByText('Kein weiterer Termin')).toBeVisible();

        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [
                { circleId: 11, action: 'TAKE_OVER', newOwnerId: 'anna' },
                { circleId: 12, action: 'TAKE_OVER', newOwnerId: 'ben' },
            ],
        });
    });

    it('lets the admin pick someone else for one circle and delete the other deliberately', async () => {
        serve(deletionPreviewFixture());
        const { onClose, user } = open();
        await choose(GRIEF, 'Ben Muster');
        await choose(RELATIVES, 'Niemand – Kreis mit dem Konto löschen');
        expect((await circle(RELATIVES)).getByText(/Nachrichten werden endgültig gelöscht/)).toBeVisible();

        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [
                { circleId: 11, action: 'TAKE_OVER', newOwnerId: 'ben' },
                { circleId: 12, action: 'DELETE' },
            ],
        });
    });

    it('deletes no circle by default when nobody can take it over', async () => {
        serve(nobodyEligible(deletionPreviewFixture()));
        const { user } = open();
        expect((await circle(GRIEF)).getByText(/kann ihn niemand aus der Beratungsstelle übernehmen/)).toBeVisible();
        expect(button('Löschen')).toBeDisabled();

        await choose(GRIEF, 'Niemand – Kreis mit dem Konto löschen');
        expect(button('Löschen')).toBeDisabled();
        await choose(RELATIVES, 'Niemand – Kreis mit dem Konto löschen');
        await user.click(button('Löschen'));
        await waitFor(() =>
            expect(immediate).toHaveBeenCalledWith({
                forceDeleteSessions: false,
                rule: 'TAKEOVER_PROPOSED',
                circles: [
                    { circleId: 11, action: 'DELETE' },
                    { circleId: 12, action: 'DELETE' },
                ],
            }),
        );
    });

    it('offers no deletion of a circle where the platform requires a takeover', async () => {
        serve(deletionPreviewFixture({ rule: 'TAKEOVER_REQUIRED' }));
        open();
        fireEvent.mouseDown((await circle(GRIEF)).getByRole('combobox'));
        expect(await screen.findByText('Ben Muster', { selector: '.ant-select-item-option-content' })).toBeVisible();
        expect(screen.queryByText(/Kreis mit dem Konto löschen/)).toBeNull();
        expect(button('Löschen')).toBeEnabled();
    });

    it('blocks the deletion and names the way out when a takeover is required and nobody is eligible', async () => {
        serve(nobodyEligible(deletionPreviewFixture({ rule: 'TAKEOVER_REQUIRED' })));
        open();
        expect(await screen.findByText(/Nehmen Sie zuerst eine beratende Person/)).toBeVisible();
        expect(button('Löschen')).toBeDisabled();
    });

    it('still warns and lists the circles where the platform always deletes them', async () => {
        serve(deletionPreviewFixture({ rule: 'ALWAYS_DELETE' }));
        const { user } = open();
        expect(await screen.findByText(/werden sie mit dem Konto gelöscht/)).toBeVisible();
        expect((await circle(GRIEF)).queryByRole('combobox')).toBeNull();

        await user.click(button('Löschen'));
        await waitFor(() =>
            expect(immediate).toHaveBeenCalledWith({
                forceDeleteSessions: false,
                rule: 'ALWAYS_DELETE',
                circles: [
                    { circleId: 11, action: 'DELETE' },
                    { circleId: 12, action: 'DELETE' },
                ],
            }),
        );
    });

    it('names an internal group chat and hands it to the chosen colleague', async () => {
        serve(deletionPreviewFixture({ circles: [teamChatFixture] }));
        const { onClose, user } = open();
        const chat = await circle(TEAM);
        expect(chat.getByText('Interner Gruppenchat')).toBeVisible();
        expect(chat.queryByText(/Termin/)).toBeNull();
        expect(chat.getByText('Ben Muster')).toBeVisible();

        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [{ circleId: 13, action: 'TAKE_OVER', newOwnerId: 'ben' }],
        });
    });

    it('says that an internal group chat deleted deliberately is gone for everyone', async () => {
        serve(deletionPreviewFixture({ circles: [teamChatFixture] }));
        const { user } = open();
        await choose(TEAM, 'Niemand – Gruppenchat mit dem Konto löschen');
        expect((await circle(TEAM)).getByText(/für alle endgültig gelöscht/)).toBeVisible();

        await user.click(button('Löschen'));
        await waitFor(() =>
            expect(immediate).toHaveBeenCalledWith({
                forceDeleteSessions: false,
                rule: 'TAKEOVER_PROPOSED',
                circles: [{ circleId: 13, action: 'DELETE' }],
            }),
        );
    });

    it.each([
        ['de', /fehlt ein gültiger Auftragsverarbeitungsvertrag \(AVV\)/, 'Löschen'],
        ['de@informal', /Lass zuerst den AVV unterschreiben/, 'Löschen'],
        ['en', /has no valid data processing agreement \(DPA\)/, 'Delete'],
        ['fr', /n’a pas de contrat de sous-traitance des données \(DPA\) valide/, 'Supprimer'],
        ['ru', /нет действующего договора об обработке данных \(DPA\)/, 'Удалить'],
        ['tr', /geçerli bir veri işleme sözleşmesi \(DPA\) yok/, 'Sil'],
        ['ti', /ቅኑዕ ውዕል ምስራሕ ዳታ \(DPA\) የብሉን/, 'ደምስስ'],
    ])('explains in %s that a centre without a valid contract cannot take over', async (language, text, label) => {
        await i18n.changeLanguage(language);
        serve(deletionPreviewFixture(), () => refuse(X_REASON.DPA_NEW_COUNSELLING_NOT_ALLOWED, 403));
        const { onClose, user } = open();
        await circle(GRIEF);
        await user.click(button(label));
        expect(await screen.findByText(text)).toBeVisible();
        expect(onClose).not.toHaveBeenCalled();
        await waitFor(() => expect(button(label)).toBeEnabled());
    });

    it('drops the contract message once somebody else is chosen', async () => {
        serve(deletionPreviewFixture(), () => refuse(X_REASON.DPA_NEW_COUNSELLING_NOT_ALLOWED, 403));
        const { user } = open();
        await circle(GRIEF);
        await user.click(button('Löschen'));
        await screen.findByText(/\(AVV\)/);
        await waitFor(() => expect(button('Löschen')).toBeEnabled());
        await choose(GRIEF, 'Ben Muster');
        expect(screen.queryByText(/\(AVV\)/)).toBeNull();
    });

    it('says how long the locked account stays because of archived circles', async () => {
        serve(deletionPreviewFixture({ circles: [], archivedCircles: 2, archivedUntil: '2027-01-06T10:00:00' }));
        open();
        expect(await screen.findByText(/2 archivierte Gesprächskreise .* 6\. Januar 2027/)).toBeVisible();
        expect(screen.getByText(/Das Konto wird sofort gesperrt/)).toBeVisible();
        expect(screen.queryByText(/wenige Minuten später/)).toBeNull();
    });

    it('asks again, with what applies now, when the setting changed while it was open', async () => {
        let current = deletionPreviewFixture({ rule: 'ALWAYS_DELETE' });
        server.use(
            http.get(NOW, () => HttpResponse.json(current)),
            http.post(NOW, async ({ request }) => {
                const sent = (await request.json()) as ConsultantDeletionRequest;
                immediate(sent);
                return sent.rule === current.rule
                    ? new HttpResponse(null, { status: 204 })
                    : refuse(X_REASON.CIRCLE_DECISION_REQUIRED);
            }),
        );
        const { onClose, user } = open();
        await screen.findByText(/werden sie mit dem Konto gelöscht/);
        current = deletionPreviewFixture({ rule: 'TAKEOVER_PROPOSED' });

        await user.click(button('Löschen'));
        expect(await screen.findByText(/oder die Einstellung haben sich geändert/)).toBeVisible();
        expect(await (await circle(GRIEF)).findByText('Anna Beispiel')).toBeVisible();
        expect(onClose).not.toHaveBeenCalled();
        expect(immediate).toHaveBeenCalledTimes(1);

        await waitFor(() => expect(button('Löschen')).toBeEnabled());
        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenLastCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [
                { circleId: 11, action: 'TAKE_OVER', newOwnerId: 'anna' },
                { circleId: 12, action: 'TAKE_OVER', newOwnerId: 'ben' },
            ],
        });
    });

    it('shows the circles anew, and keeps what is still valid, when they changed meanwhile', async () => {
        let current = deletionPreviewFixture();
        const [grief, relatives] = current.circles;
        server.use(
            http.get(NOW, () => HttpResponse.json(current)),
            http.post(NOW, async ({ request }) => {
                immediate((await request.json()) as ConsultantDeletionRequest);
                return immediate.mock.calls.length === 1
                    ? refuse(X_REASON.CIRCLE_NEW_OWNER_NOT_ELIGIBLE)
                    : new HttpResponse(null, { status: 204 });
            }),
        );
        const { onClose, user } = open();
        await choose(RELATIVES, 'Niemand – Kreis mit dem Konto löschen');
        current = {
            ...current,
            circles: [{ ...grief, proposedNewOwnerId: 'ben', newOwners: grief.newOwners.slice(1) }, relatives],
        };
        await user.click(button('Löschen'));
        expect(await screen.findByText(/kann den Gesprächskreis oder Gruppenchat nicht mehr übernehmen/)).toBeVisible();
        expect(await (await circle(GRIEF)).findByText('Ben Muster')).toBeVisible();
        expect(onClose).not.toHaveBeenCalled();

        await waitFor(() => expect(button('Löschen')).toBeEnabled());
        await user.click(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenLastCalledWith({
            forceDeleteSessions: false,
            rule: 'TAKEOVER_PROPOSED',
            circles: [
                { circleId: 11, action: 'TAKE_OVER', newOwnerId: 'ben' },
                { circleId: 12, action: 'DELETE' },
            ],
        });
    });

    it('asks before it deletes someone with active consultations, and then sends the force flag', async () => {
        serve(deletionPreviewFixture({ circles: [] }), () =>
            immediate.mock.calls.length === 1
                ? refuse(X_REASON.CONSULTANT_HAS_ACTIVE_OR_ARCHIVE_SESSIONS, 400)
                : new HttpResponse(null, { status: 204 }),
        );
        const { onClose, user } = open();
        await screen.findByText(/Das Konto wird sofort gelöscht/);
        await user.click(button('Löschen'));
        const force = await screen.findByRole('button', { name: 'Löschen erzwingen' });
        expect(force).toBeDisabled();
        await user.click(screen.getByRole('checkbox'));
        await user.click(force);
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenLastCalledWith({
            forceDeleteSessions: true,
            rule: 'TAKEOVER_PROPOSED',
            circles: [],
        });
    });

    it('offers no deletion for the last counsellor of an active counselling centre', async () => {
        serve(deletionPreviewFixture({ circles: [] }), () =>
            refuse(X_REASON.CONSULTANT_IS_THE_LAST_OF_AGENCY_AND_AGENCY_IS_STILL_ACTIVE, 400),
        );
        const { user } = open();
        await screen.findByText(/Das Konto wird sofort gelöscht/);
        await user.click(button('Löschen'));
        expect(await screen.findByText(/kann nicht gelöscht werden/)).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Löschen' })).toBeNull();
    });

    it('keeps the dialog open and says so when the chat server refused the handover', async () => {
        serve(deletionPreviewFixture(), () => refuse(X_REASON.CIRCLE_TAKEOVER_FAILED, 502));
        const { onClose, user } = open();
        await circle(GRIEF);
        await user.click(button('Löschen'));
        expect(await screen.findByText(/konnte nicht übergeben werden/)).toBeVisible();
        expect(onClose).not.toHaveBeenCalled();
        await waitFor(() => expect(button('Löschen')).toBeEnabled());
    });

    it('cannot be closed while the deletion runs, because closing would not stop it', async () => {
        const answer = Promise.withResolvers<void>();
        serve(deletionPreviewFixture({ circles: [] }));
        server.use(
            http.post(NOW, async () => {
                await answer.promise;
                return new HttpResponse(null, { status: 204 });
            }),
        );
        const { onClose, user } = open();
        await screen.findByText(/Das Konto wird sofort gelöscht/);
        await user.click(button('Löschen'));

        await waitFor(() => expect(button('ABBRECHEN')).toBeDisabled());
        await user.click(button('ABBRECHEN'));
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', keyCode: 27 });
        fireEvent.click(document.querySelector('.ant-modal-wrap') as Element);
        expect(onClose).not.toHaveBeenCalled();

        answer.resolve();
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(await screen.findByText('Berater wurde gelöscht.')).toBeVisible();
    });

    it('says that the account may be gone when no answer comes back, and looks again', async () => {
        const read = vi.fn();
        server.use(
            http.get(NOW, () => {
                read();
                return HttpResponse.json(deletionPreviewFixture({ circles: [] }));
            }),
            http.post(NOW, () => HttpResponse.error()),
        );
        const { onClose, user } = open();
        await screen.findByText(/Das Konto wird sofort gelöscht/);
        await user.click(button('Löschen'));

        expect(await screen.findByText(/Das Konto kann trotzdem schon gelöscht sein/)).toBeVisible();
        await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
        expect(button('ABBRECHEN')).toBeEnabled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it.each([403, 404])(
        'never promises 48 hours when a server with the deletion at once answers %s',
        async (status) => {
            server.use(http.get(NOW, () => new HttpResponse(null, { status })));
            open('consultants', true);
            expect(await screen.findByRole('button', { name: 'Erneut laden' })).toBeVisible();
            expect(screen.queryByText(/48 Stunden/)).toBeNull();
            expect(button('Löschen')).toBeDisabled();
        },
    );

    it('sends one request for a double click', async () => {
        serve(deletionPreviewFixture({ circles: [] }));
        const { onClose, user } = open();
        await screen.findByText(/Das Konto wird sofort gelöscht/);
        await user.dblClick(button('Löschen'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(immediate).toHaveBeenCalledTimes(1);
    });
});

describe('before the circles are known', () => {
    it('deletes nothing while they load', async () => {
        server.use(http.get(NOW, () => delay('infinite')));
        open();
        expect(await screen.findByText(/Gesprächskreise und Gruppenchats werden geprüft/)).toBeVisible();
        expect(button('Löschen')).toBeDisabled();
    });

    it('deletes nothing when they cannot be loaded, and loads them again on request', async () => {
        server.use(http.get(NOW, () => new HttpResponse(null, { status: 500 })));
        const { user } = open();
        expect(await screen.findByText(/Ohne diese Prüfung wird nichts gelöscht/)).toBeVisible();
        expect(button('Löschen')).toBeDisabled();

        serve(deletionPreviewFixture());
        await user.click(button('Erneut laden'));
        await circle(GRIEF);
        expect(button('Löschen')).toBeEnabled();
    });
});

describe('the deletion with a waiting period', () => {
    it.each([403, 404, 405])(
        'stays in place, with its 48 hours, for a UserService that answers the preview with %i',
        async (status) => {
            serve(deletionPreviewFixture());
            server.use(http.get(NOW, () => new HttpResponse(null, { status })));
            const { onClose, user } = open();
            expect(await screen.findByText(/48 Stunden/)).toBeVisible();
            await user.click(button('Löschen'));
            await waitFor(() => expect(onClose).toHaveBeenCalled());
            expect(delayed).toHaveBeenCalledWith('?forceDeleteSessions=false');
            expect(immediate).not.toHaveBeenCalled();
        },
    );

    it('offers a force delete when CORS hides X-Reason but the JSON body reports active sessions', async () => {
        server.use(
            http.get(NOW, () => new HttpResponse(null, { status: 404 })),
            http.delete(DELAYED, () =>
                HttpResponse.json({ reason: X_REASON.CONSULTANT_HAS_ACTIVE_OR_ARCHIVE_SESSIONS }, { status: 400 }),
            ),
        );
        const { user } = open();
        await screen.findByText(/48 Stunden/);
        await user.click(button('Löschen'));
        const force = await screen.findByRole('button', { name: 'Löschen erzwingen' });
        expect(force).toBeDisabled();
        await user.click(screen.getByRole('checkbox'));
        expect(force).toBeEnabled();
    });

    it('applies to admins, who lead no circles', async () => {
        open('admins');
        expect(await screen.findByText(/48 Stunden/)).toBeVisible();
    });
});
