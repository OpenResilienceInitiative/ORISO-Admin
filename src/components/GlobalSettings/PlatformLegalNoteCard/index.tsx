import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    getPlatformLegalNote,
    updatePlatformLegalNote,
    PlatformLegalNote,
} from '../../../api/tenant/platformLegalNote';
import { useAdminFeedback } from '../../../hooks/useAdminFeedback';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { MODULE_LANGUAGES } from '../../ConversationModules/conversationModule';
import { CardEditable } from '../../CardEditable';
import { LanguageRadioGroup } from '../../Journeys/LanguageTabs';
import { MuiMultilineFormField } from '../../mui/MuiFormField';
import styles from './styles.module.scss';

/** Same bound as the TenantService. */
export const PLATFORM_LEGAL_NOTE_MAX_LENGTH = 4000;

export const PLATFORM_LEGAL_NOTE_KEY = 'platform-legal-note';

const KINDS = ['imprint', 'dataProtection'] as const;

interface Props {
    /** Stored notes; undefined while loading or when they could not be read. */
    value?: PlatformLegalNote;
    isLoading?: boolean;
    /** A save is running. The form stays mounted, so a failed save keeps the draft. */
    isSaving?: boolean;
    /** The stored notes could not be read, so saving would overwrite them blindly. */
    loadFailed?: boolean;
    onSave: (note: PlatformLegalNote, options?: { onError?: () => void; onSuccess?: () => void }) => void;
    /** ORISO rule: superadmin-only settings are never hidden, only disabled. */
    disabled?: boolean;
}

/**
 * The form reads its initial values once. Newer stored notes are taken over only while nobody is
 * editing or saving, so neither a background refetch nor a failed save loses the draft;
 * cancelling shows them.
 */
const StoredNotes = ({ value, hold, reset }: { value?: PlatformLegalNote; hold: boolean; reset: () => void }) => {
    const shown = useRef(JSON.stringify(value));
    useEffect(() => {
        const stored = JSON.stringify(value);
        if (hold || stored === shown.current) return;
        shown.current = stored;
        reset();
    }, [hold, reset, value]);
    return null;
};

/**
 * ORISO-Admin#698: the platform operator's own short imprint and data protection note, shown on the
 * login screen before a Beratungsstelle is chosen. Not the legal documents Träger adopt: those are
 * maintained in the legal editors. An empty language shows the text shipped with the app.
 */
export const PlatformLegalNoteCard = ({ value, isLoading, isSaving, loadFailed, onSave, disabled }: Props) => {
    const { t } = useTranslation();
    const [language, setLanguage] = useState<string>(MODULE_LANGUAGES[0]);
    // Set in the same update that closes the card on save; `isSaving` arrives a tick later.
    const [submitting, setSubmitting] = useState(false);

    return (
        <CardEditable
            variant="dialog"
            headerIcon={<GavelOutlinedIcon />}
            titleKey="globalSettings.platformLegalNote.title"
            subTitleKey="globalSettings.platformLegalNote.description"
            initialValues={{ imprint: value?.imprint ?? {}, dataProtection: value?.dataProtection ?? {} }}
            isLoading={isLoading}
            allowEdit={!disabled && !isLoading && !isSaving && !loadFailed}
            editButtonPlacement="footer"
            note={{
                icon: <PublicOutlinedIcon />,
                text: t(
                    loadFailed ? 'globalSettings.platformLegalNote.loadError' : 'globalSettings.platformLegalNote.help',
                ),
            }}
            onSave={(values: PlatformLegalNote, options) => {
                setSubmitting(true);
                onSave(values, {
                    onSuccess: () => setSubmitting(false),
                    onError: () => {
                        options?.onError?.();
                        setSubmitting(false);
                    },
                });
            }}
        >
            {({ form, editing }) => (
                <div className={styles.content}>
                    <StoredNotes value={value} hold={editing || submitting} reset={() => form.resetFields()} />
                    <LanguageRadioGroup
                        label={t('globalSettings.platformLegalNote.language')}
                        value={language}
                        onChange={setLanguage}
                        options={MODULE_LANGUAGES.map((code) => ({
                            language: code,
                            state: t(
                                KINDS.some((kind) => value?.[kind]?.[code]?.trim())
                                    ? 'globalSettings.platformLegalNote.maintained'
                                    : 'globalSettings.platformLegalNote.default',
                            ),
                        }))}
                    />
                    {/* Every language stays mounted, so saving sends all of them. */}
                    {MODULE_LANGUAGES.map((code) => (
                        <div key={code} className={styles.fields} hidden={code !== language}>
                            {KINDS.map((kind) => (
                                <MuiMultilineFormField
                                    key={kind}
                                    name={[kind, code]}
                                    label={t(`globalSettings.platformLegalNote.${kind}`)}
                                    minRows={4}
                                    inputProps={{ maxLength: PLATFORM_LEGAL_NOTE_MAX_LENGTH }}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </CardEditable>
    );
};

export const PlatformLegalNoteCardContainer = () => {
    const { t } = useTranslation();
    const { isSuperAdmin } = useUserRoles();
    const { notification } = useAdminFeedback();
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: [PLATFORM_LEGAL_NOTE_KEY],
        queryFn: getPlatformLegalNote,
        enabled: isSuperAdmin,
        // A new answer rebuilds the form: never fetch underneath an open draft, and
        // start every visit from a fresh read.
        staleTime: Infinity,
        gcTime: 0,
        refetchOnReconnect: false,
        refetchOnWindowFocus: false,
    });
    const mutation = useMutation({
        mutationFn: updatePlatformLegalNote,
        onSuccess: (stored) => {
            queryClient.setQueryData([PLATFORM_LEGAL_NOTE_KEY], stored);
            notification.success({ message: t('tenants.message.settingsUpdate'), duration: 3 });
        },
    });

    return (
        <PlatformLegalNoteCard
            value={query.data}
            isLoading={isSuperAdmin && query.isLoading}
            isSaving={mutation.isPending}
            loadFailed={query.isError}
            disabled={!isSuperAdmin}
            onSave={(note, options) =>
                mutation.mutate(note, {
                    onSuccess: () => options?.onSuccess?.(),
                    onError: () => {
                        notification.error({ message: t('globalSettings.platformLegalNote.saveError') });
                        options?.onError?.();
                    },
                })
            }
        />
    );
};
