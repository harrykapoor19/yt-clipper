# YT Clipper

Chrome extension to clip interesting parts of YouTube videos. Mark start/end while watching (Loom-style), or paste a URL with timestamps.

## Setup (2 minutes)

```bash
git clone https://github.com/harrykapoor19/yt-clipper.git
cd yt-clipper
bash setup.sh
```

This downloads `yt-dlp` and `ffmpeg` binaries into `./bin/` (no Homebrew or system install needed).

### Start the server

```bash
python3 server/server.py
```

### Load the extension

1. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`)
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** → select the `extension/` folder

## Usage

### Live clipping (while watching)

1. Open any YouTube video
2. Click the red circle (bottom-right) or press **Alt+S**
3. **Start** → marks current playback time
4. **Stop** → marks end time
5. Edit the times if needed → **Clip** → downloads the segment

### Manual clipping (paste link)

1. Click the extension icon in toolbar
2. Paste a YouTube URL
3. Enter start and end times (e.g. `1:23`, `0:04:30`)
4. **Clip & Download**

## How it works

- Extension captures timestamps and sends them to a local server (port 8899)
- Server uses `yt-dlp --download-sections` for fast partial downloads
- Falls back to full download + `ffmpeg` trim if needed
- Clips saved to `~/Downloads/yt-clips/` and also downloaded via browser

## Requirements

- Python 3.6+
- Chrome, Brave, or Edge
- macOS or Linux

## Keyboard shortcut

`Alt+S` — toggle start/stop clipping on any YouTube page
