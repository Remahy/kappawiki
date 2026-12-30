/** A file's page on a wiki, see docs/FILES_API.md. */
export const getWikiFileURL = (wikiURL: string | null, contentId: string) =>
	`${wikiURL ?? ''}/content/${encodeURIComponent(contentId)}`;
