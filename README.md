# kappawiki

The login server for the wikis, at kappa.wiki.

## Developing

```sh
npm install
cp .env.development.example .env
podman compose up -d # or docker compose
npm run prisma:migrate-deploy
```

Then start a dev server:

```sh
npm run dev
```

After changing `prisma/schema.prisma`, run `npm run prisma:migrate-dev`.

Before you commit:

```sh
npm run format
npm run lint
npm run check
npm test
```
