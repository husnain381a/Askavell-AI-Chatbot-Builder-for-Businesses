FROM node:24-bookworm-slim
WORKDIR /opt/rag-studio
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY lib ./lib
COPY worker ./worker
COPY tsconfig.json ./
USER node
CMD ["npm", "run", "worker"]
