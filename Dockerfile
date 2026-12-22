FROM node:24-bookworm-slim AS build
WORKDIR /game
COPY package.json package-lock.json ./
COPY apps/client/package.json apps/client/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/simulation/package.json packages/simulation/package.json
COPY packages/protocol/package.json packages/protocol/package.json
RUN npm ci
COPY . .
RUN npm run build:server && npm prune --omit=dev
FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=2567
WORKDIR /game
COPY --from=build /game/node_modules ./node_modules
COPY --from=build /game/dist/server ./dist/server
EXPOSE 2567
USER node
CMD ["node","dist/server/index.mjs"]
