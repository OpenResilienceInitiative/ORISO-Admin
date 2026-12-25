import { LabeledValue } from 'antd/lib/select';
import { CounselorData } from '../../types/counselor';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../fetchData';
import { agencyAdminEndpoint } from '../../appConfig';
import { AdminData } from '../../types/admin';
import { putAgenciesForAgencyAdmin } from '../agency/putAgenciesForAdmin';

export const editAgencyAdminData = async (id: string, formData: AdminData): Promise<AdminData> => {
    const { firstname, lastname, email, username, twoFactorAuth, contactEmail } = formData;

    const ids = ((formData.agencies as LabeledValue[])?.map(({ value }) => value) || []) as string[];
    await putAgenciesForAgencyAdmin(id, ids);

    return (
        fetchData({
            url: `${agencyAdminEndpoint}/${id}`,
            method: FETCH_METHODS.PUT,
            skipAuth: false,
            responseHandling: [
                FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE,
                FETCH_ERRORS.CONFLICT_WITH_RESPONSE,
                FETCH_ERRORS.CATCH_ALL,
            ],
            bodyData: JSON.stringify({
                firstname,
                lastname,
                email,
                username, // MATRIX MIGRATION: backend handles encoding
                twoFactorAuth,
                // Absent keeps the stored contact e-mail, "" clears it (PatchAdminDTO).
                ...(typeof contactEmail === 'string' ? { contactEmail: contactEmail.trim() } : {}),
            }),
        })
            .then((response) => response.json())
            // eslint-disable-next-line no-underscore-dangle
            .then((data: { _embedded: CounselorData }) => data?._embedded)
    );
};
