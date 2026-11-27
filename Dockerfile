# Saathi - small Node.js image that serves the browser app on port 3000
FROM node:20-alpine

WORKDIR /app

# Install only production dependencies first (better layer caching)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the source
COPY . .

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
