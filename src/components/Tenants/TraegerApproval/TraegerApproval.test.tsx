// @vitest-environment oriso-jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../../../i18n';

vi.mock('../../../api/tenant/approveTenant', () => ({ approveTenant: vi.fn() }));

import { approveTenant } from '../../../api/tenant/approveTenant';
import { TraegerApproval } from '.';

const approveMock = vi.mocked(approveTenant);

describe('TraegerApproval (T-W12)', () => {
    beforeEach(async () => {
        approveMock.mockReset();
        await i18n.changeLanguage('de');
    });

    it('shows nothing for an approved Träger or one from an older backend', () => {
        const { container, rerender } = render(<TraegerApproval tenantId={8} approved canApprove />);
        expect(container).toBeEmptyDOMElement();
        rerender(<TraegerApproval tenantId={8} approved={undefined} canApprove />);
        expect(container).toBeEmptyDOMElement();
    });

    it('tells the Träger admin it waits for the platform operator, without an approve button', () => {
        render(<TraegerApproval tenantId={8} approved={false} canApprove={false} />);

        expect(screen.getByText(/wartet auf die Freischaltung durch den Plattformbetreiber/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Träger freischalten' })).toBeNull();
    });

    it('lets the platform admin approve the Träger', async () => {
        approveMock.mockResolvedValue({ id: 8, approved: true });
        const onApproved = vi.fn();
        render(<TraegerApproval tenantId={8} approved={false} canApprove onApproved={onApproved} />);

        fireEvent.click(screen.getByRole('button', { name: 'Träger freischalten' }));

        await waitFor(() => expect(onApproved).toHaveBeenCalled());
        expect(approveMock).toHaveBeenCalledWith(8);
    });

    it('says so when the approval fails and keeps the button', async () => {
        approveMock.mockRejectedValue(new Error('403'));
        render(<TraegerApproval tenantId={8} approved={false} canApprove />);

        fireEvent.click(screen.getByRole('button', { name: 'Träger freischalten' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('konnte nicht freigeschaltet werden');
        expect(screen.getByRole('button', { name: 'Träger freischalten' })).toBeEnabled();
    });
});
