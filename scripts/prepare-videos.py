# /// script
# dependencies = ["imageio-ffmpeg"]
# ///
"""
Verkleinert die Portraet-Videos aus assets-src/portraits/ fuer die Webseite (640 px, ohne Ton)
und speichert je ein Standbild ("Unsere Geschichte", ohne JavaScript, "Bewegung reduzieren").
Aufruf: npm run videos (braucht uv, https://docs.astral.sh/uv)
"""
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets-src" / "portraits"
VIDEOS = ROOT / "src" / "assets" / "videos"
IMAGES = ROOT / "src" / "assets" / "images"
# Datei von Sigi -> (Name auf der Webseite, Zeitpunkt des Standbilds in Sekunden)
PORTRAITS = {"Noah": ("noah", 0), "Sigi": ("cyrill", 2.84), "Beni": ("beni", 3.32)}


def ffmpeg(*args: object) -> None:
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", *map(str, args)], check=True)


VIDEOS.mkdir(exist_ok=True)
for source, (name, still) in PORTRAITS.items():
    video = SOURCE / f"{source}.mp4"
    target = VIDEOS / f"portrait-{name}.mp4"
    ffmpeg("-i", video, "-an", "-vf", "scale=640:640:flags=lanczos", "-c:v", "libx264", "-crf", 26,
           "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", target)
    ffmpeg("-ss", still, "-i", video, "-frames:v", 1, "-q:v", 2, IMAGES / f"portrait-{name}.jpg")
    print(f"{target.name}  {target.stat().st_size // 1024} KB")
