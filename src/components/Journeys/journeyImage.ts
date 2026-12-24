export const JOURNEY_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const JOURNEY_IMAGE_MAX_BYTES = 1024 * 1024;
export const JOURNEY_IMAGE_MAX_EDGE = 1600;
const WEBP_QUALITY = 0.85;

export const isJourneyImageType = (type: string) => JOURNEY_IMAGE_TYPES.some((allowed) => allowed === type);

/** The size the picture is sent in, or `undefined` when the original goes as it is. */
export const shrunkSize = (
    width: number,
    height: number,
    bytes: number,
): { width: number; height: number } | undefined => {
    const longer = Math.max(width, height);
    if (bytes <= JOURNEY_IMAGE_MAX_BYTES && longer <= JOURNEY_IMAGE_MAX_EDGE) return undefined;
    const scale = Math.min(1, JOURNEY_IMAGE_MAX_EDGE / longer);
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

const webpName = (name: string) => `${name.replace(/\.[^.]*$/, '') || 'bild'}.webp`;

const encodeWebp = (bitmap: ImageBitmap, size: { width: number; height: number }) =>
    new Promise<Blob>((resolve, reject) => {
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext('2d');
        if (!context) {
            reject(new Error('NO_CANVAS'));
            return;
        }
        context.drawImage(bitmap, 0, 0, size.width, size.height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('NO_WEBP'))), 'image/webp', WEBP_QUALITY);
    });

/** What goes to the server: the original, or a WebP of at most 1600 px when it is larger than allowed. */
export const prepareJourneyImage = async (file: File): Promise<{ blob: Blob; name: string }> => {
    const bitmap = await createImageBitmap(file);
    try {
        const size = shrunkSize(bitmap.width, bitmap.height, file.size);
        if (!size) return { blob: file, name: file.name };
        return { blob: await encodeWebp(bitmap, size), name: webpName(file.name) };
    } finally {
        bitmap.close();
    }
};
