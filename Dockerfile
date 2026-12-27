# Music Ministry Organizer: one image with the built React app and the FastAPI server.
# Usually started with: docker compose up --build

# ---- Stage 1: build the frontend ----
FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: Python runtime ----
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    RUNNING_IN_DOCKER=1
WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/app backend/app
COPY --from=frontend /app/frontend/dist frontend/dist

# Database and uploaded chord sheets live here (mounted from ./data by docker-compose).
VOLUME /app/data

# The git commit this image was built from, shown by /api/health. Set by the CD pipeline
# (--build-arg APP_VERSION=<sha>); a local build reports "dev".
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

WORKDIR /app/backend
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"
CMD ["python", "-m", "uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
