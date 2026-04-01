#!/bin/bash
# YT Clipper - One-time setup (downloads yt-dlp + ffmpeg binaries)
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BIN_DIR="$SCRIPT_DIR/bin"
mkdir -p "$BIN_DIR"

echo "=== YT Clipper Setup ==="
echo ""

# Detect OS and architecture
OS="$(uname -s)"
ARCH="$(uname -m)"

# --- yt-dlp ---
if [ -x "$BIN_DIR/yt-dlp" ]; then
    echo "[✓] yt-dlp already installed"
else
    echo "[↓] Downloading yt-dlp..."
    if [ "$OS" = "Darwin" ]; then
        curl -L -o "$BIN_DIR/yt-dlp" "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos"
    elif [ "$OS" = "Linux" ]; then
        curl -L -o "$BIN_DIR/yt-dlp" "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux"
    else
        echo "Unsupported OS: $OS. Download yt-dlp manually from https://github.com/yt-dlp/yt-dlp/releases"
        exit 1
    fi
    chmod +x "$BIN_DIR/yt-dlp"
    echo "[✓] yt-dlp installed ($("$BIN_DIR/yt-dlp" --version))"
fi

# --- ffmpeg ---
if [ -x "$BIN_DIR/ffmpeg" ]; then
    echo "[✓] ffmpeg already installed"
else
    echo "[↓] Downloading ffmpeg..."
    if [ "$OS" = "Darwin" ]; then
        curl -L -o /tmp/ffmpeg.zip "https://evermeet.cx/ffmpeg/getrelease/zip"
        unzip -o /tmp/ffmpeg.zip -d "$BIN_DIR"
        rm /tmp/ffmpeg.zip
    elif [ "$OS" = "Linux" ]; then
        curl -L -o /tmp/ffmpeg.tar.xz "https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-${ARCH}-static.tar.xz"
        tar -xf /tmp/ffmpeg.tar.xz -C /tmp
        cp /tmp/ffmpeg-*-static/ffmpeg "$BIN_DIR/ffmpeg"
        rm -rf /tmp/ffmpeg-*-static /tmp/ffmpeg.tar.xz
    else
        echo "Unsupported OS: $OS. Download ffmpeg manually from https://ffmpeg.org/download.html"
        exit 1
    fi
    chmod +x "$BIN_DIR/ffmpeg"
    echo "[✓] ffmpeg installed"
fi

echo ""
echo "=== Setup complete ==="
echo ""
echo "Next steps:"
echo "  1. Start the server:"
echo "     python3 $SCRIPT_DIR/server/server.py"
echo ""
echo "  2. Load the extension in Chrome/Brave/Edge:"
echo "     - Go to chrome://extensions (or brave://extensions, edge://extensions)"
echo "     - Enable 'Developer mode' (top right)"
echo "     - Click 'Load unpacked'"
echo "     - Select: $SCRIPT_DIR/extension"
echo ""
echo "  3. Open any YouTube video — red clipper button appears bottom-right."
