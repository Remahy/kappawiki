FROM node:24.22.1-slim AS base

RUN apt-get update && \
    apt-get install -y --no-install-recommends openssl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS build

COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm rebuild @prisma/engines @tensorflow/tfjs-node
RUN npx svelte-kit sync && npm run build
RUN npm prune --omit=dev --ignore-scripts

FROM base AS runtime

ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/magika ./magika

# Used by the migrations, register-wikis, new-secret and make-admin.
COPY --from=build /app/prisma.config.ts ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src/lib ./src/lib
COPY --from=build /app/src/generated ./src/generated

USER node
EXPOSE 3000

CMD ["sh", "-c", "npm run prisma:migrate-deploy && exec node build"]
