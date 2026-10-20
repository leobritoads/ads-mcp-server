FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY apps/api/src ./apps/api/src
RUN npm ci && npm run build:app && npm prune --omit=dev

FROM node:20-alpine
ENV NODE_ENV=production APP_HOST=0.0.0.0 APP_PORT=3000
WORKDIR /app
COPY --from=build /app/apps/api/build ./build
COPY --from=build /app/apps/api/migrations ./migrations
COPY --from=build /app/node_modules ./node_modules
USER node
EXPOSE 3000
CMD ["node", "build/server.js"]
