import { FETCH_ERRORS, FETCH_METHODS, fetchData, FETCH_SUCCESS } from '../fetchData';
import { agencyEndpointBase } from '../../appConfig';
import { AgencyData } from '../../types/agency';
import updateAgencyType from './updateAgencyType';
import getConsultingType4Tenant from '../consultingtype/getConsultingType4Tenant';
import updateAgencyPostCodeRange from './updateAgencyPostCodeRange';
import { normalizeTopicIds } from './normalizeTopicIds';
import { stripAgencyAdminControls } from './stripAgencyAdminControls';
import { assignAgencyToConsultants } from './assignAgencyToConsultants';

/**
 * update agency
 * @param agencyModel - agency data from backend
 * @param formInput - input data from form
 * @return data
 */
export const updateAgencyData = async (
    agencyModel: AgencyData,
    formInput: AgencyData,
    /** Called once the main PUT is accepted. */
    onMainWritten?: (saved: AgencyData) => void,
) => {
    const agencyId = agencyModel.id;
    if (agencyId == null) {
        throw Error('agency id must be set');
    }

    // Reject an incomplete range selection before type or counsellor preparation writes.
    const postCodes =
        formInput.postCodeRangesActive === false ? [{ from: '00000', until: '99999' }] : formInput.postCodes;
    if (formInput.postCodeRangesActive === true && !postCodes?.length) {
        throw new Error('Selected postal-code ranges are missing');
    }

    // Same absent-vs-empty rule as `topicIds` and `online` below: `updateAgencyType` itself skips
    // the `/changetype` call for a patch that carries no `teamAgency` field, and normalises both
    // sides before comparing so an unchanged type cannot produce a 409.
    await updateAgencyType(agencyModel, formInput);

    const consultingTypeId =
        formInput.consultingType !== null ? parseInt(formInput.consultingType, 10) : await getConsultingType4Tenant();

    // ADR-014: topicIds may arrive as a multi-select Option[], a lone Option, a string[], or the
    // backend `topics` shape — normalise all of them to the string[] the API expects.
    //
    // Absent is NOT the same as empty. The picker only renders once the topic list loaded
    // (`topics?.length > 0 &&` in AgencySettings), and narrow card patches carry no topic data at
    // all. Sending [] in those cases tells the backend to clear every department — which deletes
    // the agency_topic rows and, with them, each department's published Impressum and
    // Datenschutzerklärung. Omitting the key makes AgencyTopicMergeService keep the existing links.
    //
    // A present `topicIds` key is the user's choice, even when the cleared single-select left it
    // undefined: that clears the topic ([]). Only without the key do the stored `topics` stand in,
    // or a cleared select would resend the old topic (ORISO-Frontend#2926).
    const hasTopicIdsKey = formInput != null && 'topicIds' in formInput;
    const hasTopicField = hasTopicIdsKey || formInput?.topics !== undefined;
    const topicIds = hasTopicField
        ? normalizeTopicIds(hasTopicIdsKey ? formInput.topicIds : formInput.topics)
        : undefined;

    const agencyDataRequestBody = {
        name: formInput.name,
        description: formInput.description,
        ...(hasTopicField ? { topicIds } : {}),
        postcode: formInput.postcode,
        city: formInput.city,
        street: formInput.street,
        houseNumber: formInput.houseNumber,
        floorBuilding: formInput.floorBuilding,
        country: formInput.country,
        phone: formInput.phone,
        phoneSecondary: formInput.phoneSecondary,
        email: formInput.email,
        openingHours: formInput.openingHours,
        consultingType: consultingTypeId,
        teamAgency: formInput.teamAgency,
        // Same absent-vs-empty trap as `topicIds` above: a narrow card patch (publishing a
        // department's legal document, for one) carries no `online` field, and `!undefined`
        // is `true` — which asserted `offline: true` and quietly pulled the agency out of
        // registration. Omitting the key leaves the stored visibility alone (ORISO-Admin#715).
        ...(formInput.online !== undefined ? { offline: !formInput.online } : {}),
        external: false,
        demographics: formInput.demographics,
        counsellingRelations: formInput.counsellingRelations,
        dataProtection: formInput.dataProtection,
        content: formInput.content,
        agencyLogo: formInput.agencyLogo,
        // Omitting `settings` keeps the stored value backend-side; the injected platform
        // controls must never be echoed back (super-admin-only update path).
        ...(formInput.settings ? { settings: stripAgencyAdminControls(formInput.settings) } : {}),
    };

    // Assign picked counsellors BEFORE the PUT: AgencyService rejects offline=false for an
    // agency without counsellors, so "first counsellor + visible" in one save needs them
    // attached first (#1069). Absent-vs-empty applies: a narrow card patch carries no
    // `consultantIds` and must leave assignments alone. Additive — empty means "nothing picked".
    let consultantAssignmentFailed = false;
    if (formInput.consultantIds?.length > 0) {
        try {
            await assignAgencyToConsultants(agencyId, formInput.consultantIds);
        } catch {
            consultantAssignmentFailed = true;
        }
    }

    // AgencyService requires persisted coverage before accepting offline=false. The all-areas
    // choice unmounts the range inputs, so postCodes can be absent even on a registration save.
    // POST replaces coverage transactionally; DELETE then POST can leave the centre with no rows.
    if (postCodes !== undefined) {
        await updateAgencyPostCodeRange(agencyId, postCodes, 'POST');
    }

    return fetchData({
        url: `${agencyEndpointBase}/${agencyModel.id}`,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        responseHandling: [FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE, FETCH_ERRORS.CATCH_ALL, FETCH_SUCCESS.CONTENT],
        bodyData: JSON.stringify(agencyDataRequestBody),
    }).then(async (response) => {
        // eslint-disable-next-line no-underscore-dangle
        const updatedAgency = response?._embedded;
        onMainWritten?.(updatedAgency);

        // The agency is saved either way; the caller warns on this flag.
        return consultantAssignmentFailed ? { ...updatedAgency, consultantAssignmentFailed: true } : updatedAgency;
    });
};
