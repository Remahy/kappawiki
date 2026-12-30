import { imageSize } from 'image-size';
import { detectType, type Detection } from './detectType.ts';
import { LIMITS } from './limits.ts';
import type { StoredFile } from './storage.ts';

const { image, video, audio, document } = LIMITS;
const ALLOWED_TYPES = [image, video, audio, document].flatMap(({ types }) => types);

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

/** Whether the file in storage really is what it was announced as. */
export const checkStoredFile = async (
	file: StoredFile,
	expectedType: string
): Promise<(FileInfo & { size: number }) | { error: string }> => {
	const info = await getFileInfo(file.start);

	if ('error' in info) {
		return info;
	}

	if (info.contentType !== expectedType) {
		return { error: `The file is ${info.contentType}, not ${expectedType}.` };
	}

	if (file.contentType !== expectedType) {
		return { error: `The file was stored as ${file.contentType}, not ${expectedType}.` };
	}

	return { ...info, size: file.size };
};
