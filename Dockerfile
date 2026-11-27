FROM node:24-bookworm-slim AS build
WORKDIR /opt/rag-studio
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /opt/rag-studio
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build --chown=node:node /opt/rag-studio/.next ./.next
COPY --from=build --chown=node:node /opt/rag-studio/public ./public
COPY --from=build /opt/rag-studio/next.config.ts ./
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
