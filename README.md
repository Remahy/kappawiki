# kappawiki

The login server for the wikis, at kappa.wiki.

## Developing

Create an application at https://dev.twitch.tv/console with the redirect URL `http://localhost:5174/api/auth/callback/twitch`.

```sh
npm install
cp .env.development.example .env # then fill it in
podman compose up -d postgres # or docker compose
npm run prisma:migrate-deploy
```

Then start a dev server:

```sh
npm run dev
```

After changing Better Auth's plugins, run `npm run auth:generate`, `npm run prisma:migrate-dev` and `npm run prisma:generate`.

### Files

Files go to a local S3 mock instead of Cloudflare R2. Start it with `podman compose up -d s3mock` in the folder of [forsenwiki](https://github.com/Remahy/forsenwiki), so that both use the same one.

How wikis use them is in [docs/FILES_API.md](docs/FILES_API.md).

### Trying it with a wiki

To log in to a wiki on your own computer through this server:

1. Run `npm run register-local-wiki http://localhost:5173`, with the wiki's address.
2. Copy the three `AUTH_KAPPA_*` lines from the output to the wiki's `.env`.
3. Restart the wiki.

This only works while `ORIGIN` is on `localhost`.

### Before you commit

```sh
npm run format
npm run lint
npm run check
npm test
```

## Deploying

Point the domain at the server, and create an application at https://dev.twitch.tv/console with the redirect URL `https://kappa.wiki/api/auth/callback/twitch`. Then:

```sh
./setup kappa.wiki # then fill in the Twitch settings in .env
docker compose up -d --build
```

This starts the site, its database and Caddy, which gets the certificate. To update, run `git pull` and `docker compose up -d --build`. Migrations run when the site starts.

### Changing the domain

1. Point a domain at the server, and set `ORIGIN` in `.env` (and change `conf/sites/kappawiki.caddy`, if caddy-wiki-farm serves it).
2. Add the new redirect URL to the application at https://dev.twitch.tv/console.
3. Change `AUTH_KAPPA_ISSUER` in the `.env` of every wiki.

Then restart everything at the same time.

### Sharing a server with other sites

Only one Caddy can use ports 80 and 443. If [caddy-wiki-farm](https://github.com/Remahy/caddy-wiki-farm) is in a folder named `caddy` next to this one, `./setup` creates its `conf/sites/kappawiki.caddy` and turns off the Caddy in this repository. After `docker compose up`, run `./reload` in the folder of caddy.

To do this later, or by hand:

1. `docker compose rm -sf caddy`, if this repository's Caddy is running.
2. Uncomment `COMPOSE_FILE` in `.env`.
3. Copy `Caddyfile.shared.example` to `conf/sites/kappawiki.caddy` in the folder of caddy, with your own domain.
4. `docker compose up -d`, and then `./reload` in the folder of caddy.

To move to another server later, comment `COMPOSE_FILE` out again.

## Banning someone

`/bans` bans someone on every wiki: they can still log in, but not change anything. They can see the reason. The ban stays if they delete their account. Only admins can open the page. To become one, log in on the site first, then run this in the same place as `register-wikis` below:

```sh
npm run make-admin <Twitch ID>
```

The Twitch ID is `accountId` in the `account` table.

## Storing files

Wikis can store their files here, so that a file that several wikis use is only stored once. This needs a Cloudflare R2 bucket with a public address:

1. Create a token for the bucket on Cloudflare: R2 > Overview > API Tokens > Manage. Choose "Object Read & Write", only for that bucket.
2. Fill in the `CLOUDFLARE_R2_*` settings and `STATIC_DOMAIN` in `.env`, and run `docker compose up -d`.
3. Check that `/api/files/limits` shows the upload limits.

Browsers can only upload from addresses that the bucket allows. Add every wiki on Cloudflare, in the bucket's Settings > CORS Policy:

```json
[
	{
		"AllowedOrigins": ["https://forsen.wiki", "https://example.wiki"],
		"AllowedMethods": ["GET", "PUT"],
		"AllowedHeaders": ["content-type", "x-amz-checksum-sha256"]
	}
]
```

Then purge Cloudflare's cache for the bucket's address, or files from before may not load on the new wiki.

## Taking down a file

Admins can open `/blocked-files` or click "Delete and block" on a file's page. The file is deleted for all wikis and can't be uploaded again. Everyone can see the reason in the activity of wikis that had the file.

To remove it from Cloudflare's cache too, set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID`. The token only needs the Cache Purge permission.

## Registering a wiki

Wikis can only log people in through KappaWiki after they have been registered:

1. Add the wiki to `src/lib/wikis.ts` and deploy.
2. On the server, with the same environment variables as the site, run:

   ```sh
   npm run register-wikis
   ```

   If KappaWiki runs in Docker, run it inside the container, which already has the variables:

   ```sh
   docker compose exec kappawiki npm run register-wikis
   ```

3. Copy the three `AUTH_KAPPA_*` lines from the output to the wiki's own `.env`. The secret is only shown once.

The script writes to the database in `DATABASE_URL`, so run the migrations first. The site doesn't have to be running.

When a wiki's address changes, update the list, deploy and run the script again. The ID and secret stay the same. Addresses must start with `https://`.

If a wiki's secret is lost or leaked, make a new one the same way, with the wiki's name from the list:

```sh
npm run new-secret forsen.wiki
```

The old secret stops working right away. Put the new one in the wiki's `.env` and restart the wiki. Until then nobody can log in or upload files there, but people who are logged in stay logged in.
