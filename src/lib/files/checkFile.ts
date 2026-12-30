import { imageSize } from 'image-size';
import { detectType, type Detection } from './detectType.ts';
import { ALLOWED_TYPES, LIMITS } from './limits.ts';
import type { StoredFile } from './storage.ts';

const { image } = LIMITS;

const getDimensions = (start: Uint8Array) => {
	try {
		const { width, height } = imageSize(start);

		return width && height ? { width, height } : null;
	} catch {
		return null;
	}
};

export type FileInfo = {
	contentType: string;
	width?: number;
	height?: number;
	detection: Detection;
};

/** What a file is, from its first 16 KB. */
export const getFileInfo = async (start: Uint8Array): Promise<FileInfo | { error: string }> => {
	const { contentType, ...detection } = await detectType(start);

	if (!contentType || !ALLOWED_TYPES.includes(contentType)) {
		return { error: 'Unsupported file type.' };
	}

	if (!image.types.includes(contentType)) {
		return { contentType, detection };
	}

	const dimensions = getDimensions(start);

	if (!dimensions) {
		return { error: "Couldn't read the image's width and height." };
	}

	if (dimensions.width > image.maxWidth || dimensions.height > image.maxHeight) {
		return {
			error: `The image is ${dimensions.width}x${dimensions.height}. Max is ${image.maxWidth}x${image.maxHeight}.`,
		};
	}

	return { contentType, ...dimensions, detection };
};

/** What the file in storage is, and whether it can stay there. */
export const checkStoredFile = async ({
	contentType,
	size,
	start,
}: StoredFile): Promise<(FileInfo & { size: number }) | { error: string }> => {
	const info = await getFileInfo(start);

	if ('error' in info) {
		return info;
	}

	if (contentType !== info.contentType) {
		return { error: `The file is ${info.contentType}, but was stored as ${contentType}.` };
	}

	return { ...info, size };
};
