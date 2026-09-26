#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
node widget/build.mjs
npm install --prefix frontend
echo "Copy .env.example to backend/.env and set JWT_SECRET and ENCRYPTION_KEY."
