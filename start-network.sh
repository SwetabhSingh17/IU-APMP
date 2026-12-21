#!/bin/bash
set -euo pipefail

# ============================================================================
# IU-APMP (Integral University Academic Project Management Portal)
# Network Access Server Launcher (Production Mode)
#
# SECURITY: Never expose the Vite dev server (NODE_ENV=development) on 0.0.0.0.
# This script builds the frontend/backend bundle and runs in production mode.
# Terminate TLS at a reverse proxy (HTTPS) when serving over shared networks.
# ============================================================================

# Detect local IP address across macOS and Linux
IP=""
if command -v ipconfig &>/dev/null && [ "$(uname)" = "Darwin" ]; then
    IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
fi
if [ -z "$IP" ] && command -v hostname &>/dev/null; then
    IP=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
fi
if [ -z "$IP" ] && command -v ip &>/dev/null; then
    IP=$(ip route get 1 2>/dev/null | awk '{print $7; exit}' || true)
fi
if [ -z "$IP" ] && command -v ifconfig &>/dev/null; then
    IP=$(ifconfig | grep "inet " | grep -v 127.0.0.1 | awk '{print $2}' | head -n 1 || true)
fi
if [ -z "$IP" ]; then
    IP="localhost"
fi

PORT="${PORT:-3000}"

echo "========================================="
echo "Building & Starting IU-APMP (Production)"
echo "========================================="
echo ""
echo "Local IP Address: $IP"
echo ""
echo "Access URLs:"
echo "  - On this machine: http://localhost:$PORT"
echo "  - From other devices: http://$IP:$PORT"
echo ""
echo "NOTE: For shared/untrusted networks, put a TLS reverse proxy in front"
echo "      and set COOKIE_SECURE=true, ENABLE_HSTS=true, and TRUST_PROXY=1."
echo "========================================="
echo ""

export NODE_ENV=production
npm run build
exec npm run start
