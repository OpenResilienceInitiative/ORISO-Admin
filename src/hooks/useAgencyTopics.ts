import { useTranslation } from 'react-i18next';
import { useAppConfigContext } from '../context/useAppConfig';
import type { TopicData } from '../types/topic';
import { normalizeLanguage } from '../utils/language';
import { useTenantTopics } from './useTenantTopics';
import { useTopicCatalogue } from './useTopicCatalogue';
import { useUserRoles } from './useUserRoles.hook';

/**
 * The active topics a counselling centre of the given Träger may offer (ORISO-Admin#1496).
 *
 * Topics belong to a Träger only with one domain per Träger. There the platform admin, who works
 * across Träger, reads the chosen Träger's topics from the catalogue. Everywhere else (a Träger or
 * centre admin, or one shared domain with one shared topic list) the caller's own list is correct.
 */
export const useAgencyTopics = (tenantId: string | number | null | undefined) => {
    const { settings } = useAppConfigContext();
    const { isSuperAdmin } = useUserRoles();
    const { i18n } = useTranslation();
    const language = normalizeLanguage(i18n?.language) || 'de';
    const perTraeger =
        Boolean(isSuperAdmin) &&
        settings.multitenancyEnabled === true &&
        settings.multitenancyWithSingleDomainEnabled !== true;

    const own = useTenantTopics(true, !perTraeger);
    const catalogue = useTopicCatalogue(perTraeger);

    if (!perTraeger) {
        return { perTraeger, data: own.data, isLoading: own.isLoading, isError: false, refetch: own.refetch };
    }

    const traeger = Number(tenantId);
    // A ConsultingTypeService that does not say who owns a topic yet: report it instead of an empty picker.
    const ownersUnknown =
        !!catalogue.data?.topics.length && catalogue.data.topics.every((topic) => topic.tenantId == null);
    const data: TopicData[] | undefined =
        catalogue.data && !ownersUnknown && traeger > 0
            ? catalogue.data.topics
                  .filter((topic) => Number(topic.tenantId) === traeger && topic.status === 'ACTIVE')
                  .map((topic) => ({
                      id: topic.id,
                      name: topic.name?.[language] || topic.name?.de || Object.values(topic.name ?? {})[0],
                      description: topic.description?.[language] || topic.description?.de || '',
                      internalIdentifier: topic.internalIdentifier ?? null,
                      status: topic.status,
                  }))
            : undefined;

    return {
        perTraeger,
        data,
        isLoading: catalogue.isLoading,
        isError: catalogue.isError || ownersUnknown,
        refetch: catalogue.refetch,
    };
};
