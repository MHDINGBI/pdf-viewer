#!/usr/bin/env bash
# install.sh — PDF Viewer dev setup for Linux and macOS
# Equivalent of setup_dev.bat
set -euo pipefail
cd "$(dirname "$0")"

BOLD='\033[1m'; RESET='\033[0m'; RED='\033[0;31m'; GREEN='\033[0;32m'
ok()   { echo -e " ${GREEN}[OK]${RESET} $*"; }
fail() { echo -e " ${RED}[!!]${RESET} $*"; exit 1; }

echo ""
echo " +--------------------------------------+"
echo " |      pdf-viewer  --  install         |"
echo " +--------------------------------------+"
echo ""

# ── 1. Detect Python 3.13+ ────────────────────────────────────────────────────
PYCMD=""
for cmd in python3.13 python3 python; do
    if command -v "$cmd" &>/dev/null; then
        ver=$("$cmd" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')
        major=${ver%%.*}; minor=${ver#*.}
        if [ "$major" -ge 3 ] && [ "$minor" -ge 13 ]; then
            PYCMD="$cmd"; break
        fi
    fi
done

if [ -z "$PYCMD" ]; then
    fail "Python 3.13+ not found. Install it from https://www.python.org/downloads/
       or via:
         macOS  → brew install python@3.13
         Ubuntu → sudo add-apt-repository ppa:deadsnakes/ppa && sudo apt install python3.13"
fi
ok "Python $("$PYCMD" --version 2>&1 | awk '{print $2}') found ($PYCMD)"

# ── 2. Check Node.js ──────────────────────────────────────────────────────────
if ([ -d "frontend/dist" ]); then
    ok "Pre-built frontend found in frontend/dist — Node.js not required."
    SKIP_NODE=1
elif ! command -v node &>/dev/null; then
    fail "Node.js not found. Install it from https://nodejs.org (LTS)
       or via:
         macOS  → brew install node
         Ubuntu → curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt install nodejs"
else
    ok "Node.js $(node --version) found."
    SKIP_NODE=0
fi

# ── 3. System deps: Tesseract + Ghostscript (for OCR) ─────────────────────────
echo ""
echo " --- System dependencies -------------------------------------------"
OS="$(uname -s)"
MISSING_DEPS=()
command -v tesseract &>/dev/null || MISSING_DEPS+=("tesseract")
command -v gs &>/dev/null        || MISSING_DEPS+=("ghostscript")

if [ ${#MISSING_DEPS[@]} -gt 0 ]; then
    echo " [!!] Missing system packages: ${MISSING_DEPS[*]}"
    if [ "$OS" = "Darwin" ]; then
        echo "      Install via: brew install ${MISSING_DEPS[*]}"
    else
        PKGS=""
        for dep in "${MISSING_DEPS[@]}"; do
            [ "$dep" = "tesseract" ] && PKGS="$PKGS tesseract-ocr"
            [ "$dep" = "ghostscript" ] && PKGS="$PKGS ghostscript"
        done
        echo "      Install via: sudo apt install$PKGS"
    fi
    echo "      (Optional — OCR features will be unavailable without them)"
else
    ok "Tesseract and Ghostscript found."
fi

# ── 4. Backend venv ───────────────────────────────────────────────────────────
echo ""
echo " --- Backend Python --------------------------------------------------"
cd backend

if [ ! -d ".venv" ]; then
    echo " Creating virtual environment..."
    "$PYCMD" -m venv .venv || fail "Failed to create venv."
    ok "Venv created."
else
    ok "Existing venv found, skipping creation."
fi

echo " Installing Python dependencies (~2 GB, please wait)..."
# shellcheck disable=SC1091
source .venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt || fail "pip install failed. Check the output above."
deactivate
ok "Python dependencies installed."

cd ..

# ── 5. Frontend npm ───────────────────────────────────────────────────────────
if [ "${SKIP_NODE:-0}" = "0" ]; then
    echo ""
    echo " --- Frontend Node.js -----------------------------------------------"
    cd frontend
    echo " Installing npm packages..."
    npm install || fail "npm install failed."
    ok "npm packages installed."
    cd ..
fi

# ── 6. Done ───────────────────────────────────────────────────────────────────
echo ""
echo " +--------------------------------------+"
echo " |   Installation complete!             |"
echo " |   Run: bash launcher.sh              |"
echo " +--------------------------------------+"
echo ""
