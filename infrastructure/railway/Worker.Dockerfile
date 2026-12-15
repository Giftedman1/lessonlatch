FROM node:22.23.3-bookworm
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY apps/worker apps/worker
COPY packages/domain packages/domain
COPY packages/fiber packages/fiber
COPY packages/validation packages/validation
RUN npm ci --ignore-scripts --no-audit --no-fund --workspace @lessonlatch/worker --include-workspace-root
ENV NODE_ENV=production
ENTRYPOINT ["node", "--import", "tsx", "apps/worker/src/pudge-rehearsal.ts"]
