#!/usr/bin/env python3
"""Extrae un mapa JSON limpio (escenas, enlaces y puntos) desde un proyecto 3DVista (.vtp)."""

from __future__ import annotations

import argparse
import json
import os
import re
import unicodedata
import zipfile
from pathlib import Path
from typing import Any


def slugify(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized.lower()).strip("-")
    return slug or "scene"


def deg_str(value: float) -> str:
    rounded = round(float(value), 2)
    if rounded == -0.0:
        rounded = 0.0
    return f"{rounded}deg"


def normalize_deg(angle: float) -> float:
    return round(((angle + 180.0) % 360.0) - 180.0, 2)


def clean_popup_label(raw_path: str) -> str:
    name = os.path.basename(raw_path)
    name = re.sub(r"\.[a-zA-Z0-9]+$", "", name)
    return name.strip()


def extract_map(vtp_path: Path) -> dict[str, Any]:
    with zipfile.ZipFile(vtp_path, "r") as zf:
        data = json.loads(zf.read("script.js").decode("utf-8"))

    defs = data.get("preloadPlayer", {}).get("definitions", [])
    by_id: dict[str, dict[str, Any]] = {
        d["id"]: d for d in defs if isinstance(d, dict) and "id" in d
    }
    locale_data: dict[str, Any] = data.get("locales", [{}])[0].get("data", {})

    # Respetar el orden de medias si existe
    media_order: dict[str, int] = {}
    for idx, ref in enumerate(data.get("medias", [])):
        if isinstance(ref, str):
            media_order[ref.replace("this.", "")] = idx

    panoramas = [d for d in defs if isinstance(d, dict) and d.get("class") == "PanoramaEditable"]
    panoramas.sort(key=lambda p: media_order.get(p["id"], 999999))

    # Construir mapa de ID interno -> slug único
    id_to_slug: dict[str, str] = {}
    used_slugs: set[str] = set()
    for p in panoramas:
        pid = p["id"]
        label = locale_data.get(f"{pid}.label", {}).get("value")
        paths = p.get("paths", [])
        fallback_name = Path(paths[0]).stem if paths else pid
        name = (label or fallback_name).strip()
        base_slug = slugify(name)
        slug = base_slug
        counter = 2
        while slug in used_slugs:
            slug = f"{base_slug}-{counter}"
            counter += 1
        used_slugs.add(slug)
        id_to_slug[pid] = slug

    # Primera pasada: extraer enlaces brutos para poder inferir arrivalYaw
    raw_links: dict[str, list[dict[str, Any]]] = {}
    for p in panoramas:
        pid = p["id"]
        links: list[dict[str, Any]] = []
        seen_targets: set[str] = set()
        for ov_ref in p.get("overlays", []):
            ov = by_id.get(str(ov_ref).replace("this.", ""))
            if not ov or ov.get("class") != "HotspotPanoramaOverlayEditable":
                continue
            items = ov.get("items") or []
            if not items:
                continue
            first_item = items[0]
            if isinstance(first_item, str):
                first_item = by_id.get(first_item.replace("this.", ""), {})
            if not isinstance(first_item, dict):
                continue
            yaw = first_item.get("yaw", 0.0)
            pitch = first_item.get("pitch", 0.0)
            for ar_ref in ov.get("areas", []):
                ar = by_id.get(str(ar_ref).replace("this.", ""))
                if not ar:
                    continue
                for b in ar.get("behaviours", []):
                    if b.get("action") == "openPanorama":
                        target_id = str(b.get("media", "")).replace("this.", "")
                        if target_id in id_to_slug and target_id not in seen_targets:
                            seen_targets.add(target_id)
                            links.append({"target_id": target_id, "yaw": float(yaw), "pitch": float(pitch)})
        raw_links[pid] = links

    scenes: list[dict[str, Any]] = []
    for p in panoramas:
        pid = p["id"]
        slug = id_to_slug[pid]
        label = locale_data.get(f"{pid}.label", {}).get("value")
        paths = p.get("paths", [])
        image = os.path.basename(paths[0]) if paths else f"{slug}.png"
        name = (label or Path(image).stem).strip()

        cam_id = str(p.get("camera", "")).replace("this.", "")
        cam = by_id.get(cam_id, {})
        init_pos = cam.get("initialPosition", {})
        initial_view = {
            "yaw": deg_str(init_pos.get("yaw", 0.0)),
            "pitch": deg_str(init_pos.get("pitch", 0.0)),
            "hfov": round(float(init_pos.get("hfov", 95.0)), 2),
        }

        links: list[dict[str, Any]] = []
        for lnk in raw_links[pid]:
            tid = lnk["target_id"]
            # Si el destino tiene enlace de regreso, mirar en dirección opuesta al enlace de regreso
            back_link = next((bl for bl in raw_links.get(tid, []) if bl["target_id"] == pid), None)
            arrival_yaw = normalize_deg(back_link["yaw"] + 180.0) if back_link else round(lnk["yaw"], 2)
            links.append(
                {
                    "nodeId": id_to_slug[tid],
                    "position": {
                        "yaw": deg_str(lnk["yaw"]),
                        "pitch": deg_str(lnk["pitch"]),
                    },
                    "arrivalYaw": arrival_yaw,
                }
            )

        points: list[dict[str, Any]] = []
        for ov_ref in p.get("overlays", []):
            ov = by_id.get(str(ov_ref).replace("this.", ""))
            if not ov or ov.get("class") != "PopupPanoramaOverlayEditable":
                continue
            ov_id = ov["id"]
            raw_popup_path = locale_data.get(f"{ov_id}.path", {}).get("value", "")
            point_label = clean_popup_label(raw_popup_path) if raw_popup_path else ov_id
            points.append(
                {
                    "label": point_label,
                    "position": {
                        "yaw": deg_str(ov.get("yaw", 0.0)),
                        "pitch": deg_str(ov.get("pitch", 0.0)),
                    },
                }
            )

        scene_entry: dict[str, Any] = {
            "id": slug,
            "name": name,
            "image": image,
            "initialView": initial_view,
            "links": links,
        }
        if points:
            scene_entry["points"] = points
        scenes.append(scene_entry)

    return {
        "initialSceneId": scenes[0]["id"] if scenes else None,
        "sceneCount": len(scenes),
        "scenes": scenes,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extrae mapa JSON limpio desde un archivo .vtp de 3DVista.")
    parser.add_argument("vtp", type=Path, help="Ruta al archivo project.vtp")
    parser.add_argument("output", type=Path, help="Ruta del archivo JSON de salida")
    args = parser.parse_args()

    result = extract_map(args.vtp)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total_links = sum(len(s["links"]) for s in result["scenes"])
    total_points = sum(len(s.get("points", [])) for s in result["scenes"])
    print(f"Generado {args.output}: {result['sceneCount']} escenas, {total_links} enlaces, {total_points} puntos.")


if __name__ == "__main__":
    main()
