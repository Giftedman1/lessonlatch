FROM nervos/fiber:0.10.1@sha256:a808a66e9b3d0f8b31fc848e6a96b7e225add71213b266f01e1a5780abdfbbab AS fiber
FROM node:22.23.3-bookworm
WORKDIR /app
COPY --from=fiber /usr/local/bin/fnn /usr/local/bin/fnn
COPY infrastructure/railway/gateway.mjs infrastructure/railway/node.mjs infrastructure/railway/testnet.yml ./
ENTRYPOINT ["node", "/app/node.mjs"]
