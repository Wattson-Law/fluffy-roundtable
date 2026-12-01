#!/bin/sh
set -eu
IFS= read -r REVIEW_REVISION < REVISION
IFS= read -r REVIEW_ARTIFACT < ARTIFACT_SHA256
export REVIEW_REVISION REVIEW_ARTIFACT
export NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 FLUFFY_REVIEW_SERVICE=1 HOSTNAME=127.0.0.1 PORT=3100
export PATH=/usr/local/bin:/usr/bin:/bin
exec node --max-old-space-size=320 server.js
