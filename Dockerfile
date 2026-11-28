# Stage 1: Build the React + Vite PWA
FROM node:22-slim AS frontend-builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

# Stage 2: FastAPI + ReportLab + Pillow + Built-in CUPS server
FROM python:3.12-slim
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       cups \
       cups-client \
       cups-filters \
    && cp -a /etc/cups /etc/cups-defaults \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/app ./backend/app
COPY backend/default_plates ./backend/default_plates
COPY --from=frontend-builder /app/dist ./dist
COPY docker/entrypoint.sh /app/entrypoint.sh
RUN sed -i 's/\r$//' /app/entrypoint.sh && chmod +x /app/entrypoint.sh

ENV STUDIO_DATA_DIR=/app/data
ENV STUDIO_FRONTEND_DIST=/app/dist
ENV SIMULATE_HARDWARE=false
ENV SEED_DEMO_BOOKS=false

VOLUME ["/app/data", "/etc/cups"]
EXPOSE 8000 631

CMD ["/app/entrypoint.sh"]
