import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook subpath export
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import {
    addStep,
    exampleInfoPanel,
    exampleSurveySteps,
    removeStep,
    shippedJourneys,
    standardJourney,
    updateStep,
    type Journey,
    type RegistrationEntry,
} from './journey';
import { JourneysSettings } from './index';
import { fakeSuggester, fakeTranslator } from './journeyFakes';
import { TranslationApiError } from '../../api/tenant/translation';
import { httpJourneyStore } from '../../api/journeys/journeys';

/** Synthetic topics, as a Caritas install ships them. */
const topics = [
    { id: 1, name: 'Schwangerschaft' },
    { id: 2, name: 'Sucht' },
    { id: 3, name: 'U25 – Suizidprävention' },
    { id: 4, name: 'Schulden' },
    { id: 5, name: 'Erziehung' },
    { id: 6, name: 'Pflege' },
];

const [standardMail, ...otherTypes] = shippedJourneys(topics);

/** Journey #1: what registration does today, for every topic but U25. */
const standard: Journey = {
    ...standardMail,
    id: 'standard',
    routes: { registration: [1, 2, 4, 5, 6], links: [] },
};

/** Journey #2: a long debt flow for special cases, reached by its own link only. */
let debt: Journey = { ...standardJourney('AGENCY_COUNSELLING', 'debt', 2), name: 'Schulden ausführlich' };
debt = addStep(debt, 'departure', { kind: 'question' }, 'debt-situation');
debt = updateStep(debt, 'departure', 'debt-situation', {
    title: { de: 'Ihre Situation', en: 'Your situation' },
    profile: {
        about: 'Fragt, bei wie vielen Stellen Schulden bestehen und was gerade drängt.',
        goal: 'Dringlichkeit klären, bevor die erste Antwort geschrieben wird',
        author: 'Schuldnerberatung Köln-Mitte',
        audiences: ['adults'],
        keywords: {
            de: ['Schulden', 'Pfändung', 'Gläubiger', 'Mahnung'],
            en: ['debt', 'seizure', 'creditor'],
            tr: ['borç'],
        },
    },
    questions: [
        {
            id: 'creditors',
            type: 'single',
            display: 'dropdown',
            required: true,
            label: { de: 'Bei wie vielen Stellen haben Sie Schulden?', en: 'How many creditors do you have?' },
            options: [
                { id: 'one', label: { de: 'Bei einer', en: 'One' } },
                { id: 'few', label: { de: 'Bei zwei bis fünf', en: 'Two to five' } },
                { id: 'many', label: { de: 'Bei mehr als fünf', en: 'More than five' } },
            ],
            version: 1,
        },
        {
            id: 'urgent',
            type: 'multi',
            required: false,
            label: { de: 'Was drängt gerade?', en: 'What is urgent right now?' },
            options: [
                { id: 'rent', label: { de: 'Miete', en: 'Rent' } },
                { id: 'energy', label: { de: 'Strom oder Gas', en: 'Electricity or gas' } },
                { id: 'seizure', label: { de: 'Pfändung', en: 'Seizure' } },
            ],
            other: true,
            version: 1,
        },
    ],
});
// On board: its own info panel after the centre's greeting. Arrival: its own survey.
debt = {
    ...debt,
    phases: {
        ...debt.phases,
        flight: [...debt.phases.flight.slice(0, 2), exampleInfoPanel('debt'), ...debt.phases.flight.slice(2)],
        arrival: exampleSurveySteps('debt'),
    },
    routes: { registration: [], links: [{ id: 'debt-link', name: 'Schulden lang', topicIds: [4] }] },
};

/** Journey #3: U25 asks the age and no postcode; reached by the registration and by its own link. */
let u25: Journey = { ...standardJourney('AGENCY_COUNSELLING', 'u25', 3), name: 'U25' };
u25 = removeStep(u25, 'departure', 'u25:postcode');
u25 = addStep(u25, 'departure', { kind: 'addon', addon: 'age' }, 'u25-age', 'u25:topic');
// U25 in the registration AND behind its own link: one journey, two routes (Frank, 2026-11-18).
u25 = { ...u25, routes: { registration: [3], links: [{ id: 'u25-link', name: 'U25', topicIds: [3] }] } };

const liveChat: Journey = {
    ...otherTypes[0],
    routes: { registration: [], links: [{ id: 'live-link', name: 'Live-Chat Sucht', topicIds: [2] }] },
};

const journeys: Journey[] = [standard, debt, u25, liveChat, otherTypes[1], otherTypes[2]];

const ENTRY_URL = '*/service/useradmin/journeys/registration-entry';

/** The platform's registration entry as UserService answers it (ADR-040); none stored by default. */
const entryHandlers = (entry?: RegistrationEntry) => [
    http.get(ENTRY_URL, () =>
        HttpResponse.json(entry ? { version: 1, entry } : { version: 0, entry: { topicSelection: 'single' } }),
    ),
    http.put(ENTRY_URL, async ({ request }) => {
        const body = (await request.json()) as { version: number; entry: RegistrationEntry };
        return HttpResponse.json({ version: body.version + 1, entry: body.entry });
    }),
];

const meta = {
    title: 'Settings/Einstellungen/Reisen',
    id: 'settings-journeys',
    component: JourneysSettings,
    parameters: { layout: 'padded', msw: { handlers: entryHandlers() } },
    args: { topics, journeys, translator: fakeTranslator, suggester: fakeSuggester, canEditAppearance: true },
} satisfies Meta<typeof JourneysSettings>;
export default meta;
type Story = StoryObj<typeof meta>;

const mail = (open: Record<string, unknown> = {}) => ({ type: 'AGENCY_COUNSELLING' as const, ...open });

const stepOrder = (body: ReturnType<typeof within>) =>
    within(body.getByRole('list', { name: /Schritte der Phase/ }))
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('data-testid'));

/** Drags one step card onto the upper or lower half of another, as the browser's drag and drop does. */
const dragStep = async (from: HTMLElement, onto: HTMLElement, side: 'before' | 'after') => {
    const dataTransfer = new DataTransfer();
    // React renders between the events, as between real pointer moves.
    const tick = () =>
        new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
    from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    await tick();
    // Measured after dragstart: the drag re-renders the list, and the target may have moved (CI viewport).
    const box = onto.getBoundingClientRect();
    const clientY = box.top + box.height * (side === 'before' ? 0.25 : 0.75);
    onto.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, clientY }));
    await tick();
    onto.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer, clientY }));
    await tick();
    from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer }));
};

/** The Journeys section: one tile per conversation type with its journeys and destinations. */
export const Tiles: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const entry = await canvas.findByTestId('journeys-entry-AGENCY_COUNSELLING');
        await expect(entry).toHaveTextContent('3 Reisen');
        await expect(entry).toHaveTextContent('6 Themen');
    },
};

/** A fresh installation: one shipped journey per conversation type, every topic in the registration. */
export const FreshInstallation: Story = {
    args: { journeys: undefined, initiallyOpen: mail() },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-standard-AGENCY_COUNSELLING-destinations')).toHaveTextContent(
            '/registrierung6 Themen',
        );
    },
};

/** Mailberatung: three journeys, each with departure, flight, arrival and its destinations. */
export const JourneysOfMailberatung: Story = {
    args: { initiallyOpen: mail() },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-standard-departure')).toHaveTextContent('6 Schritte');
        await expect(body.getByTestId('journey-u25-destinations')).toHaveTextContent('1 Link');
    },
};

/** Departure of the standard journey: topic, postcode, the two must steps, e-mail. */
export const Departure: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        // "Choose a topic" opens the check-in (ADR-040 T1): a lock, and no plus line before it.
        const topic = await body.findByTestId('journey-step-topic');
        await expect(within(topic).getByRole('img', { name: /Anfang des Check-ins/ })).toBeInTheDocument();
        await expect(body.queryByRole('button', { name: 'Schritt am Anfang einfügen' })).not.toBeInTheDocument();
        const consent = await body.findByTestId('journey-step-consent');
        // A must step has a lock instead of the drag handle.
        await expect(within(consent).getByRole('img', { name: /Pflichtschritt/ })).toBeInTheDocument();
        await expect(
            within(body.getByTestId('journey-step-postcode')).getByRole('button', { name: /verschieben/ }),
        ).toBeInTheDocument();
    },
};

/**
 * A step moved with the keyboard: the e-mail goes up within the account page, the must steps stay
 * where they are, and the e-mail never leaves the page (ADR-040 A1).
 */
export const StepMovedWithKeyboard: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const email = await body.findByTestId('journey-step-email');
        within(email)
            .getByRole('button', { name: /verschieben/ })
            .focus();
        await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
        await expect(stepOrder(body)).toEqual([
            'journey-step-topic',
            'journey-step-postcode',
            'journey-step-agency',
            'journey-step-email',
            'journey-step-username',
            'journey-step-consent',
        ]);
        await expect(await body.findByTestId('journey-move-refused')).toHaveTextContent(
            'stehen immer zusammen am Ende des Check-ins',
        );
    },
};

/** User name, consent and e-mail form the account page, the last screen; nothing goes below it. */
export const AccountPageLast: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await body.findByRole('list', { name: /Schritte der Phase/ });
        // The debt journey was stored with its question after the e-mail: it opens above the page.
        await expect(stepOrder(body)).toEqual([
            'journey-step-topic',
            'journey-step-postcode',
            'journey-step-agency',
            'journey-step-debt-situation',
            'journey-step-username',
            'journey-step-consent',
            'journey-step-email',
        ]);
        await expect(body.getByTestId('journey-step-username')).toHaveTextContent(/Schritt 5\W+Registrierung/);
        await expect(body.getByTestId('journey-step-email')).toHaveTextContent(/Schritt 5\W+gleicher Bildschirm/);
        await expect(body.getByTestId('journey-account-page-hint')).toBeInTheDocument();
        await expect(
            within(body.getByTestId('journey-step-consent')).queryByRole('button', { name: /einfügen/ }),
        ).not.toBeInTheDocument();

        await dragStep(body.getByTestId('journey-step-postcode'), body.getByTestId('journey-step-email'), 'after');
        await waitFor(() =>
            expect(stepOrder(body)).toEqual([
                'journey-step-topic',
                'journey-step-agency',
                'journey-step-debt-situation',
                'journey-step-postcode',
                'journey-step-username',
                'journey-step-consent',
                'journey-step-email',
            ]),
        );
    },
};

/** The postcode is one step among others (ADR-040 decision 9): it moves alone, also below the centre. */
export const PostcodeMovesAlone: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        // The dialog's list first: a cold start renders the step cards a moment later.
        await body.findByRole('list', { name: /Schritte der Phase/ });
        const postcode = await body.findByTestId('journey-step-postcode');
        within(postcode)
            .getByRole('button', { name: /verschieben/ })
            .focus();
        await userEvent.keyboard('{ArrowDown}');
        await expect(stepOrder(body)).toEqual([
            'journey-step-topic',
            'journey-step-agency',
            'journey-step-postcode',
            'journey-step-username',
            'journey-step-consent',
            'journey-step-email',
        ]);
        await expect(await body.findByText('Postleitzahl ist jetzt Schritt 3 von 6.')).toBeInTheDocument();
    },
};

/** A move that breaks a rule of the journey is refused with a short, visible reason, not silently. */
export const RefusedMoveIsExplained: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await body.findByRole('list', { name: /Schritte der Phase/ });
        const before = stepOrder(body);
        // The postcode right below the topic cannot go above it: the topic opens the check-in.
        within(await body.findByTestId('journey-step-postcode'))
            .getByRole('button', { name: /verschieben/ })
            .focus();
        await userEvent.keyboard('{ArrowUp}');
        await expect(await body.findByTestId('journey-move-refused')).toHaveTextContent(
            '„Thema wählen“ ist immer der erste Schritt des Check-ins',
        );
        await expect(stepOrder(body)).toEqual(before);

        // The centre dropped below the account page: nothing goes below it.
        await dragStep(body.getByTestId('journey-step-agency'), body.getByTestId('journey-step-consent'), 'after');
        await waitFor(() =>
            expect(
                body
                    .getAllByTestId('journey-move-refused')
                    .some((refused) => refused.textContent?.includes('„Beratungsstelle wählen“ kann dort nicht hin')),
            ).toBe(true),
        );
        await expect(stepOrder(body)).toEqual(before);
    },
};

/** A check-in step shown only for some answers (ADR-040 decision 2): the section and the card badge. */
export const StepWithCondition: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('journey-step-dialog');
        const section = within(dialog).getByTestId('journey-step-condition');
        await userEvent.click(within(section).getByRole('button', { name: 'Bedingung hinzufügen' }));
        await expect(within(section).getByTestId('journey-condition-rule')).toBeInTheDocument();
        // A rule without values cannot be applied yet.
        await expect(within(dialog).getByRole('button', { name: 'Übernehmen' })).toBeDisabled();
        // Each question says what its answer is used for.
        await expect(within(dialog).getByTestId('question-creditors-use')).toHaveTextContent('An die Beratung');
    },
};

/** A question asked only for some answers (ADR-040 Q1): its condition reads the question above it. */
export const QuestionWithCondition: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('journey-step-dialog');
        const urgent = within(dialog).getByTestId('question-urgent');
        await expect(within(urgent).getByRole('button', { name: 'Frage 2 nach oben' })).toBeEnabled();
        await userEvent.click(
            within(within(urgent).getByTestId('question-urgent-condition')).getByRole('button', {
                name: 'Bedingung hinzufügen',
            }),
        );
        await expect(within(urgent).getByTestId('question-urgent-condition-badge')).toBeInTheDocument();
        // The rule reads the question above; above it, the question could no longer read it.
        await expect(within(urgent).getByTestId('question-urgent-condition-rules')).toHaveTextContent(
            'Bei wie vielen Stellen haben Sie Schulden?',
        );
        await expect(within(urgent).getByRole('button', { name: 'Frage 2 nach oben' })).toBeDisabled();
        await expect(within(dialog).getByRole('button', { name: 'Übernehmen' })).toBeDisabled();

        await userEvent.click(within(urgent).getByRole('button', { name: 'Bedingung entfernen' }));
        await expect(within(urgent).queryByTestId('question-urgent-condition-badge')).not.toBeInTheDocument();
        await expect(within(dialog).getByRole('button', { name: 'Übernehmen' })).toBeEnabled();
    },
};

/** "Nach der Registrierung" (ADR-040 C): the boarding tile between check-in and on board, and its dialog. */
export const AfterRegistration: Story = {
    args: { initiallyOpen: mail() },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const tile = await body.findByTestId('journey-standard-boarding');
        await expect(tile).toHaveTextContent('Boarding');
        await expect(tile).toHaveTextContent('Standard der Plattform');
        await expect(tile).toHaveTextContent('3 Karten');

        await userEvent.click(tile);
        const dialog = within(await body.findByTestId('journey-handover-dialog'));
        // The platform's words show in the empty field once it is focused.
        await userEvent.click(dialog.getByLabelText('Text der Schaltfläche'));
        await expect(dialog.getByLabelText('Text der Schaltfläche')).toHaveAttribute(
            'placeholder',
            'Anfrage schreiben',
        );
        await userEvent.click(dialog.getByLabelText('Überschrift'));
        await expect(dialog.getByLabelText('Überschrift')).toHaveAttribute('placeholder', 'Geschafft.');
        await userEvent.click(dialog.getByRole('button', { name: 'Karten anpassen' }));
        await expect(dialog.getByTestId('journey-handover-card-1')).toBeInTheDocument();
        await expect(dialog.getByDisplayValue('Sie schreiben, was los ist')).toBeInTheDocument();
        await userEvent.click(dialog.getByRole('button', { name: 'Karte 3 entfernen' }));
        await userEvent.type(dialog.getByLabelText('Überschrift'), 'Danke.');
        await userEvent.click(dialog.getByRole('button', { name: 'Übernehmen' }));
        await waitFor(() => expect(tile).toHaveTextContent('Angepasst'));
        await expect(tile).toHaveTextContent('2 Karten');
        await expect(tile).toHaveTextContent('Danke.');

        await userEvent.click(tile);
        const again = within(await body.findByTestId('journey-handover-dialog'));
        await userEvent.click(again.getByRole('button', { name: 'Standard wiederherstellen' }));
        await userEvent.click(again.getByRole('button', { name: 'Übernehmen' }));
        await waitFor(() => expect(tile).toHaveTextContent('Standard der Plattform'));
        await expect(tile).toHaveTextContent('3 Karten');
    },
};

const PICTURE_ID = '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b';
const PIXEL_PNG = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
    (char) => char.charCodeAt(0),
);

/** A card of the screen after the registration shows a picture the platform admin uploaded. */
export const AfterRegistrationOwnPicture: Story = {
    args: { initiallyOpen: mail() },
    beforeEach({ msw }) {
        msw.use(
            http.post('*/service/useradmin/journeys/images', () =>
                HttpResponse.json({ id: PICTURE_ID, contentType: 'image/png', width: 1, height: 1 }, { status: 201 }),
            ),
            http.get(
                '*/service/users/journeys/images/:id',
                () => new HttpResponse(PIXEL_PNG, { headers: { 'Content-Type': 'image/png' } }),
            ),
        );
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByTestId('journey-standard-boarding'));
        const dialog = within(await body.findByTestId('journey-handover-dialog'));
        await userEvent.click(dialog.getByRole('button', { name: 'Karten anpassen' }));

        const file = new File([PIXEL_PNG], 'beratung.png', { type: 'image/png' });
        await userEvent.upload(dialog.getByTestId('journey-handover-card-1-image-file'), file);
        const picture = await dialog.findByRole('img', { name: 'Eigenes Bild von Karte 1' });
        await expect(picture).toHaveAttribute(
            'src',
            expect.stringContaining(`/service/users/journeys/images/${PICTURE_ID}`),
        );
        await expect(
            within(dialog.getByTestId('journey-handover-card-1')).getByText('Eigenes Bild'),
        ).toBeInTheDocument();
        await expect(dialog.getByRole('button', { name: 'Bild ersetzen' })).toBeEnabled();
        await expect(dialog.getByRole('button', { name: 'Übernehmen' })).toBeEnabled();

        await userEvent.click(dialog.getByRole('button', { name: 'Bild entfernen' }));
        await expect(dialog.queryByRole('img', { name: 'Eigenes Bild von Karte 1' })).not.toBeInTheDocument();
        await userEvent.upload(dialog.getByTestId('journey-handover-card-1-image-file'), file);
        await dialog.findByRole('img', { name: 'Eigenes Bild von Karte 1' });
        await userEvent.click(dialog.getByRole('button', { name: 'Übernehmen' }));
        await waitFor(() => expect(body.getByTestId('journey-standard-boarding')).toHaveTextContent('Angepasst'));
    },
};

/** A refused upload says why, in the admin's words. */
export const AfterRegistrationPictureRefused: Story = {
    args: { initiallyOpen: mail() },
    beforeEach({ msw }) {
        msw.use(
            http.post('*/service/useradmin/journeys/images', () =>
                HttpResponse.json({ error: 'image too large' }, { status: 400 }),
            ),
        );
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByTestId('journey-standard-boarding'));
        const dialog = within(await body.findByTestId('journey-handover-dialog'));
        await userEvent.click(dialog.getByRole('button', { name: 'Karten anpassen' }));
        const file = new File([PIXEL_PNG], 'beratung.png', { type: 'image/png' });
        await userEvent.upload(dialog.getByTestId('journey-handover-card-1-image-file'), file);
        await expect(await dialog.findByRole('alert')).toHaveTextContent(
            'Das Bild ist auch verkleinert größer als 1 MB.',
        );
        await expect(dialog.queryByRole('img', { name: 'Eigenes Bild von Karte 1' })).not.toBeInTheDocument();
    },
};

/** The check-in adds its steps above the registration: nothing can follow the account page. */
export const AddStepAboveRegistration: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const account = await body.findByTestId('journey-step-username');
        await expect(within(account).getByRole('button', { name: 'Schritt hinzufügen' })).toBeInTheDocument();
        await expect(body.queryByText('Danach')).not.toBeInTheDocument();
    },
};

/** The standard check-in with the age asked right after the postcode, so the two can share a screen. */
const withAgeAfterPostcode = addStep(
    standard,
    'departure',
    { kind: 'addon', addon: 'age' },
    'standard-age',
    standard.phases.departure.find((step) => step.core === 'postcode')?.id,
);

/** Two check-in steps put on one screen with the link toggle between them (ADR-040). */
export const StepsOnOneScreen: Story = {
    args: {
        journeys: [withAgeAfterPostcode, debt, u25, liveChat, otherTypes[1], otherTypes[2]],
        initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const age = await body.findByTestId('journey-step-age');
        // Topic and centre never share a screen: only the age gets a toggle here.
        await expect(body.getAllByTestId('journey-step-same-screen')).toHaveLength(1);
        const toggle = within(age).getByRole('button', { name: 'Auf demselben Bildschirm wie der Schritt darüber' });
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
        await expect(age).toHaveTextContent(/Schritt 3\W+Bildschirm/);

        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await expect(age).toHaveTextContent(/Schritt 2\W+gleicher Bildschirm/);
        await expect(body.getByTestId('journey-step-agency')).toHaveTextContent(/Schritt 3\W+Bildschirm/);

        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
        await expect(age).toHaveTextContent(/Schritt 3\W+Bildschirm/);
    },
};

/** "Add step": the kinds, and the core elements with the ones already used marked. */
export const AddStepCoreAlreadyUsed: Story = {
    args: { initiallyOpen: mail({ journeyId: 'u25', phase: 'departure', adding: true }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByTestId('journey-add-core'));
        // U25 dropped the postcode, so it can be added; the topic is in use.
        await expect(await body.findByTestId('journey-add-core-postcode')).toBeEnabled();
        await expect(body.getByTestId('journey-add-core-topic')).toBeDisabled();
    },
};

/** One step in its own dialog: the postcode, with its translation state. */
export const EditingAStep: Story = {
    args: {
        initiallyOpen: mail({
            journeyId: 'standard',
            phase: 'departure',
            stepId: 'standard-AGENCY_COUNSELLING:postcode',
        }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('journey-step-dialog');
        await expect(within(dialog).getByDisplayValue('Postleitzahl')).toBeInTheDocument();
    },
};

/** "Translate with AI" on one step: the five missing languages are filled and marked as machine-made. */
export const TranslatedWithAi: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const postcode = await body.findByTestId('journey-step-postcode');
        await userEvent.click(
            within(postcode).getByRole('button', { name: 'Fehlende Sprachen maschinell übersetzen' }),
        );
        await expect(within(postcode).getByTestId('step-translation')).toHaveTextContent(
            '2 Sprachen geprüft, 5 maschinell übersetzt, 0 fehlen',
        );
    },
};

/** Departure with a question step: the long debt flow. */
export const DepartureWithQuestions: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure' }) },
};

/** The question step of the debt flow, opened. */
export const EditingQuestions: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('question-creditors')).toBeInTheDocument();
        // "Etwas anderes …" with free text, switched on for the second question.
        const urgent = body.getByTestId('question-urgent');
        await expect(within(urgent).getByRole('switch', { name: /Etwas anderes/ })).toBeChecked();
    },
};

/** U25 without a postcode: the person picks the centre from the topic's list; the age is asked. */
export const DepartureWithoutPostcode: Story = {
    args: { initiallyOpen: mail({ journeyId: 'u25', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-step-age')).toBeInTheDocument();
        await expect(body.queryByTestId('journey-step-postcode')).not.toBeInTheDocument();
    },
};

/** Removing the postcode asks first, and says what changes for the person. */
export const RemovingThePostcode: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const postcode = await body.findByTestId('journey-step-postcode');
        await userEvent.click(within(postcode).getByRole('button', { name: /Weitere Aktionen für Postleitzahl/ }));
        await userEvent.click(await body.findByRole('menuitem', { name: 'Löschen' }));
        await expect(await body.findByText(/alle Beratungsstellen des Themas/)).toBeInTheDocument();
    },
};

/** On board in the standard journey: the enquiry, the centre's greeting, "suggest another service". */
export const OnBoard: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'flight' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-step-enquiry')).toHaveTextContent('Schritt 1 · Nachricht');
        await expect(body.getByTestId('journey-step-agencyGreeting')).toBeInTheDocument();
        await expect(body.getByTestId('journey-step-suggestAlternative')).toHaveTextContent(
            'Von der Beratung ausgelöst',
        );
    },
};

/** "Suggest another service": sent only when the counsellor picks it in the conversation menu. */
export const SuggestAlternative: Story = {
    args: {
        initiallyOpen: mail({
            journeyId: 'standard',
            phase: 'flight',
            stepId: 'standard-AGENCY_COUNSELLING:suggestAlternative',
        }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('journey-step-dialog');
        await expect(dialog).toHaveTextContent('Drei-Punkte-Menü');
    },
};

/** On board with an info panel of the journey's own after the centre's greeting (debt flow). */
export const OnBoardWithInfoPanel: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'flight' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByText(/3 Aspekte/)).toBeInTheDocument();
    },
};

/** The info panel opened: one message with three aspects, the emergency numbers marked as safety content. */
export const EditingAnInfoPanel: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'flight', stepId: 'debt:generalInfo' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-aspect-emergencyNumbers')).toHaveTextContent('Sicherheit');
    },
};

/** Arrival in the standard journey: the centre's survey, sent on close or by the counsellor. */
export const Arrival: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'arrival' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-step-agencySurvey')).toBeInTheDocument();
        await expect(body.getByRole('switch', { name: 'Anonym auswerten' })).toBeChecked();
    },
};

/** Arrival with a survey of the journey's own: a rating step and a question step (debt flow). */
export const ArrivalWithOwnSurvey: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'arrival' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByText(/2 Bewertungen/)).toBeInTheDocument();
    },
};

/** A rating step opened: stars, and a scale from −5 to +5 with 0 labelled "normal". No number fields. */
export const EditingRatings: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'arrival', stepId: 'debt:satisfaction' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const mood = await body.findByTestId('journey-rating-mood');
        await expect(within(mood).getByDisplayValue('normal')).toBeInTheDocument();
        await expect(within(mood).queryByRole('spinbutton')).not.toBeInTheDocument();
    },
};

/** Below the platform: the check-in comes from the platform; flight and arrival may be changed. */
export const TraegerLevel: Story = {
    args: { level: 'tenant', canEditAppearance: false, initiallyOpen: mail() },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const departure = await body.findByTestId('journey-standard-departure');
        await expect(departure.tagName).toBe('DIV');
        await expect(departure).toHaveTextContent('Kommt von der Plattform');
        await expect(body.getByTestId('journey-standard-flight').tagName).toBe('BUTTON');
    },
};

/**
 * Träger level: the change of the flight is stored as the Träger's own layer; the platform
 * journey itself is not saved (ADR-036 decision 29). Journey actions and destinations are the
 * platform's.
 */
export const TraegerChangesItsOwnLayer: Story = {
    args: {
        level: 'tenant',
        ownerId: 'traeger-1',
        canEditAppearance: false,
        onSave: fn(),
        onSaveLayers: fn(),
        initiallyOpen: mail({ journeyId: 'standard', phase: 'flight' }),
    },
    play: async ({ canvasElement, args }) => {
        const body = within(canvasElement.ownerDocument.body);
        const phase = await body.findByTestId('journey-phase-flight');
        await userEvent.click(within(phase).getByRole('button', { name: 'Schritt hinzufügen' }));
        await userEvent.click(await body.findByTestId('journey-add-message'));
        await userEvent.click(
            within(await body.findByTestId('journey-step-dialog')).getByRole('button', { name: 'Übernehmen' }),
        );
        await userEvent.click(within(phase).getByRole('button', { name: 'Übernehmen' }));
        const dialog = body.getByTestId('journeys-dialog');
        await expect(within(dialog).queryByRole('button', { name: 'Neue Reise' })).not.toBeInTheDocument();
        await expect(
            within(dialog).queryByRole('button', { name: /Weitere Aktionen für Reise/ }),
        ).not.toBeInTheDocument();
        await expect(body.getByTestId('journey-standard-destinations')).toBeDisabled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Speichern' }));
        await expect(args.onSave).not.toHaveBeenCalled();
        await expect(args.onSaveLayers).toHaveBeenCalledWith([
            expect.objectContaining({ journeyId: 'standard', level: 'tenant', ownerId: 'traeger-1' }),
        ]);
    },
};

/** Beratungsstelle level: the check-in opens read-only, flight and arrival stay editable. */
export const BeratungsstelleLevel: Story = {
    args: {
        level: 'agency',
        ownerId: 'centre-1',
        canEditAppearance: false,
        initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const phase = await body.findByTestId('journey-phase-departure');
        await expect(within(phase).getByTestId('journey-phase-read-only')).toHaveTextContent('Kommt von der Plattform');
        await expect(within(phase).queryByRole('button', { name: 'Schritt hinzufügen' })).not.toBeInTheDocument();
        await expect(within(phase).queryByRole('button', { name: 'Übernehmen' })).not.toBeInTheDocument();
        await userEvent.click(within(phase).getByRole('button', { name: /Weitere Aktionen für E-Mail-Adresse/ }));
        await expect(await body.findByRole('menuitem', { name: /gehört der Plattform/ })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    },
};

/** A click beside a dialog with changes asks first; without changes it just closes. */
export const DiscardAsksFirst: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'flight' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const phase = await body.findByTestId('journey-phase-flight');
        const closeOf = (dialog: HTMLElement) =>
            (dialog.closest('.ant-modal-wrap') ?? dialog).querySelector('.ant-modal-close') as HTMLElement;
        await userEvent.click(closeOf(phase));
        await waitFor(() => expect(body.queryByTestId('journey-phase-flight')).not.toBeInTheDocument());
        await userEvent.click(body.getByTestId('journey-standard-flight'));
        const again = await body.findByTestId('journey-phase-flight');
        await userEvent.click(within(again).getByRole('button', { name: /Weitere Aktionen für Anfrage/ }));
        await userEvent.click(await body.findByRole('menuitem', { name: 'Nach unten' }));
        await userEvent.click(closeOf(again));
        const ask = await body.findByTestId('journey-discard');
        await expect(ask).toHaveTextContent('Änderungen verwerfen?');
        await userEvent.click(within(ask).getByRole('button', { name: 'Weiter bearbeiten' }));
        await expect(body.getByTestId('journey-phase-flight')).toBeInTheDocument();
        await expect(phase).not.toBeInTheDocument();
    },
};

/** Closing a nested dialog gives focus back to what opened it. */
export const FocusReturns: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const phase = await body.findByTestId('journey-phase-departure');
        const open = within(within(phase).getByTestId('journey-step-email')).getByRole('button', {
            name: /^E-Mail-Adresse\s*Freiwillig/,
        });
        await userEvent.click(open);
        const step = await body.findByTestId('journey-step-dialog');
        await userEvent.click(within(step).getByRole('button', { name: 'Abbrechen' }));
        await waitFor(() => expect(open).toHaveFocus());
    },
};

/** The language tabs are one radio group: one tab stop, arrow keys switch the language. */
export const LanguageTabsByKeyboard: Story = {
    args: {
        initiallyOpen: mail({
            journeyId: 'standard',
            phase: 'departure',
            stepId: 'standard-AGENCY_COUNSELLING:postcode',
        }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('journey-step-dialog');
        const german = within(dialog).getByRole('radio', { name: /^DE – / });
        await expect(german).toHaveAttribute('tabindex', '0');
        await expect(within(dialog).getByRole('radio', { name: /^EN/ })).toHaveAttribute('tabindex', '-1');
        german.focus();
        await userEvent.keyboard('{ArrowRight}');
        await expect(within(dialog).getByRole('radio', { name: /^DE du/ })).toHaveFocus();
        await expect(within(dialog).getByRole('radio', { name: /^DE du/ })).toBeChecked();
    },
};

/** A topic deleted since the journeys were saved drops out of their routes, and the section says so. */
export const DeletedTopic: Story = {
    args: { topics: topics.filter((topic) => topic.id !== 6) },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByTestId('journeys-pruned-topics')).toHaveTextContent(
            'Ein Thema gibt es nicht mehr',
        );
    },
};

/** Funktionszugriff switched the e-mail building block off: the step stays and is skipped. */
export const EmailSwitchedOff: Story = {
    args: { blocked: ['email'], initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-step-email')).toHaveTextContent(
            'Im Funktionszugriff aus – wird übersprungen',
        );
    },
};

/** Destinations of the standard journey: the routes on top, then per topic its registration and links. */
export const Destinations: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', destinations: true }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-route-registration')).toHaveTextContent('5 Themen');
        await expect(body.getByTestId('journey-topic-1-registration')).toHaveAttribute('aria-pressed', 'true');
        // U25 is reached by a link of journey #3 only.
        await expect(body.getByTestId('journey-topic-3-registration')).toHaveAttribute('aria-pressed', 'false');
    },
};

/** "Create a link for Sucht" right in the topic's row: the link gets its name, path and topic. */
export const LinkForOneTopic: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', destinations: true }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole('button', { name: 'Link für Sucht erstellen' }));
        const row = body.getByTestId('journey-topic-2');
        await expect(within(row).getByRole('button', { name: '/l/sucht' })).toBeInTheDocument();
        await expect(body.getByDisplayValue('Sucht')).toHaveFocus();
    },
};

/** A link-only journey takes over a topic of the registration: it moves over from journey #1. */
export const DestinationsTopicMovesHere: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', destinations: true }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const row = await body.findByTestId('journey-topic-4');
        await expect(row).toHaveTextContent('bei Reise #1');
        await userEvent.click(within(row).getByTestId('journey-topic-4-registration'));
        await expect(within(row).getByTestId('journey-topic-4-registration')).toHaveAttribute('aria-pressed', 'true');
        await expect(row).not.toHaveTextContent('Reise #1');
    },
};

/** A group has no departure: nobody registers into a group through a journey. */
export const GroupWithoutDeparture: Story = {
    args: { initiallyOpen: { type: 'SELF_HELP' } },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const card = await body.findByTestId('journey-standard-SELF_HELP');
        await expect(within(card).getByText('Nicht für Gruppen')).toBeInTheDocument();
        await expect(body.queryByTestId('journey-standard-SELF_HELP-departure')).not.toBeInTheDocument();
    },
};

const iconSvg = (path: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#a5000a"><path d="${path}"/></svg>`;
const envelope = 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm0 2v.4l8 5 8-5V7z';

/** The platform renamed Mailberatung and uploaded its own icon: every tile and dialog uses it. */
export const RenamedConversationType: Story = {
    args: {
        appearance: {
            AGENCY_COUNSELLING: {
                name: { de: 'Beratung per Mail', en: 'Counselling by mail' },
                icons: { outline400: iconSvg(envelope) },
            },
        },
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByTestId('journeys-tile-AGENCY_COUNSELLING')).toHaveTextContent(
            'Beratung per Mail',
        );
    },
};

/** Name and icon of Mailberatung: name per language, three SVG variants, preview. */
export const NameAndIcon: Story = {
    args: { initiallyOpen: { type: 'AGENCY_COUNSELLING', appearance: true } },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const dialog = await body.findByTestId('type-appearance-dialog');
        await userEvent.type(within(dialog).getByLabelText('Deutsch'), 'Beratung per Mail');
        const file = new File([iconSvg(envelope)], 'mail.svg', { type: 'image/svg+xml' });
        await userEvent.upload(body.getByTestId('type-icon-input-outline400'), file);
        await expect(await body.findByAltText('Outline, normal (400)')).toBeInTheDocument();
        await expect(body.getByTestId('type-appearance-preview')).toHaveTextContent('Beratung per Mail');
    },
};

/** An SVG with a script is refused before it is stored. */
export const UnsafeIconRefused: Story = {
    args: { initiallyOpen: { type: 'LIVE_CHAT', appearance: true } },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await body.findByTestId('type-appearance-dialog');
        const file = new File(['<svg onload="alert(1)"><path d="M0 0"/></svg>'], 'bad.svg', { type: 'image/svg+xml' });
        await userEvent.upload(body.getByTestId('type-icon-input-filled'), file);
        await expect(await body.findByText(/enthält Skripte/)).toBeInTheDocument();
    },
};

/** The language menu of one step: original, checked by hand, machine-translated, missing. */
export const LanguageMenu: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const postcode = await body.findByTestId('journey-step-postcode');
        await userEvent.click(
            within(postcode).getByRole('button', { name: 'Fehlende Sprachen maschinell übersetzen' }),
        );
        await userEvent.click(within(postcode).getByRole('button', { name: /Sprachen geprüft/ }));
        const menu = await body.findByTestId('step-language-menu');
        await userEvent.click(within(menu).getByRole('button', { name: 'Französisch als von Hand geprüft markieren' }));
        await expect(within(menu).getAllByText('Von Hand geprüft')).toHaveLength(2);
        await expect(within(menu).getAllByText('Maschinell übersetzt')).toHaveLength(4);
    },
};

/** U25: one journey reached by the registration and by its own link. */
export const U25RegistrationAndLink: Story = {
    args: { initiallyOpen: mail({ journeyId: 'u25', destinations: true }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await expect(await body.findByTestId('journey-topic-3-registration')).toHaveAttribute('aria-pressed', 'true');
        await expect(
            within(body.getByTestId('journey-topic-3')).getByRole('button', { name: '/l/u25' }),
        ).toBeInTheDocument();
    },
};

/** A journey reached by one-topic links only may preselect the topic; the screen is then skipped. */
export const TopicPreselected: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const topic = await body.findByTestId('journey-step-topic');
        await userEvent.click(within(topic).getByRole('button', { name: /Weitere Aktionen für Thema wählen/ }));
        await userEvent.click(await body.findByRole('menuitem', { name: /Thema vorwählen/ }));
        await expect(topic).toHaveTextContent('Vorgewählt über den Link');
    },
};

/** A step in French: the original stands under each field; one field translated by machine, then reset. */
export const EditingInAnotherLanguage: Story = {
    args: {
        initiallyOpen: mail({
            journeyId: 'standard',
            phase: 'departure',
            stepId: 'standard-AGENCY_COUNSELLING:postcode',
            language: 'fr',
        }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const title = await body.findByTestId('step-field-title');
        await expect(title).toHaveTextContent('Postleitzahl');
        await userEvent.click(within(title).getByRole('button', { name: /maschinell übersetzen: Französisch/ }));
        await expect(within(title).getByDisplayValue('Postleitzahl (fr)')).toBeInTheDocument();
        await expect(within(title).getByRole('img', { name: 'Maschinell übersetzt' })).toBeInTheDocument();
        const description = body.getByTestId('step-field-description');
        await userEvent.click(within(description).getByRole('button', { name: /maschinell übersetzen: Französisch/ }));
    },
};

/** A step in English: the English texts show, the German original stands under them. */
export const EditingInEnglish: Story = {
    args: {
        initiallyOpen: mail({
            journeyId: 'standard',
            phase: 'departure',
            stepId: 'standard-AGENCY_COUNSELLING:postcode',
            language: 'en',
        }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const title = await body.findByTestId('step-field-title');
        await expect(within(title).getByDisplayValue('Postcode')).toBeInTheDocument();
        await userEvent.click(within(title).getByRole('button', { name: /Zurück zum Original/ }));
        await expect(within(title).queryByDisplayValue('Postcode')).not.toBeInTheDocument();
    },
};

/** Two questions on one screen, split so the person answers question by question. */
export const SplitIntoSteps: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole('button', { name: 'In 2 einzelne Schritte aufteilen' }));
        const phase = await body.findByTestId('journey-phase-departure');
        await expect(within(phase).getByText('Was drängt gerade?')).toBeInTheDocument();
    },
};

/** Answers and questions sorted with the arrows next to them. */
export const SortingAnswers: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const creditors = await body.findByTestId('question-creditors');
        await userEvent.click(within(creditors).getByRole('button', { name: 'Antwort 1 nach unten' }));
        const answers = within(creditors).getAllByRole('listitem');
        await expect(within(answers[0]).getByDisplayValue('Bei zwei bis fünf')).toBeInTheDocument();
        await expect(within(answers[1]).getByDisplayValue('Bei einer')).toBeInTheDocument();
        await expect(within(creditors).getByRole('button', { name: 'Frage 1 nach oben' })).toBeDisabled();
    },
};

/** The profile card: a summary in the step dialog, edited in its own dialog that names the block. */
export const ProfileCard: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const about = await body.findByTestId('journey-step-about');
        await expect(about).toHaveTextContent('Schuldnerberatung Köln-Mitte');
        await expect(within(body.getByTestId('journey-step-dialog')).getByTestId('step-search')).toHaveAccessibleName(
            'Suche: 2 von 7 Sprachen abgedeckt',
        );
        await userEvent.click(within(about).getByRole('button', { name: 'Steckbrief bearbeiten' }));
        const dialog = await body.findByTestId('journey-profile-dialog');
        await expect(dialog).toHaveTextContent('Steckbrief: Ihre Situation');
        await expect(dialog).toHaveTextContent('Frage · Reise');
        await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Eltern' }));
        await expect(within(dialog).queryByTestId('journey-keywords')).not.toBeInTheDocument();
    },
};

/** Search terms from the step's ⋮ menu: German typed, translated, Turkish suggestions taken. */
export const SearchTerms: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const step = await body.findByTestId('journey-step-debt-situation');
        await userEvent.click(within(step).getByRole('button', { name: /Weitere Aktionen für Ihre Situation/ }));
        await userEvent.click(await body.findByRole('menuitem', { name: 'Suchbegriffe' }));
        const dialog = await body.findByTestId('journey-search-terms-dialog');
        await expect(dialog).toHaveTextContent('Suchbegriffe: Ihre Situation');
        await userEvent.type(
            within(dialog).getByRole('textbox', { name: 'Suchbegriff auf Deutsch hinzufügen' }),
            'Inkasso{Enter}',
        );
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Fehlende Sprachen aus den deutschen Begriffen übersetzen' }),
        );
        await userEvent.click(await within(dialog).findByRole('radio', { name: /^TR/ }));
        await expect(within(dialog).getByTestId('journey-keywords')).toHaveTextContent('tahsilat');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Vorschlagen' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: '„icra“ übernehmen' }));
        await expect(within(dialog).getByTestId('journey-keywords')).toHaveTextContent('icra');
    },
};

/** The plus line between two steps inserts right there. */
export const InsertBetweenSteps: Story = {
    args: { initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole('button', { name: 'Schritt nach „Thema wählen“ einfügen' }));
        await userEvent.click(await body.findByTestId('journey-add-question'));
        const stepDialog = await body.findByTestId('journey-step-dialog');
        await userEvent.click(within(stepDialog).getByRole('button', { name: 'Übernehmen' }));
        const order = within(body.getByRole('list', { name: /Schritte der Phase/ }))
            .getAllByRole('listitem')
            .map((item) => item.getAttribute('data-testid'));
        await expect(order[1]).toMatch(/^journey-step-new:step-/);
    },
};

/** No API key stored: the button names the cause instead of failing silently. */
export const TranslationNotConfigured: Story = {
    args: {
        translator: () => Promise.reject(new TranslationApiError('TRANSLATION_NOT_CONFIGURED', 'openrouter')),
        initiallyOpen: mail({ journeyId: 'standard', phase: 'departure' }),
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const postcode = await body.findByTestId('journey-step-postcode');
        await userEvent.click(
            within(postcode).getByRole('button', { name: 'Fehlende Sprachen maschinell übersetzen' }),
        );
        await expect(await body.findByTestId('journey-translation-error')).toHaveTextContent('kein API-Schlüssel');
    },
};

/**
 * Text lengths (Frank, 2026-11-20): near the limit the field says how much is left; over it the
 * field turns red with "Zu lang – n Zeichen zu viel". Nothing is cut while typing.
 */
export const QuestionTooLong: Story = {
    args: { initiallyOpen: mail({ journeyId: 'debt', phase: 'departure', stepId: 'debt-situation' }) },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const question = await body.findByTestId('question-creditors');
        const field = within(question).getAllByRole('textbox')[0];
        await userEvent.clear(field);
        await userEvent.paste('Wie viele Gläubiger haben Sie ungefähr, also Firmen oder Personen, de');
        await expect(await within(question).findByText(/^Noch \d+ Zeichen/)).toBeInTheDocument();
        await userEvent.paste('nen Sie derzeit Geld schulden?');
        await expect(await within(question).findByText(/^Zu lang – \d+ Zeichen zu viel/)).toBeInTheDocument();
        await expect(field).toHaveValue(
            'Wie viele Gläubiger haben Sie ungefähr, also Firmen oder Personen, denen Sie derzeit Geld schulden?',
        );
    },
};

const severalTopics: RegistrationEntry = {
    topicSelection: 'multiple',
    topicsTitle: { de: 'Welche Probleme liegen Ihrer Meinung nach vor?' },
    mainTitle: { de: 'Welches dieser Problemfelder ist für Sie aktuell am wichtigsten?' },
};
const u25AsksMoreTopics = addStep(u25, 'departure', { kind: 'addon', addon: 'topics' }, 'u25-topics', 'u25-age');

/**
 * "Thema wählen" with "Mehrere Themen, dann das wichtigste" on (ADR-040): the platform-wide setting,
 * loaded from UserService with the journeys, with the questions of both screens. A "Weitere Themen"
 * step in the same check-in is marked as skipped.
 */
export const TopicStepWithSeveralTopics: Story = {
    args: {
        store: httpJourneyStore,
        initiallyOpen: mail({ journeyId: 'u25', phase: 'departure', stepId: 'u25:topic' }),
    },
    parameters: {
        msw: {
            handlers: [
                http.get('*/service/useradmin/journeys/platform', () =>
                    HttpResponse.json(
                        [standard, debt, u25AsksMoreTopics, liveChat, otherTypes[1], otherTypes[2]].map((journey) => ({
                            journeyId: journey.id,
                            version: 1,
                            journey,
                        })),
                    ),
                ),
                ...entryHandlers(severalTopics),
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        const section = await body.findByTestId('journey-topic-selection');
        const toggle = within(section).getByRole('switch', { name: 'Mehrere Themen, dann das wichtigste' });
        await expect(toggle).toBeChecked();
        await expect(section).toHaveTextContent('gilt für jede Reise der Mailberatung');
        await expect(within(section).getByTestId('journey-topic-selection-topicsTitle')).toBeInTheDocument();
        await expect(within(section).getAllByRole('textbox')).toHaveLength(4);
        await expect(within(section).getByDisplayValue(severalTopics.mainTitle?.de ?? '')).toBeInTheDocument();
        await expect(body.getByTestId('journey-step-topics-skipped')).toBeInTheDocument();

        await userEvent.click(toggle);
        await expect(within(section).queryAllByRole('textbox')).toHaveLength(0);
    },
};
