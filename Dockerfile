# Paulwaat — single Cloud Run service: Express API + built React app on one origin.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server.ts tsconfig.json ./
COPY src ./src
USER node
# Cloud Run injects PORT (8080).
CMD ["node_modules/.bin/tsx", "server.ts"]
