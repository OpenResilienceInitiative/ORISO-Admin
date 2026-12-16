import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect } from 'storybook/test';
import { DataTablePagination } from './DataTablePagination';

/**
 * Table pagination footer: rows-per-page select, "x–y von z" range, previous/
 * next. Buttons at the bounds are disabled, never hidden. Lives in the
 * `footer` slot of `DataTable`, which supplies the tonal footer surface.
 */
const meta = {
    title: 'Molecules/DataTable/Pagination',
    component: DataTablePagination,
    parameters: { layout: 'padded' },
    args: {
        page: 1,
        pageSize: 10,
        total: 34,
        onPageChange: () => {},
    },
} satisfies Meta<typeof DataTablePagination>;

export default meta;
type Story = StoryObj<typeof meta>;

const Interactive = () => {
    const [page, setPage] = useState(2);
    const [pageSize, setPageSize] = useState(10);

    return (
        <DataTablePagination
            page={page}
            pageSize={pageSize}
            total={34}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
            }}
        />
    );
};

/** Fully wired: page navigation plus rows-per-page (which resets to page 1). */
export const Wired: Story = { render: () => <Interactive /> };

/** First page: "previous" is disabled but stays visible. */
export const FirstPage: Story = { args: { onPageSizeChange: () => {} } };

/** Last page: "next" is disabled. */
export const LastPage: Story = { args: { page: 4, onPageSizeChange: () => {} } };

/** Empty result set reads 0–0 von 0 with both directions disabled. */
export const EmptyResult: Story = { args: { total: 0, onPageSizeChange: () => {} } };

/** Toolbar variant (invite board): 32px controls, no footer band, the rows-per-page label stays for screen readers only. */
export const Compact: Story = { args: { page: 1, total: 57, pageSize: 20, compact: true, onPageSizeChange: () => {} } };

/**
 * Compact pagination at the end of a toolbar row that scrolls sideways (the Einladen board on a
 * phone at 200 % text, ORISO-Admin#1742). The visually hidden "Zeilen pro Seite" label stays inside
 * the scroller; before, it was positioned against the page and made the page itself scroll sideways.
 */
export const CompactInNarrowScroller: Story = {
    args: { page: 1, total: 57, pageSize: 20, compact: true, onPageSizeChange: () => {} },
    decorators: [
        (Story) => (
            <div data-testid="frame" style={{ position: 'relative', width: 200 }}>
                <div style={{ display: 'flex', overflowX: 'auto' }}>
                    <span style={{ flex: '0 0 auto', paddingRight: 8 }}>Suche und Filter</span>
                    <Story />
                </div>
            </div>
        ),
    ],
    globals: { textScale: '2' },
    play: async ({ canvas }) => {
        const frame = canvas.getByTestId('frame');
        await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
        await expect(canvas.getByText(/Zeilen pro Seite|Rows per page/)).toBeInTheDocument();
    },
};
