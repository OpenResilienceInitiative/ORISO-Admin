import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { JourneyConflictError, JourneyRejectedError } from '../../components/Journeys/journeyStore';
import { fetchData } from '../fetchData';
import { httpJourneyStore, JourneyImageRejectedError, uploadJourneyImage } from './journeys';

vi.mock('../fetchData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../fetchData')>()),
    fetchData: vi.fn(),
}));

const fetchMock = vi.mocked(fetchData);
const ENTRY_URL = expect.stringMatching(/\/service\/useradmin\/journeys\/registration-entry$/);
const multiple = { topicSelection: 'multiple' as const, topicsTitle: { de: 'Welche Probleme?' } };

describe('the registration entry over HTTP (ADR-040)', () => {
    beforeEach(() => fetchMock.mockReset());

    it('loads the stored entry with its version', async () => {
        fetchMock.mockResolvedValue({ version: 3, entry: multiple });
        await expect(httpJourneyStore.loadEntry()).resolves.toEqual({ version: 3, entry: multiple });
        expect(fetchMock).toHaveBeenCalledWith(expect.objectContaining({ url: ENTRY_URL, method: 'GET' }));
    });

    it('takes an empty answer as the default entry at version 0', async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
        await expect(httpJourneyStore.loadEntry()).resolves.toEqual({
            version: 0,
            entry: { topicSelection: 'single' },
        });
    });

    it('saves with the version it read and answers what was stored', async () => {
        fetchMock.mockResolvedValue(Response.json({ version: 4, entry: multiple }));
        await expect(httpJourneyStore.saveEntry(multiple, 3)).resolves.toEqual({ version: 4, entry: multiple });
        expect(fetchMock).toHaveBeenCalledWith(
            expect.objectContaining({
                url: ENTRY_URL,
                method: 'PUT',
                bodyData: JSON.stringify({ version: 3, entry: multiple }),
            }),
        );
    });

    it('turns a stale version into a conflict and a refused entry into a rejection', async () => {
        fetchMock.mockRejectedValueOnce(
            Response.json({ error: 'JOURNEY_CHANGED', currentVersion: 5 }, { status: 409 }),
        );
        await expect(httpJourneyStore.saveEntry(multiple, 3)).rejects.toEqual(new JourneyConflictError(5));
        fetchMock.mockRejectedValueOnce(Response.json({ error: 'topicsTitle.xx' }, { status: 400 }));
        await expect(httpJourneyStore.saveEntry(multiple, 3)).rejects.toBeInstanceOf(JourneyRejectedError);
    });
});

describe('uploading a picture for the screen after the registration', () => {
    beforeEach(() => fetchMock.mockReset());

    it('posts the file as the multipart field file and answers the stored image', async () => {
        const stored = {
            id: '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b',
            contentType: 'image/webp',
            width: 1200,
            height: 900,
        };
        fetchMock.mockResolvedValueOnce(stored);
        await expect(uploadJourneyImage(new Blob(['x'], { type: 'image/webp' }), 'bild.webp')).resolves.toEqual(stored);
        const [{ url, method, bodyData }] = fetchMock.mock.calls[0];
        expect(url).toMatch(/\/service\/useradmin\/journeys\/images$/);
        expect(method).toBe('POST');
        const file = (bodyData as FormData).get('file') as File;
        expect(file.name).toBe('bild.webp');
    });

    it("turns a refusal into the server's reason", async () => {
        fetchMock.mockRejectedValueOnce(Response.json({ error: 'image too large' }, { status: 400 }));
        const refusal = uploadJourneyImage(new Blob(['x']), 'a.png');
        await expect(refusal).rejects.toBeInstanceOf(JourneyImageRejectedError);
        await expect(refusal).rejects.toMatchObject({ reason: 'image too large', refusal: 'size' });
    });
});
