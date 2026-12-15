FROM nervos/fiber:0.10.1@sha256:a808a66e9b3d0f8b31fc848e6a96b7e225add71213b266f01e1a5780abdfbbab AS fiber
FROM node:22.23.3-bookworm
WORKDIR /app
COPY --from=fiber /usr/local/bin/fnn /usr/local/bin/fnn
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
COPY infrastructure/railway/gateway.mjs infrastructure/railway/market-gateway.mjs infrastructure/railway/market-mutation.mjs infrastructure/railway/node.mjs infrastructure/railway/testnet.yml infrastructure/railway/
COPY infrastructure/railway/testnet.yml /app/testnet.yml
ENTRYPOINT ["node", "--import", "tsx", "/app/infrastructure/railway/node.mjs"]
