import util from 'node:util';
import { fileTypeFromBuffer } from 'file-type';
import type { MagikaNode } from 'magika/node';

export type Detection = { source: 'file-type' | 'magika'; label: string; score?: number };

/** What Microsoft Office used before .docx, .xlsx and so on. */
const OLD_OFFICE_FILE = 'application/x-cfb';

const MAGIKA_TYPES: Record<string, string> = {
	txt: 'text/plain',
	csv: 'text/csv',
	markdown: 'text/markdown',
	vtt: 'text/vtt',
	mp3: 'audio/mpeg',
	doc: 'application/msword',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

// @tensorflow/tfjs-node still calls this, Node 23 removed it.
Object.assign(util, {
	isNullOrUndefined: (value: unknown) => value === null || value === undefined,
});

let loading: Promise<MagikaNode> | null = null;

const loadMagika = async () => {
	const { MagikaNode } = await import('magika/node');

	// See magika/README.md.
	return MagikaNode.create({
		modelPath: 'magika/model.json',
		modelConfigPath: 'magika/config.min.json',
	});
};

/** Takes about half a second and 160 MB of memory the first time. */
export const getMagika = () => {
	loading ??= loadMagika().catch((err: unknown) => {
		loading = null;
		throw err;
	});

	return loading;
};

export const detectType = async (
	start: Uint8Array
): Promise<Detection & { contentType: string | null }> => {
	const found = await fileTypeFromBuffer(start);

	if (found && found.mime !== OLD_OFFICE_FILE) {
		return { contentType: found.mime, source: 'file-type', label: found.ext };
	}

	const magika = await getMagika();
	const { output, score } = (await magika.identifyBytes(start)).prediction;

	return {
		contentType: MAGIKA_TYPES[output.label] ?? null,
		source: 'magika',
		label: output.label,
		score,
	};
};
