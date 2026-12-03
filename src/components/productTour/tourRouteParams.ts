import getAgencyData from '../../api/agency/getAgencyData';

/** Placeholder a step route may carry: the first counselling centre the admin can see. */
export const FIRST_AGENCY_PARAM = ':firstAgencyId';

export type TourRouteResolver = (route: string) => Promise<string | undefined>;

/**
 * Resolves the placeholders in a step route against the admin's own data.
 * A tour about one centre (its legal texts, its go-live) runs on the first
 * centre of the admin's list; without a centre the step resolves to
 * `undefined` and is skipped like a missing target. One lookup per tour run.
 */
export const createTourRouteResolver = (
    loadFirstAgencyId: () => Promise<string | undefined> = async () => {
        const result = await getAgencyData({ current: 1, pageSize: 1 } as Parameters<typeof getAgencyData>[0]);
        const first = result?.data?.[0];
        return first?.id != null ? String(first.id) : undefined;
    },
): TourRouteResolver => {
    let firstAgencyId: Promise<string | undefined> | undefined;
    return async (route) => {
        if (!route.includes(FIRST_AGENCY_PARAM)) {
            return route;
        }
        firstAgencyId ??= loadFirstAgencyId().catch(() => undefined);
        const id = await firstAgencyId;
        return id ? route.replace(FIRST_AGENCY_PARAM, id) : undefined;
    };
};
