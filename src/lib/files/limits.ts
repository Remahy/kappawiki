const MIB = 1024 ** 2;
const GIB = 1024 ** 3;

/** The wikis read these once, when they start. */
export const LIMITS = {
	image: {
		types: ['image/gif', 'image/jpeg', 'image/png', 'image/webp'],
		maxBytes: 25 * MIB,
		maxWidth: 10_000,
		maxHeight: 10_000,
	},
	video: {
		types: ['video/mp4', 'video/webm'],
		maxBytes: 1 * GIB,
	},
	audio: {
		types: ['audio/aac', 'audio/mpeg', 'audio/webm'],
		maxBytes: 25 * MIB,
	},
	document: {
		types: [
			'text/plain',
			'text/csv',
			'text/markdown',
			'text/vtt',
			'application/msword',
			'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
		],
		maxBytes: 10 * MIB,
	},
	moderatorMaxBytes: 5 * GIB,
};

const { image, video, audio, document } = LIMITS;
const GROUPS = [image, video, audio, document];

export const ALLOWED_TYPES = GROUPS.flatMap(({ types }) => types);

export const getMaxBytes = (contentType: string, isModerator: boolean) =>
	isModerator
		? LIMITS.moderatorMaxBytes
		: (GROUPS.find(({ types }) => types.includes(contentType))?.maxBytes ?? 0);
