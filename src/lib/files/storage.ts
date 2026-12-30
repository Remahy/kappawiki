import {
	DeleteObjectCommand,
	GetObjectCommand,
	NoSuchKey,
	PutObjectCommand,
	S3Client,
	S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const UPLOAD_LINK_SECONDS = 60 * 60;
/** How much of a file is needed to recognize it. */
export const CHECKED_BYTES = 16 * 1024;

type NewFile = { hash: string; contentType: string; size: number };
export type StoredFile = { contentType?: string; size: number; start: Uint8Array };

type Settings = {
	endpoint: string;
	accessKeyId: string;
	secretAccessKey: string;
	bucket: string;
	clearCache?: (hash: string) => Promise<void>;
};

export type Storage = ReturnType<typeof createStorage>;

/** A file's name in storage is its hash. */
export const createStorage = ({
	endpoint,
	bucket,
	clearCache = () => Promise.resolve(),
	...credentials
}: Settings) => {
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
		getUpload: async ({ hash, contentType, size }: NewFile) => {
			const checksum = Buffer.from(hash, 'hex').toString('base64');
			const url = await getSignedUrl(
				s3,
				new PutObjectCommand({
					Bucket: bucket,
					Key: hash,
					ContentType: contentType,
					ContentLength: size,
					ChecksumSHA256: checksum,
				}),
				{
					expiresIn: UPLOAD_LINK_SECONDS,
					unhoistableHeaders: new Set(['x-amz-checksum-sha256']),
					signableHeaders: new Set(['content-type']),
				}
			);

			return {
				url,
				headers: { 'content-type': contentType, 'x-amz-checksum-sha256': checksum },
			};
		},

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
				// An empty file has no first bytes.
				if (err instanceof S3ServiceException && err.name === 'InvalidRange') {
					return { size: 0, start: new Uint8Array() };
				}
				throw err;
			}
		},

		/** Removes the copies that people can still get after `delete`. */
		clearCache,

		delete: async (hash: string) => {
			await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: hash }));
		},
	};
};
