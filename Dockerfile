# syntax=docker/dockerfile:1

# Production image: the NestJS API also serves the built Angular app,
# so both share one origin (ADR-0005, ADR-0012).

FROM node:24-slim AS build
WORKDIR /workspace
ENV HUSKY=0 NX_DAEMON=false
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx nx run-many -t build -p web api --configuration=production \
 && npx nx run api:prune

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=3000 WEB_DIST_DIR=/app/web
WORKDIR /app
COPY --from=build /workspace/dist/apps/api/ ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /workspace/dist/apps/web/browser ./web
USER node
EXPOSE 3000
CMD ["node", "main.js"]
