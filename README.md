# kappawiki

The login server for the wikis, at kappa.wiki.

## Developing

Create an application at https://dev.twitch.tv/console with the redirect URL `http://localhost:5174/api/auth/callback/twitch`.

```sh
npm install
cp .env.development.example .env # then fill it in
podman compose up -d # or docker compose
npm run prisma:migrate-deploy
```

Then start a dev server:

```sh
npm run dev
```

After changing Better Auth's plugins, run `npm run auth:generate` and `npm run prisma:migrate-dev`.

Before you commit:

```sh
npm run format
npm run lint
npm run check
npm test
```
