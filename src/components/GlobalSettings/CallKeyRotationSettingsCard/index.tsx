import { VpnKeyOutlined } from '@mui/icons-material';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../../Snackbar';
import { CardEditable } from '../../CardEditable';
import { MuiNumberFormField } from '../../mui/MuiFormField';
import { MuiRadioGroupField } from '../../mui/MuiRadioGroupField';
import { useAppConfigContext } from '../../../context/useAppConfig';
import { useSettingsAdminMutation } from '../../../hooks/useSettingsAdminMutation.hook';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { CALL_KEY_ROTATIONS, CallKeyRotation } from '../../../types/AppConfigInterface';
import { callKeyRotationHelp } from './help';
import styles from './styles.module.scss';

/** ORISO-ElementCall ADR 0003: without a choice only a leave changes the key. */
const DEFAULT_ROTATION: CallKeyRotation = 'LEAVE';
/** From this many devices in a call on, a join keeps the key; 0 = no limit. */
const DEFAULT_JOIN_LIMIT = 10;
const MAX_JOIN_LIMIT = 1000;

export interface CallKeyRotationValues {
    callKeyRotation: CallKeyRotation;
    callKeyRotationJoinLimit: number;
}

interface Props {
    rotation?: CallKeyRotation;
    joinLimit?: number;
    isLoading: boolean;
    onSave: (values: CallKeyRotationValues, options?: { onError?: () => void }) => void;
    /** Superadmin-only settings are never hidden, only disabled. */
    disabled?: boolean;
}

/** ORISO-Frontend#3128: when video and audio calls change their encryption keys. */
export const CallKeyRotationSettingsCard = ({
    rotation = DEFAULT_ROTATION,
    joinLimit = DEFAULT_JOIN_LIMIT,
    isLoading,
    onSave,
    disabled,
}: Props) => {
    const { t } = useTranslation();
    return (
        <CardEditable
            className={styles.card}
            variant="dialog"
            headerIcon={<VpnKeyOutlined />}
            help={callKeyRotationHelp}
            titleKey="globalSettings.callKeyRotation.title"
            subTitleKey="globalSettings.callKeyRotation.description"
            initialValues={{ callKeyRotation: rotation, callKeyRotationJoinLimit: joinLimit }}
            isLoading={isLoading}
            allowEdit={!isLoading && !disabled}
            editButtonPlacement="footer"
            onSave={(values: Partial<CallKeyRotationValues>, options) =>
                onSave(
                    {
                        callKeyRotation: values.callKeyRotation ?? DEFAULT_ROTATION,
                        callKeyRotationJoinLimit: Number(values.callKeyRotationJoinLimit ?? joinLimit),
                    },
                    options,
                )
            }
        >
            <MuiRadioGroupField
                className={styles.options}
                name="callKeyRotation"
                help="globalSettings.callKeyRotation.help"
                disabled={disabled}
                vertical
            >
                {CALL_KEY_ROTATIONS.map((value) => (
                    <MuiRadioGroupField.Radio key={value} value={value}>
                        {t(`globalSettings.callKeyRotation.option.${value}`)}
                    </MuiRadioGroupField.Radio>
                ))}
            </MuiRadioGroupField>
            <div className={styles.joinLimit}>
                <MuiNumberFormField
                    name="callKeyRotationJoinLimit"
                    label={t('globalSettings.callKeyRotation.joinLimit.label')}
                    helpText={t('globalSettings.callKeyRotation.joinLimit.help')}
                    disabled={disabled}
                    min={0}
                    inputProps={{ max: MAX_JOIN_LIMIT }}
                    rules={[{ required: true, type: 'integer', min: 0, max: MAX_JOIN_LIMIT }]}
                />
            </div>
        </CardEditable>
    );
};

export const CallKeyRotationSettingsCardContainer = () => {
    const { t } = useTranslation();
    const { isSuperAdmin } = useUserRoles();
    const { settings } = useAppConfigContext();
    const { mutate, isPending } = useSettingsAdminMutation();
    return (
        <CallKeyRotationSettingsCard
            rotation={settings.callKeyRotation}
            joinLimit={
                settings.callKeyRotationJoinLimit === undefined ? undefined : Number(settings.callKeyRotationJoinLimit)
            }
            isLoading={isPending}
            disabled={!isSuperAdmin}
            onSave={(values, options) =>
                mutate(values, {
                    // The settings PATCH rejects silently (`responseHandling: []`); this is the only failure signal.
                    onError: () => {
                        snackbar.error({ content: t('globalSettings.callKeyRotation.error.generic') });
                        options?.onError?.();
                    },
                })
            }
        />
    );
};
