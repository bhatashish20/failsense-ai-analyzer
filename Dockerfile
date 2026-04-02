# Stage 1: Build
FROM node:22.14.0-alpine3.21

WORKDIR /app

# Install dependencies using npm ci for reproducibility
COPY package*.json ./
RUN npm ci

# Copy the source code
COPY . .

# Run build (frontend + backend TypeScript compilation)
RUN npm run build

# Create tmp directory for any runtime needs
RUN mkdir -p /tmp && chmod 1777 /tmp

# Set production environment
ENV NODE_ENV=production
ENV DB_NAME=sdet-analytics

# Expose port and set entrypoint
EXPOSE 8080
ENTRYPOINT ["sh", "entrypoint.sh"]
