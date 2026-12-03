# IPTV Provider Gateway

Private Xtream provider control panel. Credentials are encrypted at rest using AES-256-GCM. Admin and encryption secrets are supplied only as Render environment variables.

## Required environment
- ADMIN_PASSWORD: at least 20 characters
- CONFIG_ENCRYPTION_KEY: 64 hexadecimal characters
- SESSION_SECRET: at least 32 characters

## Run
Node.js 20+, npm install, npm start. Health check: /healthz.

## Storage warning
Encrypted provider config defaults to /var/data/provider.enc. Attach a persistent disk mounted at /var/data before relying on saved credentials. Render Free has no persistent disk; the free deployment is a temporary functional test only and credentials can be lost when the instance is replaced or redeployed.
