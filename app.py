import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from flask import Flask, Response, jsonify, render_template, request
from werkzeug.http import dump_options_header
from werkzeug.utils import secure_filename

app = Flask(__name__, static_folder="docs/static", static_url_path="/static", template_folder="docs")
ALLOWED_ORIGINS = {"https://discnet.github.io"} | {value.strip().rstrip("/") for value in os.getenv("KALY_ALLOWED_ORIGINS", "").split(",") if value.strip()}
app.config["MAX_CONTENT_LENGTH"] = 4096
slot = threading.BoundedSemaphore(1)
MAX_BYTES = 150 * 1024 * 1024
MAX_DURATION = 30 * 60
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}


class MediaError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def normalize_url(raw):
    if not isinstance(raw, str) or len(raw) > 2048:
        raise MediaError("Informe um link válido do YouTube.")
    try:
        parsed = urlsplit(raw.strip())
        if parsed.scheme not in ("https", "http") or parsed.username or parsed.password or parsed.port:
            raise ValueError
        host = parsed.hostname
        parts = parsed.path.strip("/").split("/")
        if host == "youtu.be" and len(parts) == 1:
            video_id = parts[0]
        elif host in HOSTS and parsed.path == "/watch":
            video_id = parse_qs(parsed.query).get("v", [""])[0]
        elif host in HOSTS and len(parts) == 2 and parts[0] in ("shorts", "live"):
            video_id = parts[1]
        else:
            raise ValueError
        if not VIDEO_ID.fullmatch(video_id):
            raise ValueError
    except ValueError:
        raise MediaError("Cole o link de um único vídeo do YouTube.") from None
    return "https://www.youtube.com/watch?v=" + video_id


def run_extractor(args, url, timeout):
    cmd = [sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-playlist",
           "--no-cache-dir", "--socket-timeout", "15", "--retries", "2",
           "--extractor-retries", "1", "--no-warnings", "--age-limit", "17", *args, "--", url]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                                errors="replace", timeout=timeout, check=False)
    except subprocess.TimeoutExpired:
        raise MediaError("O processamento excedeu o tempo limite. Tente um vídeo menor.", 504) from None
    if result.returncode:
        app.logger.warning("yt-dlp failed with code %s", result.returncode)
        raise MediaError("Não foi possível acessar ou processar este vídeo. Verifique o link e a disponibilidade.", 422)
    return result.stdout


def inspect_media(url):
    raw = run_extractor(["--skip-download", "--dump-single-json"], url, 45)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        raise MediaError("Não foi possível ler os dados do vídeo.", 502) from None
    if (data.get("age_limit") or 0) >= 18:
        raise MediaError("Conteúdo com restrição de idade não é aceito.", 403)
    if data.get("is_live") or data.get("live_status") in ("is_live", "is_upcoming", "post_live"):
        raise MediaError("Transmissões ao vivo não são suportadas.")
    duration = data.get("duration")
    if not isinstance(duration, (int, float)) or not 0 < duration <= MAX_DURATION:
        raise MediaError("Escolha um vídeo com duração de até 30 minutos.")
    if data.get("availability") not in (None, "public", "unlisted"):
        raise MediaError("Apenas vídeos públicos ou não listados são suportados.")
    return {"title": data.get("title") or "Vídeo", "channel": data.get("channel") or data.get("uploader") or "",
            "duration": int(duration), "url": url}


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise MediaError("Solicitação inválida.")
    if data.get("authorized") is not True:
        raise MediaError("Confirme que possui autorização para baixar o conteúdo.")
    return data


@app.before_request
def check_origin():
    if request.path.startswith("/api/"):
        origin = request.headers.get("Origin")
        if origin and origin not in ALLOWED_ORIGINS and origin != request.host_url.rstrip("/"):
            raise MediaError("Origem não autorizada.", 403)


@app.after_request
def headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
        origin = request.headers.get("Origin")
        response.vary.add("Origin")
        if origin in ALLOWED_ORIGINS:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type"
            response.headers["Access-Control-Expose-Headers"] = "Content-Disposition, Content-Length"
            if request.headers.get("Access-Control-Request-Private-Network") == "true":
                response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


@app.errorhandler(MediaError)
def media_error(error):
    return jsonify(error=str(error)), error.status


@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Solicitação muito grande."), 413


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/api/health")
def health():
    import importlib.util
    ready = bool(shutil.which("ffmpeg") and shutil.which("ffprobe") and
                 shutil.which("deno") and importlib.util.find_spec("yt_dlp"))
    return jsonify(service="kaly", ready=ready), (200 if ready else 503)


@app.post("/api/inspect")
def inspect():
    data = payload()
    url = normalize_url(data.get("url"))
    if not slot.acquire(blocking=False):
        raise MediaError("O servidor está ocupado. Tente novamente.", 429)
    try:
        return jsonify(inspect_media(url))
    finally:
        slot.release()


def format_args(kind, quality):
    if kind == "audio" and quality in ("128", "192", "320"):
        return ["-f", "bestaudio/best", "-x", "--audio-format", "mp3",
                "--audio-quality", quality + "K"], "mp3", "audio/mpeg"
    if kind == "video" and quality in ("360", "480", "720", "1080"):
        selector = ("bv*[height<=" + quality + "][ext=mp4]+ba[ext=m4a]"
                    + "/b[height<=" + quality + "][ext=mp4]")
        return ["-f", selector, "--merge-output-format", "mp4"], "mp4", "video/mp4"
    raise MediaError("Formato ou qualidade inválidos.")


@app.post("/api/download")
def download():
    data = payload()
    url = normalize_url(data.get("url"))
    args, ext, mimetype = format_args(data.get("kind"), data.get("quality"))
    if not slot.acquire(blocking=False):
        raise MediaError("O servidor está ocupado. Tente novamente.", 429)
    folder = None
    handed_off = False
    try:
        media = inspect_media(url)
        folder = tempfile.mkdtemp(prefix="kaly-")
        run_extractor(["--no-progress", "--max-filesize", str(MAX_BYTES),
                       "-o", str(Path(folder) / "media.%(ext)s"), *args], url, 240)
        path = Path(folder) / ("media." + ext)
        if not path.is_file() or not 0 < path.stat().st_size <= MAX_BYTES:
            raise MediaError("Arquivo indisponível ou maior que 150 MiB.", 422)
        size = path.stat().st_size
        name = (secure_filename(media["title"])[:100] or "kaly-media") + "." + ext
        def cleanup():
            shutil.rmtree(folder, ignore_errors=True)
            slot.release()
        def stream():
            with path.open("rb") as file:
                while chunk := file.read(256 * 1024):
                    yield chunk
        response = Response(stream(), mimetype=mimetype)
        response.headers["Content-Disposition"] = dump_options_header("attachment", {"filename": name})
        response.headers["Content-Length"] = str(size)
        response.call_on_close(cleanup)
        handed_off = True
        return response
    finally:
        if not handed_off:
            if folder:
                shutil.rmtree(folder, ignore_errors=True)
            slot.release()


if __name__ == "__main__":
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        sys.exit("Instale FFmpeg e ffprobe antes de iniciar.")
    if not shutil.which("deno"):
        sys.exit("Instale Deno e adicione ao PATH antes de iniciar.")
    app.run(host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8000")),
            debug=False, threaded=True)
