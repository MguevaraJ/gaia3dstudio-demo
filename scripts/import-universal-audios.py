"""Copy Universal category ambient MP3 tracks into public/audios/universal/."""

import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = Path("/home/moises-guevara/Descargas/Universal/audios")
OUTPUT_DIR = ROOT / "public" / "audios" / "universal"

AUDIO_MAPPING: dict[str, str] = {
    "ENTRADA PPAL.MP3": "recepcion.mp3",
    "MUSICA FRANCIA.MP3": "francia.mp3",
    "MUSICA PORTUGUES.mp3": "portugal.mp3",
    "MUSICA ALEMANIA.MP3": "alemania.mp3",
    "MUSICA EEUU.MP3": "inglaterra-eeuu.mp3",
    "NIÑOS.MP3": "ninos.mp3",
    "AUDIO COLOMBIA.MP3": "espanol.mp3",
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=OUTPUT_DIR)
    args = parser.parse_args()

    if not args.source.is_dir():
        raise SystemExit(f"Source directory not found: {args.source}")

    args.output.mkdir(parents=True, exist_ok=True)
    by_lower = {p.name.lower(): p for p in args.source.iterdir() if p.is_file()}

    copied = 0
    for source_name, target_name in AUDIO_MAPPING.items():
        src = by_lower.get(source_name.lower())
        if src is None:
            raise SystemExit(f"Missing expected audio file: {source_name}")
        dest = args.output / target_name
        shutil.copy2(src, dest)
        copied += 1

    print(f"Copied {copied} ambient audio tracks to {args.output}")


if __name__ == "__main__":
    main()
