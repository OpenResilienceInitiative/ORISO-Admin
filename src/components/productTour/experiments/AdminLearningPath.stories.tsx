import { useId, useRef, useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { TourLearningOverview } from '../TourLearningOverview';
import { adminTours } from '../tourDefinitions';
import styles from './adminLearningPath.module.scss';

const meta = {
    component: TourLearningOverview,
    parameters: { layout: 'fullscreen' },
    args: {
        onStart: fn(),
        tours: adminTours,
        initialTour: 'counsellor-accounts',
        progress: [
            { tourId: 'admin-introduction', tourVersion: 1, status: 'completed' },
            { tourId: 'tenant-admins-add', tourVersion: 1, status: 'completed' },
            { tourId: 'counsellor-accounts', tourVersion: 1, status: 'in_progress' },
        ],
    },
} satisfies Meta<typeof TourLearningOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {
    name: 'Lernpfad · Desktop',
};

export const Phone: Story = {
    name: 'Lernpfad · Handy',
    args: { initialTour: 'admin-introduction' },
    globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const KeyboardPath: Story = {
    name: 'Mit der Tastatur auswählen und neu starten',
    play: async ({ canvas, userEvent, args }) => {
        const orientation = canvas.getByRole('button', { name: /^Sich zurechtfinden/ });
        const tenantAdmins = canvas.getByRole('button', { name: /^Weitere Admins ins Team holen/ });
        await userEvent.tab();
        await expect(orientation).toHaveFocus();
        await expect(tenantAdmins).toHaveAttribute('data-related', 'true');
        await expect(orientation).toHaveAttribute('aria-pressed', 'false');
        await userEvent.keyboard('{Enter}');
        await expect(orientation).toHaveAttribute('aria-pressed', 'true');
        await expect(canvas.getByRole('heading', { name: 'Sich zurechtfinden' })).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Neu starten' }));
        await expect(args.onStart).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: 'admin-introduction' }),
            'restart',
            undefined,
        );
    },
};

export const RelationshipAndStart: Story = {
    name: 'Zusammenhang zeigen und Rundgang starten',
    play: async ({ canvas, userEvent, args }) => {
        const legal = canvas.getByRole('button', { name: /^Impressum und Datenschutz veröffentlichen/ });
        // The board node, not the "Passt dazu" link of the open details panel.
        const goLive = canvas
            .getAllByRole('button', { name: /^Eine Beratungsstelle startklar machen/ })
            .find((button) => button.hasAttribute('data-learning-node'));
        await userEvent.hover(legal);
        await expect(goLive).toHaveAttribute('data-related', 'true');
        await expect(legal).toHaveAttribute('aria-pressed', 'false');
        await userEvent.click(legal);
        await expect(legal).toHaveAttribute('aria-pressed', 'true');
        await expect(canvas.getByRole('heading', { name: 'Impressum und Datenschutz veröffentlichen' })).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Starten' }));
        await expect(args.onStart).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: 'tenant-legal-texts' }),
            'start',
            undefined,
        );
    },
};

const LauncherStudy = (args: ComponentProps<typeof TourLearningOverview>) => {
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const [opened, setOpened] = useState(false);
    return (
        <div className={styles.demo}>
            <header>ORISO · Verwaltung</header>
            <h1>Übersicht</h1>
            <div className={styles.demoTiles}>
                <span>Beratungsstellen</span>
                <span>Einladungen</span>
                <span>Rechtstexte</span>
            </div>
            <button
                type="button"
                aria-label="Rundgänge öffnen"
                aria-haspopup="dialog"
                aria-expanded={opened}
                aria-controls={id}
                className={styles.launcher}
                onClick={() => {
                    dialog.current?.showModal();
                    setOpened(true);
                }}
            >
                ?
            </button>
            <dialog
                id={id}
                ref={dialog}
                aria-label="Rundgänge als Lernpfad"
                className={styles.demoDialog}
                onClose={() => setOpened(false)}
            >
                <button
                    type="button"
                    aria-label="Rundgänge schließen"
                    className={styles.demoClose}
                    onClick={() => dialog.current?.close()}
                >
                    ×
                </button>
                <TourLearningOverview {...args} />
            </dialog>
        </div>
    );
};

/** Leave it closed for a direct recording of the transition. */
export const FromLauncher: Story = {
    name: 'Vom ? öffnen',
    render: (args) => <LauncherStudy {...args} />,
};
