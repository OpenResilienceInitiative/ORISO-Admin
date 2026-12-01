import { useMemo, type ReactNode } from 'react';
import { ThemeProvider } from '@mui/material/styles';

import { useAdminDisplay } from '../context/AdminDisplayContext';
import { buildOrisoMuiTheme, orisoMuiTheme } from './orisoMuiTheme';

/** The MUI theme of the current Admin display: scheme, contrast and platform seed (ORISO-Admin#1685). */
export const useOrisoMuiTheme = () => {
    const display = useAdminDisplay();
    const seeds = display?.seeds;
    const scheme = display?.scheme;
    const contrast = display?.contrast;

    return useMemo(
        () => (display ? buildOrisoMuiTheme({ seeds, scheme, contrast }) : orisoMuiTheme),
        // `display` itself changes with every preference; the theme depends on these three only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [seeds, scheme, contrast, Boolean(display)],
    );
};

/** Wrap MUI controls in this, never in a static theme: it follows the personal scheme and the brand. */
export const OrisoMuiThemeProvider = ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={useOrisoMuiTheme()}>{children}</ThemeProvider>
);
