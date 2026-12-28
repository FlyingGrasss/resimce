# Built by model-server/docker-compose.yml, from the repository root.
FROM python:3.14-slim
WORKDIR /app
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple torch==2.16.0+cpu \
  && pip install --no-cache-dir transformers==5.27.1
COPY writer-server/server.py .
ENV HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 HF_HOME=/tmp PYTHONDONTWRITEBYTECODE=1
USER nobody
CMD ["python", "server.py"]
