type Settings = { apiToken: string; zoneId: string };

/** Removes Cloudflare's copies of a file, resized ones included. */
export const clearCache = async (
	{ apiToken, zoneId }: Settings,
	url: string,
	wikiOrigins: string[]
) => {
	// https://developers.cloudflare.com/api/resources/cache/methods/purge/
	const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
		method: 'POST',
		headers: { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' },
		body: JSON.stringify({
			files: [
				{ url },
				// Cloudflare keeps another copy for every site that loads the file with an Origin, like videos.
				...wikiOrigins.map((origin) => ({ url, headers: { Origin: origin } })),
			],
		}),
		signal: AbortSignal.timeout(3000),
	});

	if (!res.ok) {
		throw new Error(`Cloudflare did not clear its cache (${res.status}): ${await res.text()}`);
	}
};
