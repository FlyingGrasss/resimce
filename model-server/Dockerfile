# Build from the repository root: docker compose -f model-server/docker-compose.yml up -d --build
FROM node:26-slim
WORKDIR /app
COPY model-server/package.json model-server/
# The GPU files are not needed.
ENV ONNXRUNTIME_NODE_INSTALL=skip
RUN cd model-server && npm install --omit=dev --no-audit --no-fund
COPY src/lib/encoder.ts src/lib/emoji.ts src/lib/
COPY src/generated/emoji-sequences.json src/generated/
COPY model-server/server.ts model-server/
ENV ORT_DISABLE_TELEMETRY=1
USER node
CMD ["node", "model-server/server.ts"]
