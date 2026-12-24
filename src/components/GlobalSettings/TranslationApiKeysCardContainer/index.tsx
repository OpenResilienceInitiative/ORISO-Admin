import { useTranslation } from 'react-i18next';
import { snackbar } from '../../Snackbar';
import { useTranslationKeys } from '../../../hooks/useTranslationKeys.hook';
import { useSetTranslationKey } from '../../../hooks/useSetTranslationKey.hook';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { TranslationApiKeysCard } from '../TranslationApiKeysCard';
import { TranslationProvider } from '../../../types/translation';
import { testTranslationKey } from '../../../api/tenant/translation';

/**
 * Container for the machine-translation API keys card: loads the masked keys (only for
 * superadmins — the endpoint is superadmin-only) and wires the save-per-provider mutation.
 * For non-superadmins the card renders visible-but-disabled (never hidden, ORISO rule).
 */
export const TranslationApiKeysCardContainer = () => {
    const { t } = useTranslation();
    const { isSuperAdmin } = useUserRoles();
    const { data: keys, isLoading } = useTranslationKeys(isSuperAdmin);
    const { mutateAsync, isPending, variables } = useSetTranslationKey();

    /** Rejects on failure, so the card keeps the typed key. */
    const handleSave = async (provider: TranslationProvider, apiKey: string) => {
        try {
            await mutateAsync({ provider, apiKey });
        } catch (error) {
            snackbar.error(t('legal.translation.settings.saveError'));
            throw error;
        }
        snackbar.success(t('legal.translation.settings.saved'));
    };

    return (
        <TranslationApiKeysCard
            keys={keys}
            isLoading={isSuperAdmin && isLoading}
            onSave={handleSave}
            savingProvider={isPending ? variables?.provider ?? null : null}
            disabled={!isSuperAdmin}
            onTest={testTranslationKey}
        />
    );
};

export default TranslationApiKeysCardContainer;
