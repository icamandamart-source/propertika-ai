# Propertika AI - Production Dockerfile
# Build: docker build -t propertika-ai .
# Run: docker run -p 3000:3000 --env-file .env propertika-ai
#
# Catatan: VITE_* di-bake saat build. Nilai bawaan di bawah sudah sesuai
# project homique-d18f8 (nilai publik, sama dengan firebase-applet-config.json).
# Bisa dioverride lewat --build-arg atau variabel build platform.

FROM node:22-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

# Build the application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build-time config client (publik, bukan rahasia)
ARG VITE_FIREBASE_API_KEY=AIzaSyDewPcCVkNCBbaRElri01VlXrZBw4OyaVY
ARG VITE_FIREBASE_AUTH_DOMAIN=homique-d18f8.firebaseapp.com
ARG VITE_FIREBASE_PROJECT_ID=homique-d18f8
ARG VITE_FIREBASE_STORAGE_BUCKET=homique-d18f8.firebasestorage.app
ARG VITE_FIREBASE_MESSAGING_SENDER_ID=926194136314
ARG VITE_FIREBASE_APP_ID=1:926194136314:web:3f55b873ac55d39e0c4543
ARG VITE_FIREBASE_FIRESTORE_DB=(default)
ARG VITE_DATA_BACKEND=firestore
ARG VITE_FIREBASE_APP_CHECK_SITE_KEY=6Le_Bh4uAAAAAKLvA_qF8LH676PjGtN7tI6KwB8R
ARG VITE_GOOGLE_MAPS_API_KEY=
ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
    VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
    VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET \
    VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID \
    VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID \
    VITE_FIREBASE_FIRESTORE_DB=$VITE_FIREBASE_FIRESTORE_DB \
    VITE_DATA_BACKEND=$VITE_DATA_BACKEND \
    VITE_FIREBASE_APP_CHECK_SITE_KEY=$VITE_FIREBASE_APP_CHECK_SITE_KEY \
    VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY

# Build client and server
ENV NODE_ENV=production
RUN npm run build

# Production image, copy all the files and run the server
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy built assets
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.js ./server.js
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Folder uploads dibuat saat runtime (tidak disalin dari build context)
RUN mkdir -p uploads && chown -R nextjs:nodejs uploads

USER nextjs

EXPOSE 3000

ENV PORT=3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "server.js"]
