import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import type { CounselorData } from '../../../types/counselor';
import { UserCardList } from './UserCardList';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const inDeletion = (deletionImmediate?: boolean) =>
    ({
        id: '1',
        status: 'IN_DELETION',
        firstname: 'A',
        lastname: 'B',
        agencies: [],
        deletionImmediate,
    } as unknown as CounselorData);

const renderCards = (row: CounselorData) => {
    const rows = [row];
    render(
        <UserCardList
            rows={rows}
            loading={false}
            page={1}
            total={1}
            onLoadMore={vi.fn()}
            onCancelDeletion={vi.fn()}
            onPauseDeletion={vi.fn()}
            details={() => null}
        />,
    );
};

describe('UserCardList deletion window actions', () => {
    // An older server sends no flag; every deletion there keeps its 48 hours.
    it.each([undefined, false])('offers to cancel or pause an ordinary deletion (flag %s)', (flag) => {
        renderCards(inDeletion(flag));

        expect(screen.getByRole('button', { name: 'deletionWindow.cancel.action' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'deletionWindow.pause.action' })).toBeInTheDocument();
    });

    it('offers neither cancel nor pause for an account that was deleted at once', () => {
        renderCards(inDeletion(true));

        expect(screen.queryByRole('button', { name: 'deletionWindow.cancel.action' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'deletionWindow.pause.action' })).toBeNull();
    });
});
