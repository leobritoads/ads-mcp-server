FROM node:20-alpine AS build
WORKDIR /app
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci
COPY apps/api/tsconfig.json ./tsconfig.json
COPY apps/api/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:20-alpine
ENV NODE_ENV=production APP_HOST=0.0.0.0 APP_PORT=3000
WORKDIR /app
COPY --from=build /app/build ./build
COPY apps/api/migrations ./migrations
COPY --from=build /app/node_modules ./node_modules
USER node
EXPOSE 3000
CMD ["node", "build/server.js"]
