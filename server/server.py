#!/usr/bin/env python3
"""YT Clipper local server - downloads and clips YouTube videos using yt-dlp + ffmpeg."""

import json
import os
import subprocess
import tempfile
import time
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path

PORT = 8899
BIN_DIR = Path.home() / "yt-clipper" / "bin"
YTDLP = os.environ.get("YTDLP_PATH", str(BIN_DIR / "yt-dlp"))
FFMPEG = os.environ.get("FFMPEG_PATH", str(BIN_DIR / "ffmpeg"))
DOWNLOADS_DIR = Path.home() / "Downloads" / "yt-clips"
DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)


def parse_time_to_seconds(t: str) -> float:
    """Convert time string (M:SS or H:MM:SS) to seconds."""
    parts = t.strip().split(":")
    parts = [float(p) for p in parts]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return parts[0]


def format_time_ffmpeg(seconds: float) -> str:
    """Convert seconds to HH:MM:SS.mmm for ffmpeg."""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = seconds % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}"


class ClipHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok"}).encode())
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if self.path == "/clip":
            self._handle_clip()
        else:
            self.send_response(404)
            self.end_headers()

    def _handle_clip(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))
            url = body["url"]
            start = body["start"]
            end = body["end"]

            start_sec = parse_time_to_seconds(start)
            end_sec = parse_time_to_seconds(end)
            duration = end_sec - start_sec

            if duration <= 0:
                return self._error(400, "End time must be after start time")
            if duration > 600:
                return self._error(400, "Clip too long (max 10 minutes)")

            print(f"[clip] {url} from {start} to {end} ({duration:.0f}s)")

            with tempfile.TemporaryDirectory() as tmpdir:
                # Download with yt-dlp, requesting mp4
                raw_path = os.path.join(tmpdir, "raw.%(ext)s")
                dl_cmd = [
                    YTDLP,
                    "-f", "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
                    "--merge-output-format", "mp4",
                    "--ffmpeg-location", FFMPEG,
                    "-o", raw_path,
                    "--no-playlist",
                    "--download-sections", f"*{format_time_ffmpeg(start_sec)}-{format_time_ffmpeg(end_sec)}",
                    "--force-keyframes-at-cuts",
                    url,
                ]

                print(f"[yt-dlp] {' '.join(dl_cmd)}")
                result = subprocess.run(dl_cmd, capture_output=True, text=True, timeout=120)

                if result.returncode != 0:
                    print(f"[yt-dlp] stderr: {result.stderr}")
                    # Fall back to full download + ffmpeg trim
                    return self._fallback_clip(url, start_sec, end_sec, duration, tmpdir)

                # Find the downloaded file
                downloaded = None
                for f in os.listdir(tmpdir):
                    if f.startswith("raw"):
                        downloaded = os.path.join(tmpdir, f)
                        break

                if not downloaded or not os.path.exists(downloaded):
                    return self._fallback_clip(url, start_sec, end_sec, duration, tmpdir)

                # Send file
                self._send_file(downloaded)

        except json.JSONDecodeError:
            self._error(400, "Invalid JSON")
        except KeyError as e:
            self._error(400, f"Missing field: {e}")
        except subprocess.TimeoutExpired:
            self._error(504, "Download timed out")
        except Exception as e:
            print(f"[error] {e}")
            self._error(500, str(e))

    def _fallback_clip(self, url, start_sec, end_sec, duration, tmpdir):
        """Fallback: download full video then trim with ffmpeg."""
        print("[fallback] Using full download + ffmpeg trim")

        raw_path = os.path.join(tmpdir, "full.%(ext)s")
        dl_cmd = [
            YTDLP,
            "-f", "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
            "--merge-output-format", "mp4",
            "--ffmpeg-location", FFMPEG,
            "-o", raw_path,
            "--no-playlist",
            url,
        ]

        result = subprocess.run(dl_cmd, capture_output=True, text=True, timeout=300)
        if result.returncode != 0:
            return self._error(500, f"Download failed: {result.stderr[:200]}")

        full_file = None
        for f in os.listdir(tmpdir):
            if f.startswith("full"):
                full_file = os.path.join(tmpdir, f)
                break

        if not full_file:
            return self._error(500, "Download produced no file")

        # Trim with ffmpeg
        clip_path = os.path.join(tmpdir, "clip.mp4")
        trim_cmd = [
            FFMPEG, "-y",
            "-ss", format_time_ffmpeg(start_sec),
            "-i", full_file,
            "-t", str(duration),
            "-c", "copy",
            "-avoid_negative_ts", "make_zero",
            clip_path,
        ]

        print(f"[ffmpeg] {' '.join(trim_cmd)}")
        result = subprocess.run(trim_cmd, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            return self._error(500, f"FFmpeg failed: {result.stderr[:200]}")

        self._send_file(clip_path)

    def _send_file(self, filepath):
        """Send a file as response."""
        # Also save a copy to Downloads
        ts = int(time.time())
        save_path = DOWNLOADS_DIR / f"clip_{ts}.mp4"
        with open(filepath, "rb") as f:
            data = f.read()
        with open(save_path, "wb") as f:
            f.write(data)
        print(f"[saved] {save_path}")

        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Disposition", f'attachment; filename="clip_{int(time.time())}.mp4"')
        self.end_headers()
        self.wfile.write(data)

    def _error(self, code, msg):
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"error": msg}).encode())

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def log_message(self, format, *args):
        print(f"[server] {args[0]}")


if __name__ == "__main__":
    print(f"YT Clipper server starting on http://localhost:{PORT}")
    print(f"Clips saved to: {DOWNLOADS_DIR}")
    server = HTTPServer(("127.0.0.1", PORT), ClipHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
        server.shutdown()
