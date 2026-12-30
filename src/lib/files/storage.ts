import {
	DeleteObjectCommand,
	GetObjectCommand,
	NoSuchKey,
	PutObjectCommand,
	S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const UPLOAD_LINK_SECONDS = 60 * 60;
/** How much of a file is needed to recognize it. */
export const CHECKED_BYTES = 16 * 1024;

export type StoredFile = { contentType?: string; size: number; start: Uint8Array };

type Settings = { endpoint: string; accessKeyId: string; secretAccessKey: string; bucket: string };

/** A file's name in storage is its hash. */
export const createStorage = ({ endpoint, bucket, ...credentials }: Settings) => {
	const s3 = new S3Client({
		region: 'auto',
		endpoint,
		// Local S3 mocks only take the bucket in the path, not as a subdomain.
		forcePathStyle: !endpoint.endsWith('.r2.cloudflarestorage.com'),
		credentials,
		responseChecksumValidation: 'WHEN_REQUIRED',
	});

	return {
		/** The link only works for a file with this exact type, size and hash. */
		getUploadUrl: (file: { hash: string; contentType: string; size: number }) =>
			getSignedUrl(
				s3,
				new PutObjectCommand({
					Bucket: bucket,
					Key: file.hash,
					ContentType: file.contentType,
					ContentLength: file.size,
					ChecksumSHA256: Buffer.from(file.hash, 'hex').toString('base64'),
				}),
				{
					expiresIn: UPLOAD_LINK_SECONDS,
					unhoistableHeaders: new Set(['x-amz-checksum-sha256']),
					signableHeaders: new Set(['content-type']),
				}
			),

		read: async (hash: string): Promise<StoredFile | null> => {
			try {
				const { Body, ContentRange, ContentType } = await s3.send(
					new GetObjectCommand({
						Bucket: bucket,
						Key: hash,
						Range: `bytes=0-${CHECKED_BYTES - 1}`,
					})
				);
				// "bytes 0-16383/52100"
				const size = Number(ContentRange?.split('/')[1]);

				if (!Body || !size) {
					throw new Error(`Storage sent no content or size for ${hash}.`);
				}

				return { contentType: ContentType, size, start: await Body.transformToByteArray() };
			} catch (err) {
				if (err instanceof NoSuchKey) {
					return null;
				}
				throw err;
			}
		},

		delete: async (hash: string) => {
			await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: hash }));
		},
	};
};
