# Files API

Wikis can store their files on KappaWiki instead of in a bucket of their own. All wikis then share one list of files.

Every request except `limits` needs the wiki's ID and secret from `npm run register-wikis` (`AUTH_KAPPA_ID` and `AUTH_KAPPA_SECRET`), so it has to come from the wiki's server:

```
Authorization: Basic base64(<ID>:<secret>)
```

Requests and answers are JSON. Send `Accept: application/json` too, or errors can come back as a web page. When something is wrong, the answer is `{ "status": 422, "message": "Unsupported file type." }`, with one of these:

| Status | Meaning                                                       |
| ------ | ------------------------------------------------------------- |
| `400`  | The request is wrong.                                         |
| `401`  | Unknown wiki or wrong secret.                                 |
| `404`  | The wiki or KappaWiki doesn't have the file.                  |
| `409`  | The file hasn't been uploaded yet, or the list is incomplete. |
| `422`  | The file is refused. The message can be shown to people.      |
| `503`  | KappaWiki has no file storage.                                |

To upload a file:

1. The wiki's server claims it with `claim`, and gets a link.
2. The browser uploads the file to that link.
3. The wiki's server calls `confirm`.

If KappaWiki already has the file, `claim` is enough. The storage bucket has to allow uploads from the wiki's address (CORS).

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

## `POST /api/files/claim`

Adds a file to the wiki's files. Takes everything that `check` takes and does the same checks, so there is no need to call `check` first. Also takes:

```json
{
	"contentId": "cmb1x2y3z",
	"name": "forsenE",
	"isNSFW": false,
	"uploaderId": "kJ2n…",
	"authorId": "cm9a8b7c6"
}
```

- `contentId`: the file's ID on the wiki. KappaWiki links to `/content/<contentId>` on the wiki.
- `name`: the file's name on the wiki, at most 255 characters.
- `isNSFW`: can be left out.
- `uploaderId`: the uploader's KappaWiki ID (`sub` in the login). Can be left out. An ID that doesn't exist is ignored.
- `authorId`: the uploader's ID on the wiki. Can be left out. KappaWiki keeps it when they delete their account, so it must not say who they are.

The answer is the one from `check`, and:

```json
{
	"isNSFW": false,
	"upload": {
		"url": "https://…",
		"headers": { "content-type": "image/png", "x-amz-checksum-sha256": "n4bQ…" }
	}
}
```

- `isNSFW`: also `true` if another wiki marked the file.
- `upload`: `null` if KappaWiki already has the file. Otherwise, send the file to `url` with `PUT` and these `headers`. The link works for an hour, and only for this exact file.

Claiming a file again replaces the wiki's earlier claim and gives a new link.

## `POST /api/files/confirm`

Checks the uploaded file. Until then, it doesn't count as stored.

```json
{ "hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08" }
```

The answer has `contentType`, `width`, `height` and `detection`, like the one from `check`. A file that is refused (`422`) is deleted, together with the claim. Confirming a file twice does no harm.

A claim that isn't confirmed within 24 hours is removed, unless the file was uploaded after all.

## `POST /api/files/add`

Adds a file that KappaWiki already has, for example from another wiki. Unlike `claim`, it doesn't need the file itself.

```json
{
	"hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
	"contentId": "cmb1x2y3z",
	"uploaderId": "kJ2n…",
	"authorId": "cm9a8b7c6"
}
```

`uploaderId` and `authorId` are whoever added it, and can be left out. `name` and `isNSFW` can be sent too, like in `claim`. Without a `name`, the file keeps the name from the wiki that had it first.

```json
{
	"contentType": "image/png",
	"size": 52100,
	"width": 640,
	"height": 480,
	"detection": { "source": "file-type", "label": "png" },
	"name": "forsenE",
	"isNSFW": false
}
```

## `POST /api/files/update`

Changes the file's name or NSFW mark, only on this wiki. Takes the `hash`, and `name`, `isNSFW` or both. The answer has the new `name` and `isNSFW`.

## `POST /api/files/release`

Removes a file from the wiki's files. Other wikis keep it. Takes the `hash`.

A file that no wiki uses anymore is deleted after 30 days, or later if a wiki with files here hasn't sent its full `list` yet. Until then, it can still be claimed or added again.

The answer is `{ "isReleased": true }`, or `false` if the wiki didn't have the file.

## `POST /api/files/search`

Finds files on the other wikis that this wiki doesn't have yet. To use one, `add` it.

```json
{
	"query": "forsen",
	"types": ["image"],
	"order": "newest",
	"after": null
}
```

- `query`: part of the name, or the whole hash. Without it, all files are listed.
- `types`: `image`, `video`, `audio` or `document`. Without it, all types.
- `order`: `newest` (default) or `oldest`.
- `after`: the `next` from the previous answer, for the next page.

```json
{
	"files": [
		{
			"hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
			"name": "forsenE",
			"contentType": "image/png",
			"size": 52100,
			"width": 640,
			"height": 480,
			"isNSFW": false,
			"createdAt": "2026-12-30T10:00:00.000Z",
			"wikis": [{ "name": "forsen.wiki", "url": "https://forsen.wiki" }]
		}
	],
	"next": null
}
```

There are 50 files on a page. `next` is `null` on the last one.

## `POST /api/files/list`

Sends all files that the wiki has, so that both lists stay the same. Do this once a day, and once before the wiki's first upload if it already has files in the bucket.

Send up to 100 files at a time:

```json
{
	"startedAt": null,
	"files": [
		{
			"hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
			"contentId": "cmb1x2y3z",
			"name": "forsenE",
			"isNSFW": false,
			"uploaderId": "kJ2n…",
			"authorId": "cm9a8b7c6",
			"createdAt": "2026-03-24T10:00:00.000Z"
		}
	]
}
```

- `startedAt`: `null` in the first request. After that, the `startedAt` from the first answer.
- The rest is like in `claim`, and replaces what KappaWiki had for this wiki. `createdAt` is when the wiki got the file.

```json
{
	"startedAt": "2026-12-30T10:00:00.000Z",
	"missing": [],
	"blocked": [],
	"refused": [{ "hash": "…", "message": "Unsupported file type." }]
}
```

- `missing`: files that aren't in the bucket. They are left out.
- `blocked`: which of the `missing` files were taken down by an admin of KappaWiki, as `{ "hash": "…", "reason": "…" }`. They can't be uploaded again, so the wiki should remove them.
- `refused`: files that couldn't be uploaded today. The wiki keeps them, but other wikis can't find or add them.

If a request fails, send it again or start over.

## `POST /api/files/list/finish`

Ends the list, and removes the files that weren't in it from the wiki's files. Other wikis keep them. Files that were added during the list, or in the hour before it, stay.

```json
{ "startedAt": "2026-12-30T10:00:00.000Z", "total": 1200 }
```

- `total`: how many files were sent, without the `missing` ones. If fewer arrived, the answer is `409` and nothing is removed.

The answer is `{ "removed": 3 }`. A wiki without files sends one empty list and finishes it with a `total` of 0.
