import { CardGrid } from '../../components/CardGrid';
import { DeletionSettingsCardContainer } from '../../components/GlobalSettings/DeletionSettingsCard';
import { OrisoMuiThemeProvider } from '../../theme/OrisoMuiThemeProvider';

/** ADR-049 D4: the "Löschen" card on its own; the card is read-only for everyone but the platform admin. */
export const DeletionRulesPage = () => (
    <OrisoMuiThemeProvider>
        <CardGrid raster>
            <CardGrid.Item span={3}>
                <DeletionSettingsCardContainer />
            </CardGrid.Item>
        </CardGrid>
    </OrisoMuiThemeProvider>
);
