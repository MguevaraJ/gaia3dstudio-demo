"""Sync or update Universal 360° panoramas from panoramas2 into tiled JPEGs."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import unicodedata
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
CATEGORIES_JSON = ROOT / "docs" / "universal-categories.json"
MAPPING_JSON = ROOT / "docs" / "universal-mapping.json"
DEFAULT_SOURCE = Path(
    os.environ.get("UNIVERSAL_PANORAMAS_DIR", "/home/moises-guevara/Descargas/Universal/panoramas2")
)
OUTPUT_DIR = ROOT / "public" / "panoramas"
META_FILENAME = ".source-meta.json"
WIDTHS = (3072, 6144)
TILE_SIZE = 768
PREVIEW_SIZE = (3072, 1536)
THUMB_SIZE = (384, 216)
JPEG_QUALITY = 80


def normalize_text(value: str) -> str:
    nfkd = unicodedata.normalize("NFKD", value.strip().lower())
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def load_catalog() -> list[dict]:
    categories = json.loads(CATEGORIES_JSON.read_text(encoding="utf-8"))
    scenes: list[dict] = []
    for cat in categories:
        for s in cat["scenes"]:
            scenes.append({
                "slug": s["slug"],
                "label": s["label"],
                "file": s["file"],
                "category_id": cat["id"],
                "category_name": cat["name"],
            })
    return scenes


def update_manifest_file_path(slug: str, new_rel_file: str) -> None:
    for json_path, is_cat in ((CATEGORIES_JSON, True), (MAPPING_JSON, False)):
        data = json.loads(json_path.read_text(encoding="utf-8"))
        entries = [s for c in data for s in c["scenes"]] if is_cat else data
        for item in entries:
            if item["slug"] == slug:
                item["file"] = new_rel_file
        json_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def resolve_scene_query(catalog: list[dict], query: str) -> dict:
    q = normalize_text(query)
    slug_candidate = q if q.startswith("escena-") else f"escena-{q}"
    for s in catalog:
        if s["slug"] == q or s["slug"] == slug_candidate:
            return s
    matches = [
        s for s in catalog
        if q in normalize_text(s["label"]) or q in normalize_text(s["slug"]) or q in normalize_text(s["file"])
    ]
    if len(matches) == 1:
        return matches[0]
    if not matches:
        raise SystemExit(f"No se encontró ninguna escena que coincida con '{query}'. Usa --list para ver el catálogo.")
    options = "\n".join(f"  - {m['slug']} ({m['category_name']} · {m['label']})" for m in matches)
    raise SystemExit(f"Consulta ambigua '{query}'. Coincidencias:\n{options}")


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


def is_up_to_date(dest: Path, fingerprint: dict) -> bool:
    meta_path = dest / META_FILENAME
    if not (meta_path.exists() and (dest / "thumb.jpg").exists() and (dest / "preview.jpg").exists()):
        return False
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if meta.get("size") != fingerprint["size"] or meta.get("sha256_sample") != fingerprint["sha256_sample"]:
        return False
    expected = sum((w // TILE_SIZE) * (w // 2 // TILE_SIZE) for w in WIDTHS)
    existing = sum(len(list((dest / str(w)).glob("*.jpg"))) for w in WIDTHS if (dest / str(w)).exists())
    return existing == expected


def process_one(slug: str, rel_file: str, source: Path, output_dir: Path, overwrite: bool) -> tuple[str, str]:
    if not source.is_file():
        raise FileNotFoundError(f"No existe la imagen fuente para {slug}: {source}")
    dest = output_dir / slug
    fingerprint = compute_fingerprint(source)
    if not overwrite and is_up_to_date(dest, fingerprint):
        return slug, "skipped"

    dest.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as raw:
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

    tw, th = THUMB_SIZE
    subprocess.run(
        [
            "ffmpeg", "-loglevel", "error", "-y", "-i", str(dest / "preview.jpg"),
            "-vf", f"v360=equirect:flat:yaw=0:pitch=0:h_fov=80:v_fov=50.54:w={tw}:h={th}",
            "-frames:v", "1", "-q:v", "3", "-update", "1", str(dest / "thumb.jpg"),
        ],
        check=True,
    )
    meta = {"slug": slug, "file": rel_file, **fingerprint}
    (dest / META_FILENAME).write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return slug, "generated"


def print_catalog(catalog: list[dict], source_root: Path) -> None:
    current_cat = None
    for s in catalog:
        if s["category_id"] != current_cat:
            current_cat = s["category_id"]
            print(f"\n[{s['category_id']}] {s['category_name']}")
        exists = "OK" if (source_root / s["file"]).is_file() else "MISSING"
        print(f"  {s['slug']:14s} | {s['label']:38s} | {s['file']} ({exists})")


def handle_set_single(catalog: list[dict], query: str, new_image: Path, source_root: Path, output_dir: Path) -> None:
    scene = resolve_scene_query(catalog, query)
    new_image = new_image.expanduser().resolve()
    if not new_image.is_file():
        raise SystemExit(f"No se encontró el archivo de imagen: {new_image}")

    rel_file = scene["file"]
    source_to_process = new_image
    if source_root.is_dir():
        sr_resolved = source_root.resolve()
        try:
            rel_inside = new_image.relative_to(sr_resolved).as_posix()
            rel_file = rel_inside
        except ValueError:
            folder = Path(scene["file"]).parent
            target_in_source = sr_resolved / folder / new_image.name
            target_in_source.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(new_image, target_in_source)
            rel_file = target_in_source.relative_to(sr_resolved).as_posix()
            source_to_process = target_in_source
        if rel_file != scene["file"]:
            update_manifest_file_path(scene["slug"], rel_file)

    slug, _ = process_one(scene["slug"], rel_file, source_to_process, output_dir, overwrite=True)
    print(f"Actualizada '{slug}' ({scene['label']}) <- {rel_file}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE, help="Carpeta raíz panoramas2")
    parser.add_argument("--output", type=Path, default=OUTPUT_DIR, help="Carpeta destino public/panoramas")
    parser.add_argument("--workers", type=int, default=min(6, max(1, (os.cpu_count() or 4) // 2)))
    parser.add_argument("--overwrite", action="store_true", help="Regenerar aunque la imagen no haya cambiado")
    parser.add_argument("--list", action="store_true", help="Listar las 45 escenas, nombres y rutas mapeadas")
    parser.add_argument("--scene", type=str, help="Sincronizar solo una escena por slug o nombre")
    parser.add_argument("--set", nargs=2, metavar=("ESCENA", "IMAGEN"), help="Reemplazar una escena con una nueva imagen")
    args = parser.parse_args()

    catalog = load_catalog()
    if args.list:
        print_catalog(catalog, args.source)
        return
    if args.set:
        handle_set_single(catalog, args.set[0], Path(args.set[1]), args.source, args.output)
        return

    targets = [resolve_scene_query(catalog, args.scene)] if args.scene else catalog
    generated = skipped = 0
    with ProcessPoolExecutor(max_workers=min(args.workers, len(targets))) as pool:
        futures = {
            pool.submit(process_one, s["slug"], s["file"], args.source / s["file"], args.output, args.overwrite): s
            for s in targets
        }
        for fut in as_completed(futures):
            slug, status = fut.result()
            if status == "generated":
                generated += 1
                print(f"  [actualizada] {slug}")
            else:
                skipped += 1

    print(f"Listo: {generated} generadas, {skipped} sin cambios (total {len(targets)})")


if __name__ == "__main__":
    main()
