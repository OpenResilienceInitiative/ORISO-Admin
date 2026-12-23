import { Page } from '../../components/Page';
import { CardGrid } from '../../components/CardGrid';
import { useAppConfigContext } from '../../context/useAppConfig';
import { useAdminDisplay } from '../../context/AdminDisplayContext';
import { UserRole } from '../../enums/UserRole';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { DisplaySettings } from './DisplaySettings';
import { Documentation } from './Documentation';
import { TourOverviewSection } from '../../components/productTour/TourOverviewSection';
import { Absence } from './Absence';
import { LanguageSettings } from './LanguageSettings';
import { PasswordChange } from './PassswordChange';
import { PrivateData } from './PrivateData';
import { RolesAndAssignment } from './RolesAndAssignment';
import { SelfConsultantIdentity } from './SelfConsultantIdentity';
import { TwoFactorCard } from './TwoFactorCard';

export const UserProfile = () => {
    const display = useAdminDisplay();
    const { settings } = useAppConfigContext();
    const { hasRole, isStatisticsReader } = useUserRoles();

    return (
        <Page>
            <Page.Title titleKey="profile.title" subTitleKey="profile.title.text" />

            {/* The settings raster: tiles share the rows, nothing scrolls sideways. */}
            <CardGrid raster>
                {!isStatisticsReader && !hasRole(UserRole.TenantAdmin) && (
                    <CardGrid.Item>
                        <PrivateData />
                    </CardGrid.Item>
                )}
                <CardGrid.Item>
                    <RolesAndAssignment />
                </CardGrid.Item>
                <SelfConsultantIdentity />
                <CardGrid.Item>
                    <PasswordChange />
                </CardGrid.Item>
                <CardGrid.Item>
                    <TwoFactorCard />
                </CardGrid.Item>
                <CardGrid.Item>
                    <LanguageSettings />
                </CardGrid.Item>
                {display && (
                    <CardGrid.Item>
                        <DisplaySettings />
                    </CardGrid.Item>
                )}
                {!isStatisticsReader && (
                    <CardGrid.Item>
                        <Absence />
                    </CardGrid.Item>
                )}
                {settings.enableWalkthrough !== false && !isStatisticsReader && (
                    <CardGrid.Item span={3}>
                        <TourOverviewSection />
                    </CardGrid.Item>
                )}
                {settings.documentationEnabled && (
                    <CardGrid.Item>
                        <Documentation />
                    </CardGrid.Item>
                )}
            </CardGrid>
        </Page>
    );
};
