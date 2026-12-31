import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PermissionPolicyControl } from '../../../../PermissionPolicyControl/PermissionPolicyControl';
import { TEAM_CHAT_AFTER_ACCEPT_PRIVACY_CONFIRM, usePrivacyConfirm } from '../../../../SupervisionPrivacyConfirm';
import { TEAM_FUNCTIONS } from '../../../../TeamFunctions';
import { TEAM_CHAT_HELP } from '../help';
import { ChatFeaturesDialog, type ChatFeature } from '../ChatFeaturesDialog';
import { SectionHelp } from '../SectionHelp';
import { TEAM_CHAT_AFTER_ACCEPT, TEAM_CHAT_FEATURES, TEAM_CHAT_MASTER } from '../traegerFunctions';
import { SideChatBox } from './SideChatBox';
import { SideChatDialogNotes, unavailableFeature, type SideChatProps } from './SupervisionBox';

/** What the folded Mail-Beratung tile says about the Team-Sidechat. */
export const teamSideChatSummaryKey = (masterOn: boolean) =>
    masterOn ? 'tenants.permissions.teamChat.summary.tileOn' : 'tenants.permissions.teamChat.summary.tileOff';

/**
 * The Team-Sidechat in the "Zusatzchats" of the Mail-Beratung tile (ORISO-Admin#1561, Frank
 * 2026-11-27), next to supervision and built the same way. It is a permission policy on platform,
 * Träger and Beratungsstelle (`featureTeamDiscussionEnabled`); the UserService gates an enquiry by
 * the effective value of its Beratungsstelle. The dialog holds "läuft nach der Annahme weiter" (with its
 * data-protection question, default off) and what the side chat offers.
 */
export const TeamSideChatBox = ({ level, policyOf, pending, onChange }: SideChatProps) => {
    const { t } = useTranslation();
    const [dialogRun, setDialogRun] = useState(0);
    const [configuring, setConfiguring] = useState(false);
    // The shared name of the team function, never typed again (teamFunctions.names.test.ts).
    const title = t(TEAM_FUNCTIONS.chat.nameKey);
    const name = { name: title };
    const confirmAfterAccept = usePrivacyConfirm({ ...TEAM_CHAT_AFTER_ACCEPT_PRIVACY_CONFIRM, options: name });
    const master = policyOf(TEAM_CHAT_MASTER);

    const dialogFeatures: ChatFeature[] = [
        {
            labelKey: 'tenants.permissions.teamChat.afterAccept.label',
            descriptionKey: 'tenants.permissions.teamChat.afterAccept.description',
            field: TEAM_CHAT_AFTER_ACCEPT,
            textOptions: name,
        },
        ...TEAM_CHAT_FEATURES,
    ];

    return (
        <SideChatBox
            icon={<ForumOutlinedIcon />}
            title={title}
            testId="team-chat-box"
            searchTile="teamFunctions.chat.name"
            help={<SectionHelp topic={TEAM_CHAT_HELP} />}
            master={
                <PermissionPolicyControl
                    featureKey={TEAM_CHAT_MASTER}
                    label={t('tenants.permissions.sideChats.activated', name)}
                    level={level}
                    policy={master}
                    pending={pending(TEAM_CHAT_MASTER)}
                    onChange={(next) => onChange({ [TEAM_CHAT_MASTER]: next })}
                />
            }
            description={t('tenants.permissions.teamChat.description', name)}
            configureLabel={t('tenants.permissions.teamChat.configure')}
            configureNeedsMaster={t('tenants.permissions.teamChat.configureNeedsMaster', name)}
            masterOn={Boolean(master.value)}
            onConfigure={() => {
                setDialogRun((run) => run + 1);
                setConfiguring(true);
            }}
        >
            {configuring && (
                <ChatFeaturesDialog
                    key={dialogRun}
                    titleKey="tenants.permissions.teamChat.configureDialogTitle"
                    textOptions={name}
                    descriptionKey="tenants.permissions.teamChat.configureDialogDescription"
                    saveKey="tenants.permissions.teamChat.save"
                    cancelKey="tenants.permissions.teamChat.cancel"
                    icon={<ForumOutlinedIcon />}
                    testId="team-chat-dialog"
                    features={dialogFeatures}
                    level={level}
                    policyOf={policyOf}
                    pending={pending}
                    unavailableReason={(feature) =>
                        unavailableFeature(feature) ? t('tenants.permissions.feature.notYetAvailable') : null
                    }
                    confirmEnable={{ [TEAM_CHAT_AFTER_ACCEPT]: confirmAfterAccept.confirmEnable }}
                    notes={<SideChatDialogNotes level={level} />}
                    onSave={onChange}
                    onClose={() => setConfiguring(false)}
                />
            )}
            {confirmAfterAccept.dialog}
        </SideChatBox>
    );
};
