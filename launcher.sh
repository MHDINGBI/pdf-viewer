#!/usr/bin/env bash
# launcher.sh — PDF Viewer launcher for Linux and macOS
# Equivalent of launcher.bat
set -euo pipefail
cd "$(dirname "$0")"

PYTHON="backend/.venv/bin/python"

if [ ! -f "$PYTHON" ]; then
    echo " [!!] Python venv not found at backend/.venv"
    echo "      Run install.sh first."
    exit 1
fi

exec "$PYTHON" launcher.py
