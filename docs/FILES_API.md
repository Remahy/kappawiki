# Files API

Wikis can store their files on KappaWiki instead of in a bucket of their own. All wikis then share one list of files.

Every request except `limits` needs the wiki's ID and secret from `npm run register-wikis` (`AUTH_KAPPA_ID` and `AUTH_KAPPA_SECRET`), so it has to come from the wiki's server:

```
Authorization: Basic base64(<ID>:<secret>)
```

Requests and answers are JSON. When something is wrong, the answer is `{ "status": 422, "message": "Unsupported file type." }`, with one of these:

| Status | Meaning                                                  |
| ------ | -------------------------------------------------------- |
| `400`  | The request is wrong.                                    |
| `401`  | Unknown wiki or wrong secret.                            |
| `422`  | The file is refused. The message can be shown to people. |
| `503`  | KappaWiki has no file storage.                           |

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

## `POST /api/files/check`

What a file is, and whether it can be uploaded. Saves nothing.

```json
{
	"hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
	"size": 52100,
	"start": "iVBORw0KGgo…",
	"isModerator": false
}
```

- `hash`: SHA-256 of the file, in lowercase hex.
- `start`: the first 16,384 bytes in Base64, or the whole file if it is smaller.
- `isModerator`: whether the uploader is a moderator on the wiki. Can be left out.

```json
{
	"isStored": false,
	"contentType": "image/png",
	"width": 640,
	"height": 480,
	"detection": { "source": "file-type", "label": "png" }
}
```

- `isStored`: whether KappaWiki already has the file. Then it doesn't have to be uploaded, and no limits apply.
- `width` and `height`: `null` if it isn't an image.
- `detection`: how the type was recognized, by `file-type` or `magika`.
