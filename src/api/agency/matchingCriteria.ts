import { agencyEndpointBase } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../fetchData';
import { EMPTY_CRITERIA, type MatchingCriteria } from '../../components/Journeys/stepConditions';

const urlOf = (agencyId: number | string) => `${agencyEndpointBase}/${encodeURIComponent(agencyId)}/matching`;

const asCriteria = (answer: unknown): MatchingCriteria => {
    const value = answer as Partial<MatchingCriteria> | undefined;
    return {
        match: value?.match === 'any' ? 'any' : 'all',
        rules: Array.isArray(value?.rules) ? value.rules : [],
    };
};

/** The matching criteria of a Beratungsstelle (ADR-040 decision 11); none stored reads as none. */
export const getMatchingCriteria = async (agencyId: number | string): Promise<MatchingCriteria> => {
    const answer = await fetchData({
        url: urlOf(agencyId),
        method: FETCH_METHODS.GET,
        skipAuth: false,
        // The tile says itself that the criteria could not be loaded; no extra toast.
        responseHandling: [FETCH_ERRORS.CATCH_ALL_SILENT],
    });
    return answer instanceof Response ? EMPTY_CRITERIA : asCriteria(answer);
};

export const putMatchingCriteria = async (agencyId: number | string, criteria: MatchingCriteria) => {
    await fetchData({
        url: urlOf(agencyId),
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(criteria),
        responseHandling: [FETCH_ERRORS.CATCH_ALL],
    });
};
