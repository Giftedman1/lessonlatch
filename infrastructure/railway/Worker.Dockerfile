FROM node:22.23.3-bookworm
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY apps/worker/package.json apps/worker/package.json
COPY apps/worker/src/*.ts apps/worker/src/
COPY packages/domain/package.json packages/domain/package.json
COPY packages/domain/src/*.ts packages/domain/src/
COPY packages/fiber/package.json packages/fiber/package.json
COPY packages/fiber/src/*.ts packages/fiber/src/
COPY packages/validation/package.json packages/validation/package.json
COPY packages/validation/src/*.ts packages/validation/src/
COPY packages/database/src/supabase-ca.ts packages/database/src/supabase-ca.ts
RUN npm ci --ignore-scripts --no-audit --no-fund --workspace @lessonlatch/worker --include-workspace-root
ENV NODE_ENV=production
ENTRYPOINT ["node", "--import", "tsx", "apps/worker/src/pudge-rehearsal.ts"]
