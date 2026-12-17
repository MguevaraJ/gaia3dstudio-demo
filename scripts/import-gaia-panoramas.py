"""Sync or update Gaia World 360° panoramas into tiled JPEGs."""

import argparse
import hashlib
import json
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = Path(
    os.environ.get("GAIA_PANORAMAS_DIR", "/home/moises-guevara/Descargas/Gaia World")
)
OUTPUT_DIR = ROOT / "public" / "panoramas"
META_FILENAME = ".source-meta.json"
WIDTHS = (3072, 6144, 12288)
TILE_SIZE = 768
PREVIEW_SIZE = (3072, 1536)
THUMB_SIZE = (384, 216)
JPEG_QUALITY = 82
VIDEO_SIZE = (4096, 2048)
VIDEO_CRF = "23"
VIDEO_FILENAME = "video.mp4"

GAIA_SCENES: tuple[tuple[str, str | None, str | None], ...] = (
    ("portico", "ENTRADA Y HALL PRINCIPAL/1.jpg", None),
    ("punto-2", "ENTRADA Y HALL PRINCIPAL/2.jpg", None),
    ("punto-3", "ENTRADA Y HALL PRINCIPAL/3.jpg", "ENTRADA Y HALL PRINCIPAL/3 video.mp4"),
    ("gaia-4", "ENTRADA Y HALL PRINCIPAL/4.jpg", "ENTRADA Y HALL PRINCIPAL/4.mp4"),
    ("gaia-5", "ZONA COMERCIAL - TIENDAS/5.jpg", None),
    ("gaia-6", "ZONA COMERCIAL - TIENDAS/6.jpg", None),
    ("gaia-7", "ZONA COMERCIAL - TIENDAS/7.jpg", None),
    ("gaia-8", "ZONA DE TURISMO/8.jpg", None),
    ("gaia-9", "ZONA DE TURISMO/9.jpg", "ZONA DE TURISMO/9.mp4"),
    ("gaia-10", "ZONA DE TURISMO/10.jpg", "ZONA DE TURISMO/10.mp4"),
    ("gaia-11", "ZONA DE TURISMO/11.jpg", None),
    ("gaia-12", None, "ZONA DE TURISMO/12.mp4"),
    ("gaia-13", "ZONA DE TURISMO/13.jpg", "ZONA DE TURISMO/13 video.mp4"),
    ("gaia-14", "ZONA DE TURISMO/14.jpg", None),
    ("gaia-15", "LABORATORIO DE EXPERIENCIAS/15.jpg", None),
    ("gaia-16", "LABORATORIO DE EXPERIENCIAS/16.jpg", None),
    ("gaia-17", "LABORATORIO DE EXPERIENCIAS/17.jpg", None),
    ("gaia-18", "LABORATORIO DE EXPERIENCIAS/18 photo.jpg", "LABORATORIO DE EXPERIENCIAS/18.mp4"),
    ("gaia-20", "LABORATORIO DE EXPERIENCIAS/20.jpg", None),
)


def compute_fingerprint(source: Path) -> dict:
    size = source.stat().st_size
    h = hashlib.sha256()
    h.update(str(size).encode())
    with open(source, "rb") as f:
        h.update(f.read(131072))
        if size > 262144:
            f.seek(size // 2)
            h.update(f.read(131072))
            f.seek(max(0, size - 131072))
            h.update(f.read(131072))
    return {"size": size, "sha256_sample": h.hexdigest()}


def read_meta(dest: Path) -> dict:
    meta_path = dest / META_FILENAME
    if not meta_path.exists():
        return {}
    try:
        return json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def is_image_up_to_date(dest: Path, fingerprint: dict, meta: dict) -> bool:
    if not ((dest / "thumb.jpg").exists() and (dest / "preview.jpg").exists()):
        return False
    if meta.get("size") != fingerprint["size"] or meta.get("sha256_sample") != fingerprint["sha256_sample"]:
        return False
    expected = sum((w // TILE_SIZE) * (w // 2 // TILE_SIZE) for w in WIDTHS)
    existing = sum(len(list((dest / str(w)).glob("*.jpg"))) for w in WIDTHS if (dest / str(w)).exists())
    return existing == expected


def is_video_up_to_date(dest: Path, video_fp: dict | None, meta: dict) -> bool:
    out_video = dest / VIDEO_FILENAME
    if video_fp is None:
        return not out_video.exists()
    if not out_video.is_file():
        return False
    return (
        meta.get("video_size") == video_fp["size"]
        and meta.get("video_sha256_sample") == video_fp["sha256_sample"]
        and meta.get("video_width") == VIDEO_SIZE[0]
        and meta.get("video_height") == VIDEO_SIZE[1]
    )


def transcode_video(source: Path, dest_file: Path) -> None:
    vw, vh = VIDEO_SIZE
    tmp_file = dest_file.with_suffix(".tmp.mp4")
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(source),
            "-an",
            "-vf",
            f"scale={vw}:{vh}:flags=lanczos",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            VIDEO_CRF,
            "-pix_fmt",
            "yuv420p",
            "-profile:v",
            "high",
            "-level:v",
            "5.1",
            "-movflags",
            "+faststart",
            str(tmp_file),
        ],
        check=True,
    )
    tmp_file.replace(dest_file)


def extract_video_frame(video_source: Path, dest_frame: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(video_source),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(dest_frame),
        ],
        check=True,
    )


def process_one(
    slug: str,
    rel_file: str | None,
    rel_video: str | None,
    source_root: Path,
    output_dir: Path,
    overwrite: bool,
) -> tuple[str, str]:
    video_source = (source_root / rel_video) if rel_video else None
    if video_source is not None and not video_source.is_file():
        raise FileNotFoundError(f"No existe el video fuente para {slug}: {video_source}")

    source = (source_root / rel_file) if rel_file else None
    if source is not None and not source.is_file():
        raise FileNotFoundError(f"No existe la imagen fuente para {slug}: {source}")
    if source is None and video_source is None:
        raise ValueError(f"La escena {slug} debe tener imagen o video fuente.")

    dest = output_dir / slug
    meta = read_meta(dest)
    fingerprint = compute_fingerprint(source if source is not None else video_source)
    video_fp = compute_fingerprint(video_source) if video_source is not None else None

    img_ok = not overwrite and is_image_up_to_date(dest, fingerprint, meta)
    vid_ok = not overwrite and is_video_up_to_date(dest, video_fp, meta)
    if img_ok and vid_ok:
        return slug, "skipped"

    dest.mkdir(parents=True, exist_ok=True)
    if not img_ok:
        tmp_frame: Path | None = None
        img_source = source
        if img_source is None:
            assert video_source is not None
            tmp_frame = dest / "_frame0.jpg"
            extract_video_frame(video_source, tmp_frame)
            img_source = tmp_frame
        try:
            with Image.open(img_source) as raw:
                panorama = raw.convert("RGB") if raw.mode != "RGB" else raw
                panorama.resize(PREVIEW_SIZE, Image.Resampling.LANCZOS).save(
                    dest / "preview.jpg", quality=JPEG_QUALITY, optimize=True
                )
                for width in WIDTHS:
                    height = width // 2
                    level = dest / str(width)
                    level.mkdir(exist_ok=True)
                    resized = panorama if panorama.width == width else panorama.resize((width, height), Image.Resampling.LANCZOS)
                    for row, top in enumerate(range(0, height, TILE_SIZE)):
                        for col, left in enumerate(range(0, width, TILE_SIZE)):
                            resized.crop((left, top, left + TILE_SIZE, top + TILE_SIZE)).save(
                                level / f"{col}-{row}.jpg", quality=JPEG_QUALITY, optimize=True
                            )
        finally:
            if tmp_frame is not None and tmp_frame.exists():
                tmp_frame.unlink()

        tw, th = THUMB_SIZE
        subprocess.run(
            [
                "ffmpeg", "-loglevel", "error", "-y", "-i", str(dest / "preview.jpg"),
                "-vf", f"v360=equirect:flat:yaw=0:pitch=0:h_fov=80:v_fov=50.54:w={tw}:h={th}",
                "-frames:v", "1", "-q:v", "3", "-update", "1", str(dest / "thumb.jpg"),
            ],
            check=True,
        )

    out_video = dest / VIDEO_FILENAME
    if not vid_ok:
        if video_source is not None:
            transcode_video(video_source, out_video)
        elif out_video.exists():
            out_video.unlink()

    new_meta = {"slug": slug, "file": rel_file or rel_video, **fingerprint}
    if video_fp is not None and rel_video is not None:
        new_meta.update(
            {
                "video_file": rel_video,
                "video_size": video_fp["size"],
                "video_sha256_sample": video_fp["sha256_sample"],
                "video_width": VIDEO_SIZE[0],
                "video_height": VIDEO_SIZE[1],
            }
        )
    (dest / META_FILENAME).write_text(json.dumps(new_meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return slug, "generated"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE, help="Carpeta raíz de Gaia World")
    parser.add_argument("--output", type=Path, default=OUTPUT_DIR, help="Carpeta destino public/panoramas")
    parser.add_argument("--workers", type=int, default=min(6, max(1, (os.cpu_count() or 4) // 2)))
    parser.add_argument("--overwrite", action="store_true", help="Regenerar aunque la imagen no haya cambiado")
    parser.add_argument("--scene", type=str, help="Sincronizar solo una escena por slug")
    args = parser.parse_args()

    targets = [item for item in GAIA_SCENES if not args.scene or item[0] == args.scene]
    if not targets:
        raise SystemExit(f"No se encontró la escena '{args.scene}'.")

    generated = skipped = 0
    with ProcessPoolExecutor(max_workers=min(args.workers, len(targets))) as pool:
        futures = {
            pool.submit(process_one, slug, rel_file, rel_video, args.source, args.output, args.overwrite): slug
            for slug, rel_file, rel_video in targets
        }
        for future in as_completed(futures):
            slug, status = future.result()
            if status == "generated":
                generated += 1
            else:
                skipped += 1
            print(f"[{status}] {slug}")

    print(f"Resumen: {generated} generadas, {skipped} sin cambios (total {len(targets)}).")


if __name__ == "__main__":
    main()
