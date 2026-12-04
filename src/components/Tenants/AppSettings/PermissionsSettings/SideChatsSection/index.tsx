import { useTranslation } from 'react-i18next';
import { TileSections } from '../../../../TileSections';
import { SupervisionBox, type SideChatProps } from './SupervisionBox';
import { TeamSideChatBox } from './TeamSideChatBox';
import styles from './styles.module.scss';

export { supervisionSummaryKey } from './SupervisionBox';
export { teamSideChatSummaryKey } from './TeamSideChatBox';
export type { SideChatProps } from './SupervisionBox';

/**
 * "Zusatzchats" of the Mail-Beratung tile on platform, Träger and Beratungsstelle (ORISO-Admin#1561,
 * Frank 2026-11-27): Supervision and Team-Sidechat side by side, each its own small box with a
 * header, its switch and a visible "Konfigurieren". Replaces the Supervision section (#1577) and the
 * separate Team-Chat tile (ORISO-Frontend#2491). Open at first, so both buttons are in sight.
 */
export const SideChatsSection = (props: SideChatProps) => {
    const { t } = useTranslation();
    return (
        <TileSections.Section
            wide
            id="oneOnOne-sideChats"
            title={t('tenants.permissions.sideChats.title')}
            note={t('tenants.permissions.sideChats.description')}
            collapsible
            searchTile="tenants.permissions.sideChats.title"
        >
            <div className={styles.boxes} data-testid="side-chats-section">
                <SupervisionBox {...props} />
                <TeamSideChatBox {...props} />
            </div>
        </TileSections.Section>
    );
};
