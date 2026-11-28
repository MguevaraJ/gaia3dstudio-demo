"""Generate the viewer's JPEGs with Python 3, Pillow and FFmpeg (v360 filter)."""

import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "docs" / "concepts"
OUTPUT_DIR = ROOT / "public" / "panoramas"
SCENES = {
    "portico": "Gaia_World_Portico_12K.jpg",
    "punto-2": "Gaia_World_Punto_2_12K.jpg",
    "punto-3": "Gaia_World_Punto_3_12K.jpg",
}
WIDTHS = (3072, 6144, 12288)
TILE_SIZE = 768
PREVIEW_SIZE = (3072, 1536)  # The viewer uses the preview alone during the fade.
THUMB_SIZE = (384, 216)


def generate_scene(scene, filename):
    source = SOURCE_DIR / filename
    destination = OUTPUT_DIR / scene
    destination.mkdir(parents=True, exist_ok=True)

    with Image.open(source) as panorama:
        if panorama.size != (12288, 6144) or panorama.mode != "RGB":
            raise ValueError(f"{filename} must be a 12288 × 6144 RGB panorama")

        preview = panorama.resize(PREVIEW_SIZE, Image.Resampling.LANCZOS)
        preview.save(destination / "preview.jpg", quality=82, optimize=True)

        for width in WIDTHS:
            height = width // 2
            level = destination / str(width)
            level.mkdir(exist_ok=True)
            image = panorama
            if width != panorama.width:
                image = panorama.resize((width, height), Image.Resampling.LANCZOS)

            for row, top in enumerate(range(0, height, TILE_SIZE)):
                for col, left in enumerate(range(0, width, TILE_SIZE)):
                    tile = image.crop((left, top, left + TILE_SIZE, top + TILE_SIZE))
                    tile.save(level / f"{col}-{row}.jpg", quality=82, optimize=True)

    width, height = THUMB_SIZE
    subprocess.run(
        [
            "ffmpeg", "-loglevel", "error", "-y", "-i", str(source),
            "-vf", f"v360=equirect:flat:yaw=0:pitch=0:h_fov=80:v_fov=50.54:w={width}:h={height}",
            "-frames:v", "1", "-q:v", "3", "-update", "1", str(destination / "thumb.jpg"),
        ],
        check=True,
    )

    for name, size in (("preview.jpg", PREVIEW_SIZE), ("thumb.jpg", THUMB_SIZE)):
        with Image.open(destination / name) as image:
            assert image.size == size, f"{scene}/{name} has the wrong dimensions"
            image.load()
    for width in WIDTHS:
        count = (width // TILE_SIZE) * (width // 2 // TILE_SIZE)
        assert len(list((destination / str(width)).glob("*.jpg"))) == count, scene


if __name__ == "__main__":
    for scene, filename in SCENES.items():
        generate_scene(scene, filename)
