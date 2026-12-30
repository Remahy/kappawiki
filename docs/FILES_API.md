# Files API

Wikis can store their files on KappaWiki instead of in a bucket of their own. All wikis then share one list of files.

## `GET /api/files/limits`

Shows what can be uploaded.

```json
{
	"image": {
		"types": ["image/gif", "image/jpeg", "image/png", "image/webp"],
		"maxBytes": 26214400,
		"maxWidth": 10000,
		"maxHeight": 10000
	},
	"video": { "types": ["video/mp4", "video/webm"], "maxBytes": 1073741824 },
	"audio": { "types": ["audio/aac", "audio/mpeg", "audio/webm"], "maxBytes": 26214400 },
	"document": { "types": ["text/plain", "text/csv", "…"], "maxBytes": 10485760 },
	"moderatorMaxBytes": 5368709120
}
```

`moderatorMaxBytes` replaces every `maxBytes` for the wiki's moderators.

Read this once when the wiki starts, and use it for the wiki's own checks and to show people the limits. If KappaWiki can't be reached or answers `503` (it has no file storage), try again later and keep uploads off until then.

The limits are set in `src/lib/files/limits.ts`. After changing them, deploy KappaWiki and restart the wikis.
