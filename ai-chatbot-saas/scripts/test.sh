#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node widget/build.mjs
(cd backend && python -m pytest)
(cd frontend && npm test)
