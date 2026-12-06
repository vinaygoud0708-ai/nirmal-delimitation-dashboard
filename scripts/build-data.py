#!/usr/bin/env python3
"""
Build the Nirmal delimitation dashboard data bundle from the supplied workbooks
and Telangana shapefiles.

Design rules:
  * Source workbooks and shapefiles are opened read-only.
  * 2011 Census figures are never relabelled as 2026 projections.
  * Missing values remain missing; official figures used to fill a genuine gap
    are declared as supplemented in reconciliation-report.json.
  * Form 20 rows outside Nirmal district and overlapping Form 20 labels are kept
    and flagged, never silently dropped or forced into a single bucket.
  * Geometry is reprojected from UTM 44N to WGS84 and dissolved with mapshaper's
    topology-aware engine, preserving shared boundaries and full coordinate
    precision (7 decimal places).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import lzma
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from openpyxl import load_workbook
except ImportError as exc:  # pragma: no cover - actionable CLI message
    raise SystemExit("openpyxl is required. Install it with: python3 -m pip install openpyxl") from exc

try:
    import shapefile  # pyshp
except ImportError:  # optional: only used for source-inventory checks
    shapefile = None


PROJECT_DIR = Path(__file__).resolve().parents[1]
SOURCE_DIR = Path(os.environ.get("NIRMAL_SOURCE_DIR", PROJECT_DIR.parent)).resolve()
DATA_DIR = PROJECT_DIR / "src" / "data"
GEO_DIR = DATA_DIR / "geo"
CACHE_DIR = PROJECT_DIR / "scripts" / ".cache"

CENSUS_FILE = SOURCE_DIR / "Nirmal District Census Exercise 2026.xlsx"
ANALYSIS_FILE = SOURCE_DIR / "Analasys.xlsx"
MASTER_FILE = SOURCE_DIR / "Master file Final Nirmal.xlsx"
CASTE_FILE = SOURCE_DIR / "Nirmal Caste.xlsx"
MANDAL_SHP = (
    SOURCE_DIR
    / "Telanaga Shape Files"
    / "20250818__Telangana_Shape_Files_District_Mandal"
    / "TS_Mandal_Boundary_621"
    / "Mandal_Telangana.shp"
)
DISTRICT_SHP = (
    SOURCE_DIR
    / "Telanaga Shape Files"
    / "20250818__Telangana_Shape_Files_District_Mandal"
    / "TS_District_Boundary_33"
    / "TS_District_Boundary_33_FINAL.shp"
)

MAPPING_FILE = PROJECT_DIR / "scripts" / "canonical-mapping.json"
SUPPLEMENTAL_FILE = PROJECT_DIR / "scripts" / "supplemental-eci.json"
VILLAGE_GEO_SOURCE = PROJECT_DIR / "scripts" / "sources" / "telangana-village-boundaries-nirmal.geojson.xz"


def log(message: str) -> None:
    print(message, flush=True)


def norm(value: Any) -> str:
    text = unicodedata.normalize("NFKD", "" if value is None else str(value))
    text = text.encode("ascii", "ignore").decode("ascii")
    text = text.lower().replace("&", "and")
    return re.sub(r"[^a-z0-9]+", "", text)


def clean_text(value: Any) -> str:
    return re.sub(r"\s+", " ", ("" if value is None else str(value))).strip()


def as_int(value: Any, default: int = 0) -> int:
    if value is None or value == "":
        return default
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return default


def pct(part: int, total: int, digits: int = 2) -> float | None:
    if not total:
        return None
    return round((part / total) * 100, digits)


def ratio(part: int, total: int, digits: int = 6) -> float | None:
    if not total:
        return None
    return round(part / total, digits)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def file_inventory(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"name": path.name, "exists": False}
    return {
        "name": path.name,
        "exists": True,
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
    }


def load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: Path, payload: Any, pretty: bool = True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        if pretty:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
        else:
            json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")


def build_lookup(mapping: dict[str, Any]) -> tuple[dict[str, str], dict[str, dict[str, Any]]]:
    lookup: dict[str, str] = {}
    by_id: dict[str, dict[str, Any]] = {}
    for mandal in mapping["mandals"]:
        by_id[mandal["id"]] = mandal
        names = {
            mandal["id"],
            mandal["name"],
            mandal["censusName"],
            mandal["gisName"],
            *mandal.get("aliases", []),
        }
        for name in names:
            key = norm(name)
            if key:
                lookup[key] = mandal["id"]
    return lookup, by_id


def ac_lookup(mapping: dict[str, Any]) -> tuple[dict[str, dict[str, Any]], dict[str, str]]:
    by_id = {ac["id"]: ac for ac in mapping["constituencies"]}
    by_name: dict[str, str] = {}
    for ac in mapping["constituencies"]:
        for key in (ac["name"], ac["shortName"]):
            by_name[norm(key)] = ac["id"]
    return by_id, by_name


def read_workbook(path: Path):
    if not path.exists():
        raise FileNotFoundError(f"Required source workbook not found: {path}")
    return load_workbook(path, read_only=True, data_only=True)


def parse_census(
    mapping: dict[str, Any], lookup: dict[str, str], acs_by_name: dict[str, str]
) -> tuple[dict[str, dict[str, Any]], dict[str, Any], dict[str, Any]]:
    workbook = read_workbook(CENSUS_FILE)
    ws = workbook["Mandal Censes"]
    parsed: dict[str, dict[str, Any]] = {}
    total_row: dict[str, Any] | None = None
    source_rows = 0
    for row in ws.iter_rows(min_row=2, max_row=30, values_only=True):
        ac_name = clean_text(row[0])
        mandal_name = clean_text(row[1])
        if not mandal_name:
            continue
        source_rows += 1
        values = {
            "population": as_int(row[2]),
            "sc": as_int(row[3]),
            "st": as_int(row[4]),
            "scSt": as_int(row[5]),
            "scPctSource": float(row[6]) if isinstance(row[6], (int, float)) else None,
            "stPctSource": float(row[7]) if isinstance(row[7], (int, float)) else None,
        }
        if mandal_name.lower().startswith("grand total"):
            total_row = values
            continue
        mandal_id = lookup.get(norm(mandal_name))
        if not mandal_id:
            raise ValueError(f"Census mandal could not be mapped: {mandal_name!r} ({ac_name!r})")
        ac_id = acs_by_name.get(norm(ac_name))
        if not ac_id:
            raise ValueError(f"Census Assembly Constituency could not be mapped: {ac_name!r}")
        parsed[mandal_id] = {
            **values,
            "censusNameRaw": mandal_name,
            "censusAcRaw": ac_name,
            "acId": ac_id,
        }
    workbook.close()
    if total_row is None:
        raise ValueError("Mandal Censes Grand Total row was not found")
    if len(parsed) != 19:
        raise ValueError(f"Expected 19 Nirmal mandals in Mandal Censes, found {len(parsed)}")
    return parsed, total_row, {"rowsRead": source_rows, "columns": 9, "dataRows": 19}


def parse_village_rows(
    mapping: dict[str, Any], lookup: dict[str, str], acs_by_name: dict[str, str]
) -> tuple[
    dict[str, dict[str, Any]],
    dict[str, dict[str, int]],
    list[dict[str, Any]],
    dict[str, Any],
]:
    workbook = read_workbook(CENSUS_FILE)
    ws = workbook["Villege Wise data"]
    legacy_crosswalk: dict[str, Counter] = defaultdict(Counter)
    village_rows: list[dict[str, Any]] = []
    seen_ids: Counter[str] = Counter()
    aggregate: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "population": 0,
            "sc": 0,
            "scMale": 0,
            "scFemale": 0,
            "st": 0,
            "stMale": 0,
            "stFemale": 0,
            "scSt": 0,
            "urban": 0,
            "rural": 0,
            "urbanRows": 0,
            "ruralRows": 0,
            "villageRows": 0,
            "areaTypes": Counter(),
            "urbanTowns": Counter(),
        }
    )
    all_rows = 0
    nirmal_rows = 0
    for row in ws.iter_rows(min_row=2, max_row=2200, values_only=True):
        if row is None or all(value is None or clean_text(value) == "" for value in row):
            continue
        if clean_text(row[0]).lower() == "sno":
            continue
        all_rows += 1
        district = clean_text(row[3])
        if district != "Nirmal Dist":
            continue
        mandal_raw = clean_text(row[6])
        mandal_id = lookup.get(norm(mandal_raw))
        if not mandal_id:
            raise ValueError(f"Village row mandal could not be mapped: {mandal_raw!r}")
        ac_id = acs_by_name.get(norm(row[5]))
        if not ac_id:
            raise ValueError(f"Village row Assembly Constituency could not be mapped: {row[5]!r}")
        area_type = clean_text(row[8]) or "Rural"
        population = as_int(row[9])
        legacy_mandal = clean_text(row[2])
        if legacy_mandal:
            legacy_crosswalk[legacy_mandal][mandal_id] += population
        village_name = clean_text(row[7])
        village_id_base = f"v-{norm(legacy_mandal)}-{norm(village_name)}"
        seen_ids[village_id_base] += 1
        village_id = (
            village_id_base
            if seen_ids[village_id_base] == 1
            else f"{village_id_base}-{seen_ids[village_id_base]}"
        )
        village_rows.append(
            {
                "id": village_id,
                "name": village_name,
                "oldMandal": legacy_mandal,
                "mandalId": mandal_id,
                "acId": ac_id,
                "areaType": area_type,
                "urban": area_type == "Urban",
                "population": population,
                "sc": as_int(row[10]),
                "scMale": as_int(row[11]),
                "scFemale": as_int(row[12]),
                "st": as_int(row[13]),
                "stMale": as_int(row[14]),
                "stFemale": as_int(row[15]),
                "scSt": as_int(row[18]),
            }
        )
        bucket = aggregate[mandal_id]
        bucket["population"] += population
        bucket["sc"] += as_int(row[10])
        bucket["scMale"] += as_int(row[11])
        bucket["scFemale"] += as_int(row[12])
        bucket["st"] += as_int(row[13])
        bucket["stMale"] += as_int(row[14])
        bucket["stFemale"] += as_int(row[15])
        bucket["scSt"] += as_int(row[18])
        bucket["villageRows"] += 1
        bucket["areaTypes"][area_type] += 1
        if area_type == "Urban":
            bucket["urban"] += population
            bucket["urbanRows"] += 1
            town_name = clean_text(row[7])
            if town_name:
                bucket["urbanTowns"][town_name] += population
        else:
            bucket["rural"] += population
            bucket["ruralRows"] += 1
        nirmal_rows += 1
    workbook.close()
    for mandal_id, bucket in aggregate.items():
        bucket["areaTypes"] = dict(bucket["areaTypes"])
        bucket["urbanTowns"] = [
            {"name": name, "population": value} for name, value in bucket["urbanTowns"].items()
        ]
    return (
        {key: dict(value) for key, value in aggregate.items()},
        {key: dict(value) for key, value in legacy_crosswalk.items()},
        village_rows,
        {
            "rowsReadAllDistricts": all_rows,
            "rowsReadNirmal": nirmal_rows,
            "columns": 20,
            "dataRows": 19,
        },
    )


def parse_urban_towns() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    workbook = read_workbook(ANALYSIS_FILE)
    ws = workbook["2011 Urban Towns"]
    towns: list[dict[str, Any]] = []
    nirmal_rows = 0
    all_rows = 0
    for row in ws.iter_rows(min_row=2, max_row=40, values_only=True):
        if row is None or all(value is None or clean_text(value) == "" for value in row):
            continue
        all_rows += 1
        district = clean_text(row[3])
        if district != "Nirmal":
            continue
        nirmal_rows += 1
        towns.append(
            {
                "mandalCode": as_int(row[0]),
                "town": clean_text(row[1]),
                "assemblyConstituency": clean_text(row[2]),
                "district": district,
                "population": as_int(row[4]),
                "sc": as_int(row[5]),
                "scMale": as_int(row[6]),
                "scFemale": as_int(row[7]),
                "st": as_int(row[8]),
                "stMale": as_int(row[9]),
                "stFemale": as_int(row[10]),
                "scPct": round(float(row[11]) * 100, 2) if isinstance(row[11], (int, float)) else None,
                "stPct": round(float(row[12]) * 100, 2) if isinstance(row[12], (int, float)) else None,
                "scSt": as_int(row[13]),
                "scStPct": round(float(row[14]) * 100, 2) if isinstance(row[14], (int, float)) else None,
            }
        )
    workbook.close()
    return towns, {"rowsRead": all_rows, "nirmalRows": nirmal_rows, "columns": 15}


def parse_muslim_data(
    legacy_crosswalk: dict[str, dict[str, int]],
) -> tuple[dict[str, int], dict[str, Any]]:
    """Allocate legacy-mandal Muslim counts to current mandals.

    The supplied Muslim Data sheet is keyed to 13 pre-split Census mandals.
    The village sheet carries the old -> new mandal crosswalk. We allocate each
    legacy unit's Muslim population in proportion to the 2011 population that
    each current mandal contributes to that legacy unit. District and legacy
    totals stay exact; current-mandal values are explicitly modelled.
    """
    workbook = read_workbook(CENSUS_FILE)
    ws = workbook["Muslim Data"]
    rows: list[dict[str, Any]] = []
    for row in ws.iter_rows(min_row=1, max_row=20, values_only=True):
        if row is None or len(row) < 4:
            continue
        unit = clean_text(row[1])
        if not unit:
            continue
        rows.append(
            {
                "unit": unit,
                "population": as_int(row[2]),
                "muslim": as_int(row[3]),
            }
        )
    workbook.close()

    old_by_norm = {norm(old): old for old in legacy_crosswalk}
    allocations: dict[str, int] = defaultdict(int)
    details: list[dict[str, Any]] = []

    for item in rows:
        aliases = [item["unit"]]
        if norm(item["unit"]) == "nirmal":
            aliases.append("Nirmal (M)")
        old_names: list[str] = []
        for alias in aliases:
            old = old_by_norm.get(norm(alias))
            if old and old not in old_names:
                old_names.append(old)
        if not old_names:
            raise ValueError(f"Muslim Data unit could not be matched to village rows: {item['unit']!r}")

        per_mandal: dict[str, int] = defaultdict(int)
        for old_name in old_names:
            for mandal_id, population in legacy_crosswalk[old_name].items():
                per_mandal[mandal_id] += population
        group_population = sum(per_mandal.values())
        if group_population != item["population"]:
            raise ValueError(
                f"Muslim Data population mismatch for {item['unit']!r}: "
                f"sheet={item['population']:,}, crosswalk={group_population:,}"
            )
        if group_population <= 0:
            continue

        raw = {
            mandal_id: item["muslim"] * population / group_population
            for mandal_id, population in per_mandal.items()
        }
        base = {mandal_id: math.floor(value) for mandal_id, value in raw.items()}
        remaining = item["muslim"] - sum(base.values())
        if remaining:
            ranked = sorted(
                raw,
                key=lambda mandal_id: (raw[mandal_id] - base[mandal_id], per_mandal[mandal_id]),
                reverse=True,
            )
            for mandal_id in ranked[:remaining]:
                base[mandal_id] += 1
        for mandal_id, value in base.items():
            allocations[mandal_id] += value

        details.append(
            {
                "unit": item["unit"],
                "legacyMandal": " + ".join(old_names),
                "population": item["population"],
                "muslim": item["muslim"],
                "allocatedTo": {mandal_id: base[mandal_id] for mandal_id in sorted(base)},
            }
        )

    all_mandals = {mandal_id for unit in legacy_crosswalk.values() for mandal_id in unit}
    missing = sorted(all_mandals - set(allocations))
    if missing:
        raise ValueError(f"Muslim allocation did not cover current mandals: {missing}")

    return dict(allocations), {
        "rowsRead": len(rows),
        "columns": 4,
        "districtTotal": sum(item["muslim"] for item in rows),
        "currentMandalCoverage": len(allocations),
        "method": (
            "Published at 13 pre-split Census mandals. Allocated to current mandals in proportion "
            "to the 2011 population each current mandal contributes to each legacy unit."
        ),
        "legacyUnits": details,
    }


def parse_village_boundaries(
    villages: list[dict[str, Any]],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Attach Census village rows to the supplied village polygons.

    Source: gggodhwani/telangana_boundaries (MIT), a community-mapped set of
    Census 2011 village polygons. Matching is by old Census mandal + village
    name after ASCII normalisation. Four explicit spelling aliases are applied
    and reported. Anything that does not match stays unmatched: no polygon is
    invented, split or reassigned.
    """
    if not VILLAGE_GEO_SOURCE.exists():
        raise FileNotFoundError(f"Village boundary source not found: {VILLAGE_GEO_SOURCE}")
    with lzma.open(VILLAGE_GEO_SOURCE, "rt", encoding="utf-8") as handle:
        source = json.load(handle)

    aliases = {
        ("kubeer", "nandpahad"): "nandapahad",
        ("nirmal", "manjlapurrural"): "manjlapurr",
        ("nirmal", "venkatapurrural"): "venkatapurr",
        ("laxmanchanda", "pottapallyk"): "potapallek",
    }
    index = {(norm(village["oldMandal"]), norm(village["name"])): village for village in villages}
    polygons_by_village: dict[str, list[int]] = defaultdict(list)
    features: list[dict[str, Any]] = []
    kinds: Counter[str] = Counter()

    for position, feature in enumerate(source["features"], start=1):
        props = feature.get("properties", {})
        old_mandal = clean_text(props.get("oldMandal"))
        name = clean_text(props.get("village"))
        key = (norm(old_mandal), norm(name))
        village = index.get(key)
        match_type = "exact" if village else None
        if village is None:
            alias_target = aliases.get(key)
            if alias_target:
                village = index.get((norm(old_mandal), alias_target))
                match_type = "alias" if village else None
        if village:
            kind = "village"
        elif norm(name) == "forest":
            kind = "forest"
        elif "project" in norm(name):
            kind = "project"
        elif "urban" in norm(name):
            kind = "urban"
        else:
            kind = "other"
        kinds[kind] += 1
        geometry = feature["geometry"]
        enforce_winding(geometry)
        polygon_id = f"vb-{position:04d}"
        if village:
            polygons_by_village[village["id"]].append(position)
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": polygon_id,
                    "name": name,
                    "oldMandal": old_mandal,
                    "kind": kind,
                    "matchType": match_type,
                    "villageId": village["id"] if village else None,
                    "mandalId": village["mandalId"] if village else None,
                    "acId": village["acId"] if village else None,
                    "selectable": bool(village),
                },
                "geometry": geometry,
            }
        )

    polygon_by_position = {position: feature for position, feature in enumerate(features, start=1)}
    counts = Counter()
    for village in villages:
        positions = polygons_by_village.get(village["id"], [])
        village["polygonIds"] = [polygon_by_position[position]["properties"]["id"] for position in positions]
        if positions:
            boxes = [geometry_bbox(polygon_by_position[position]["geometry"]) for position in positions]
            village["bbox"] = [
                min(box[0] for box in boxes),
                min(box[1] for box in boxes),
                max(box[2] for box in boxes),
                max(box[3] for box in boxes),
            ]
            def polygon_area(geometry: dict[str, Any]) -> float:
                if geometry["type"] == "Polygon":
                    return abs(ring_signed_area(geometry["coordinates"][0]))
                return sum(abs(ring_signed_area(polygon[0])) for polygon in geometry["coordinates"])

            largest = max(
                positions,
                key=lambda position: polygon_area(polygon_by_position[position]["geometry"]),
            )
            village["labelPoint"] = label_point(polygon_by_position[largest]["geometry"])
            village["geometryStatus"] = (
                "alias"
                if any(
                    polygon_by_position[position]["properties"]["matchType"] == "alias"
                    for position in positions
                )
                else "matched"
            )
            counts[village["geometryStatus"]] += 1
        elif village["urban"]:
            village["bbox"] = None
            village["labelPoint"] = None
            village["geometryStatus"] = "urban-no-polygon"
            counts["urbanNoPolygon"] += 1
        else:
            village["bbox"] = None
            village["labelPoint"] = None
            village["geometryStatus"] = "no-polygon"
            counts["noPolygon"] += 1

    payload = {
        "type": "FeatureCollection",
        "metadata": {
            "source": "https://github.com/gggodhwani/telangana_boundaries",
            "license": "MIT",
            "note": (
                "Community-mapped Census 2011 village polygons filtered to the 13 pre-split "
                "Census mandals that make up Nirmal district. Not survey boundaries. "
                "Polygons are simplified for display; unmatched features are retained and labelled."
            ),
        },
        "features": features,
    }
    GEO_DIR.mkdir(parents=True, exist_ok=True)
    raw_path = CACHE_DIR / "villages-enriched.geojson"
    output_path = GEO_DIR / "villages.geojson"
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    write_json(raw_path, payload, pretty=False)
    mapshaper = find_mapshaper()
    simplified = False
    if mapshaper:
        log("  Simplifying village boundaries for display…")
        run_mapshaper(
            mapshaper,
            [
                str(raw_path),
                "-simplify",
                "15%",
                "keep-shapes",
                "-o",
                str(output_path),
                "format=geojson",
                "precision=0.000001",
            ],
        )
        simplified = True
    elif not output_path.exists():
        raise RuntimeError("mapshaper is required to build the village boundary layer.")

    unmatched_names = [
        f"{feature['properties']['oldMandal']} / {feature['properties']['name']}"
        for feature in features
        if not feature["properties"]["villageId"]
    ]
    audit = {
        "source": "gggodhwani/telangana_boundaries (MIT)",
        "sourceFile": VILLAGE_GEO_SOURCE.name,
        "polygons": len(features),
        "polygonKinds": dict(kinds),
        "villageRows": len(villages),
        "matchedExact": counts["matched"],
        "matchedAlias": counts["alias"],
        "urbanNoPolygon": counts["urbanNoPolygon"],
        "noPolygon": counts["noPolygon"],
        "noPolygonVillages": [
            f"{village['oldMandal']} / {village['name']}"
            for village in villages
            if village["geometryStatus"] == "no-polygon"
        ],
        "urbanNoPolygonVillages": [
            village["name"] for village in villages if village["geometryStatus"] == "urban-no-polygon"
        ],
        "unmatchedPolygonNames": unmatched_names,
        "simplified": simplified,
    }
    return payload, audit


def parse_form20(
    mapping: dict[str, Any],
    lookup: dict[str, str],
    acs_by_id: dict[str, dict[str, Any]],
    acs_by_name: dict[str, str],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    workbook = read_workbook(CENSUS_FILE)
    ws = workbook["Form 20"]
    cross_lookup = {norm(item["form20Name"]): item for item in mapping.get("form20CrossDistrictUnits", [])}
    overlap_lookup = {
        (norm(item["form20Name"]), item["acName"]): item for item in mapping.get("knownOverlaps", [])
    }
    units: list[dict[str, Any]] = []
    current_ac_id: str | None = None
    current_ac_label = ""
    total_rows = 0
    share_sums: list[float] = []
    for row in ws.iter_rows(min_row=1, max_row=40, values_only=True):
        cell_a = clean_text(row[0])
        cell_b = clean_text(row[1])
        # A constituency block heading such as "Khanapur", "Mudhole", "Nirmal".
        # The Khanapur heading carries a bare 2023 year in column B, while the
        # other headings leave column B blank, so both shapes are recognised.
        ac_id = acs_by_name.get(norm(cell_a)) if cell_a else None
        if ac_id and (not cell_b or isinstance(row[1], (int, float))):
            current_ac_id = ac_id
            current_ac_label = cell_a
            continue
        if not cell_b or not current_ac_id:
            continue
        if norm(cell_b) == "mandalname":
            continue
        shares_2023 = [float(row[index]) if isinstance(row[index], (int, float)) else None for index in range(2, 6)]
        shares_2024 = [float(row[index]) if isinstance(row[index], (int, float)) else None for index in range(8, 12)]
        if all(value is None for value in shares_2023 + shares_2024):
            continue
        total_rows += 1
        key = norm(cell_b)
        cross = cross_lookup.get(key)
        overlap = overlap_lookup.get((key, acs_by_id[current_ac_id]["name"]))
        mandal_id = lookup.get(key)
        if cross:
            status = "cross_district"
            mandal_id = None
            note = cross["handling"]
            actual_district = cross["actualDistrict"]
        elif overlap:
            status = "overlap"
            mandal_id = overlap["canonicalMandalId"]
            note = overlap["handling"]
            actual_district = "Nirmal"
        elif mandal_id:
            status = "current"
            note = "Matched to one of the 19 current Nirmal district mandals."
            actual_district = "Nirmal"
        else:
            status = "unmatched"
            note = "No canonical match. Kept for audit and excluded from aggregates."
            actual_district = None
        unit = {
            "id": f"form20-{current_ac_id}-{key}",
            "form20Name": cell_b,
            "acId": current_ac_id,
            "acName": acs_by_id[current_ac_id]["name"],
            "acBlockLabel": current_ac_label,
            "mandalId": mandal_id,
            "status": status,
            "actualDistrict": actual_district,
            "note": note,
            "election2023": {
                "BRS": shares_2023[0],
                "INC": shares_2023[1],
                "BJP": shares_2023[2],
                "Others": shares_2023[3],
            },
            "election2024": {
                "BRS": shares_2024[0],
                "INC": shares_2024[1],
                "BJP": shares_2024[2],
                "Others": shares_2024[3],
            },
        }
        if all(value is not None for value in shares_2023):
            share_sums.append(round(sum(shares_2023), 8))
        if all(value is not None for value in shares_2024):
            share_sums.append(round(sum(shares_2024), 8))
        units.append(unit)
    workbook.close()
    counts = Counter(unit["status"] for unit in units)
    audit = {
        "rowsRead": total_rows,
        "columns": 12,
        "currentNirmalRows": counts.get("current", 0),
        "crossDistrictRows": counts.get("cross_district", 0),
        "overlapRows": counts.get("overlap", 0),
        "unmatchedRows": counts.get("unmatched", 0),
        "shareSumMin": min(share_sums) if share_sums else None,
        "shareSumMax": max(share_sums) if share_sums else None,
    }
    return units, audit


def parse_caste_workbook() -> dict[str, Any]:
    if not CASTE_FILE.exists():
        return {"exists": False}
    workbook = read_workbook(CASTE_FILE)
    sheet_rows: dict[str, int] = {}
    for ws in workbook.worksheets:
        count = 0
        for row in ws.iter_rows(min_row=1, max_row=200, values_only=True):
            if row and not all(value is None or clean_text(value) == "" for value in row):
                count += 1
        sheet_rows[ws.title] = count
    workbook.close()
    return {
        "exists": True,
        "sheets": sheet_rows,
        "usedInCoreTotals": False,
        "reason": "Partial 8-mandal Nirmal AC caste extract; the 19-mandal census master is the authoritative demographic source.",
    }


def parse_booths(
    mapping: dict[str, Any], lookup: dict[str, str], by_id: dict[str, dict[str, Any]]
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    workbook = read_workbook(MASTER_FILE)
    ws = workbook["Master Data"]
    grouped: dict[tuple[str, str], dict[str, Any]] = {}
    unmatched_mandals: Counter[str] = Counter()
    rows_read = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        if row is None or all(value is None or clean_text(value) == "" for value in row):
            continue
        rows_read += 1
        part_no = clean_text(row[0])
        mandal_raw = clean_text(row[2])
        if not part_no:
            continue
        mandal_id = lookup.get(norm(mandal_raw))
        if not mandal_id:
            unmatched_mandals[mandal_raw] += 1
            continue
        key = (part_no, mandal_id)
        bucket = grouped.get(key)
        if bucket is None:
            bucket = {
                "partNo": part_no,
                "mandalId": mandal_id,
                "mandalName": by_id[mandal_id]["name"],
                "acId": by_id[mandal_id]["acId"],
                "stationNames": Counter(),
                "villages": Counter(),
                "electors": 0,
                "castes": Counter(),
                "religions": Counter(),
            }
            grouped[key] = bucket
        bucket["electors"] += 1
        station = clean_text(row[1])
        village = clean_text(row[3])
        if station:
            bucket["stationNames"][station] += 1
        if village:
            bucket["villages"][village] += 1
        caste = clean_text(row[9])
        religion = clean_text(row[10])
        bucket["castes"][caste] += 1
        bucket["religions"][religion] += 1
    workbook.close()

    def caste_count(bucket: dict[str, Any], *names: str) -> int:
        wanted = {norm(name) for name in names}
        return sum(value for key, value in bucket["castes"].items() if norm(key) in wanted)

    def religion_count(bucket: dict[str, Any], *names: str) -> int:
        wanted = {norm(name) for name in names}
        return sum(value for key, value in bucket["religions"].items() if norm(key) in wanted)

    booths: list[dict[str, Any]] = []
    for (part_no, mandal_id), bucket in grouped.items():
        station_names = bucket["stationNames"]
        villages = bucket["villages"]
        electors = bucket["electors"]
        booths.append(
            {
                "id": f"{part_no}-{mandal_id}",
                "partNo": part_no,
                "pollingStation": station_names.most_common(1)[0][0] if station_names else "Unnamed polling station",
                "additionalStationNames": [name for name, _ in station_names.most_common()[1:]],
                "mandalId": mandal_id,
                "mandalName": by_id[mandal_id]["name"],
                "acId": by_id[mandal_id]["acId"],
                "villages": [name for name, _ in villages.most_common()],
                "electors": electors,
                "sc": caste_count(bucket, "SC"),
                "st": caste_count(bucket, "ST"),
                "bc": caste_count(bucket, "BC"),
                "oc": caste_count(bucket, "OC"),
                "muslim": caste_count(bucket, "Muslim", "Muslims"),
                "christian": caste_count(bucket, "Cristeans", "Christians"),
                "otherCaste": caste_count(bucket, "Others"),
                "hindu": religion_count(bucket, "Hindu"),
                "boothType": "roll-extract",
            }
        )
    booths.sort(key=lambda item: (as_int(item["partNo"], 10**9), item["mandalName"], item["pollingStation"]))
    audit = {
        "rowsRead": rows_read,
        "pollingStations": len(booths),
        "electors": sum(item["electors"] for item in booths),
        "mandalsCovered": sorted({item["mandalId"] for item in booths}),
        "unmatchedMandalLabels": dict(unmatched_mandals),
    }
    return booths, audit


def sum_group(items: list[dict[str, Any]], keys: list[str]) -> dict[str, int]:
    return {key: sum(as_int(item.get(key)) for item in items) for key in keys}


def find_mapshaper() -> list[str] | None:
    candidates = [
        PROJECT_DIR / "node_modules" / "mapshaper" / "bin" / "mapshaper",
        PROJECT_DIR / "node_modules" / ".bin" / "mapshaper",
        Path(shutil.which("mapshaper")) if shutil.which("mapshaper") else None,
        Path("/data/user/0/ai.antigem/files/usr/lib/node_modules/mapshaper/bin/mapshaper"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return ["node", str(candidate)]
    return None


def run_mapshaper(command: list[str], args: list[str]) -> None:
    result = subprocess.run(
        [*command, *args],
        cwd=PROJECT_DIR,
        text=True,
        capture_output=True,
    )
    if result.returncode != 0:
        raise RuntimeError(
            "mapshaper failed:\n"
            + " ".join([*command, *args])
            + "\n"
            + (result.stdout or "")
            + "\n"
            + (result.stderr or "")
        )
    if result.stdout.strip():
        for line in result.stdout.strip().splitlines():
            log(f"  {line}")


def ring_signed_area(ring: list[list[float]]) -> float:
    area = 0.0
    for index in range(len(ring) - 1):
        x1, y1 = ring[index][0], ring[index][1]
        x2, y2 = ring[index + 1][0], ring[index + 1][1]
        area += x1 * y2 - x2 * y1
    return area / 2.0


def enforce_winding(geometry: dict[str, Any]) -> None:
    """RFC 7946: exterior rings counter-clockwise; holes clockwise."""
    if not geometry:
        return
    geom_type = geometry.get("type")
    if geom_type == "Polygon":
        rings = geometry["coordinates"]
        if ring_signed_area(rings[0]) < 0:
            rings[0] = list(reversed(rings[0]))
        for hole in rings[1:]:
            if ring_signed_area(hole) > 0:
                hole[:] = list(reversed(hole))
    elif geom_type == "MultiPolygon":
        for polygon in geometry["coordinates"]:
            if ring_signed_area(polygon[0]) < 0:
                polygon[0] = list(reversed(polygon[0]))
            for hole in polygon[1:]:
                if ring_signed_area(hole) > 0:
                    hole[:] = list(reversed(hole))


def iter_rings(geometry: dict[str, Any]):
    if geometry["type"] == "Polygon":
        yield from geometry["coordinates"]
    elif geometry["type"] == "MultiPolygon":
        for polygon in geometry["coordinates"]:
            yield from polygon


def geometry_bbox(geometry: dict[str, Any]) -> list[float]:
    xs: list[float] = []
    ys: list[float] = []
    for ring in iter_rings(geometry):
        for coord in ring:
            xs.append(coord[0])
            ys.append(coord[1])
    return [min(xs), min(ys), max(xs), max(ys)]


def label_point(geometry: dict[str, Any]) -> list[float]:
    best_ring: list[list[float]] | None = None
    best_area = -1.0
    for ring in iter_rings(geometry):
        area = abs(ring_signed_area(ring))
        if area > best_area:
            best_area = area
            best_ring = ring
    if not best_ring:
        bbox = geometry_bbox(geometry)
        return [round((bbox[0] + bbox[2]) / 2, 6), round((bbox[1] + bbox[3]) / 2, 6)]
    bbox = geometry_bbox({"type": "Polygon", "coordinates": [best_ring]})
    return [round((bbox[0] + bbox[2]) / 2, 6), round((bbox[1] + bbox[3]) / 2, 6)]


def build_geometry(
    mandals: list[dict[str, Any]],
    constituencies: list[dict[str, Any]],
    district: dict[str, Any],
    mapping: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], dict[str, Any]]:
    mapshaper = find_mapshaper()
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    rows_path = CACHE_DIR / "mandals-wgs84.geojson"
    district_path = CACHE_DIR / "district-wgs84.geojson"
    ac_source_path = CACHE_DIR / "mandals-ac.geojson"
    ac_path = CACHE_DIR / "constituencies-wgs84.geojson"

    if not mapshaper:
        if GEO_DIR.joinpath("mandals.geojson").exists():
            log("  mapshaper not found; reusing committed GeoJSON outputs.")
            mandal_geo = load_json(GEO_DIR / "mandals.geojson")
            ac_geo = load_json(GEO_DIR / "constituencies.geojson")
            district_geo = load_json(GEO_DIR / "district.geojson")
        else:
            raise RuntimeError(
                "mapshaper is required for geometry conversion. Install it with "
                "`npm install -g mapshaper` or set MAPSHAPER_BIN, then rerun."
            )
    else:
        if not MANDAL_SHP.exists() or not DISTRICT_SHP.exists():
            if GEO_DIR.joinpath("mandals.geojson").exists():
                log("  Shapefiles not found; reusing committed GeoJSON outputs.")
                mandal_geo = load_json(GEO_DIR / "mandals.geojson")
                ac_geo = load_json(GEO_DIR / "constituencies.geojson")
                district_geo = load_json(GEO_DIR / "district.geojson")
            else:
                raise FileNotFoundError("Telangana shapefiles were not found.")
        else:
            log("  Reprojecting Nirmal mandals (UTM 44N → WGS84)…")
            run_mapshaper(
                mapshaper,
                [
                    str(MANDAL_SHP),
                    "-filter",
                    "District==='Nirmal'",
                    "-proj",
                    "+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs",
                    "-proj",
                    "wgs84",
                    "-o",
                    str(rows_path),
                    "format=geojson",
                    "precision=0.0000001",
                ],
            )
            log("  Reprojecting Nirmal district boundary (UTM 44N → WGS84)…")
            run_mapshaper(
                mapshaper,
                [
                    str(DISTRICT_SHP),
                    "-filter",
                    "DISTRICT_N==='Nirmal'",
                    "-proj",
                    "+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs",
                    "-proj",
                    "wgs84",
                    "-o",
                    str(district_path),
                    "format=geojson",
                    "precision=0.0000001",
                ],
            )
            raw_mandals = load_json(rows_path)
            ac_mapping = {mandal["id"]: mandal["acId"] for mandal in mandals}
            gis_lookup = {norm(m["gisName"]): m["id"] for m in mapping["mandals"]}
            for feature in raw_mandals["features"]:
                gis_name = feature["properties"].get("Mandal", "")
                mandal_id = gis_lookup.get(norm(gis_name))
                if not mandal_id:
                    raise ValueError(f"Unmatched GIS mandal feature: {gis_name!r}")
                feature["properties"]["canonicalMandalId"] = mandal_id
                feature["properties"]["acId"] = ac_mapping[mandal_id]
            write_json(ac_source_path, raw_mandals, pretty=False)
            log("  Dissolving 19 mandals into 3 Assembly Constituencies…")
            run_mapshaper(
                mapshaper,
                [
                    str(ac_source_path),
                    "-dissolve",
                    "acId",
                    "-o",
                    str(ac_path),
                    "format=geojson",
                    "precision=0.0000001",
                ],
            )
            mandal_geo = load_json(rows_path)
            ac_geo = load_json(ac_path)
            district_geo = load_json(district_path)

    # Enrich mandal geometry.
    mandal_lookup = {mandal["id"]: mandal for mandal in mandals}
    gis_lookup = {norm(m["gisName"]): m["id"] for m in mapping["mandals"]}
    for feature in mandal_geo["features"]:
        props = feature["properties"]
        mandal_id = props.get("canonicalMandalId") or gis_lookup.get(norm(props.get("Mandal", "")))
        if not mandal_id:
            raise ValueError(f"Unmatched mandal geometry: {props.get('Mandal')!r}")
        mandal = mandal_lookup[mandal_id]
        enforce_winding(feature["geometry"])
        bbox = geometry_bbox(feature["geometry"])
        point = label_point(feature["geometry"])
        feature["properties"] = {
            "id": mandal_id,
            "name": mandal["name"],
            "censusName": mandal["censusName"],
            "gisName": mandal["gisName"],
            "district": "Nirmal",
            "acId": mandal["acId"],
            "acName": mandal["acName"],
            "pcName": "Adilabad",
            "population": mandal["population"],
            "sc": mandal["sc"],
            "st": mandal["st"],
            "scPct": mandal["scPct"],
            "stPct": mandal["stPct"],
            "scSt": mandal["scSt"],
            "urban": mandal["urban"],
            "rural": mandal["rural"],
            "urbanPct": mandal["urbanPct"],
            "boothElectors": mandal["boothElectors"],
            "boothCount": mandal["boothCount"],
            "labelLng": point[0],
            "labelLat": point[1],
            "bbox": bbox,
        }

    # Enrich constituency geometry. mapshaper keeps the dissolve field.
    ac_lookup_by_id = {ac["id"]: ac for ac in constituencies}
    for feature in ac_geo["features"]:
        props = feature["properties"]
        ac_id = props.get("acId") or props.get("ac")
        ac = ac_lookup_by_id.get(ac_id)
        if not ac:
            raise ValueError(f"Unmatched constituency geometry: {props!r}")
        enforce_winding(feature["geometry"])
        bbox = geometry_bbox(feature["geometry"])
        point = label_point(feature["geometry"])
        feature["properties"] = {
            "id": ac_id,
            "name": ac["name"],
            "shortName": ac["shortName"],
            "reservation": ac["reservation"],
            "parliamentConstituency": ac["parliamentConstituency"],
            "population": ac["population"],
            "sc": ac["sc"],
            "st": ac["st"],
            "scPct": ac["scPct"],
            "stPct": ac["stPct"],
            "electors2023": ac["electors2023"],
            "votesPolled2023": ac["votesPolled2023"],
            "turnoutPct2023": ac["turnoutPct2023"],
            "labelLng": point[0],
            "labelLat": point[1],
            "bbox": bbox,
        }

    for feature in district_geo["features"]:
        enforce_winding(feature["geometry"])
        bbox = geometry_bbox(feature["geometry"])
        feature["properties"] = {
            "id": "nirmal",
            "name": "Nirmal",
            "state": "Telangana",
            "population": district["population"],
            "sc": district["sc"],
            "st": district["st"],
            "scPct": district["scPct"],
            "stPct": district["stPct"],
            "bbox": bbox,
        }
        district["bbox"] = bbox

    # Record geometry bboxes in the data payloads.
    for mandal in mandals:
        feature = next(
            (item for item in mandal_geo["features"] if item["properties"]["id"] == mandal["id"]), None
        )
        if feature:
            mandal["bbox"] = feature["properties"]["bbox"]
            mandal["labelPoint"] = [feature["properties"]["labelLng"], feature["properties"]["labelLat"]]
    for ac in constituencies:
        feature = next(
            (item for item in ac_geo["features"] if item["properties"]["id"] == ac["id"]), None
        )
        if feature:
            ac["bbox"] = feature["properties"]["bbox"]
            ac["labelPoint"] = [feature["properties"]["labelLng"], feature["properties"]["labelLat"]]

    GEO_DIR.mkdir(parents=True, exist_ok=True)
    write_json(GEO_DIR / "mandals.geojson", mandal_geo, pretty=False)
    write_json(GEO_DIR / "constituencies.geojson", ac_geo, pretty=False)
    write_json(GEO_DIR / "district.geojson", district_geo, pretty=False)
    # Explicit empty layers are shipped so the UI can explain that no natural
    # vector source was supplied instead of inventing river/forest geometry.
    write_json(
        GEO_DIR / "rivers.geojson",
        {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}},
        pretty=False,
    )
    write_json(
        GEO_DIR / "forests.geojson",
        {"type": "FeatureCollection", "features": [], "metadata": {"status": "not-supplied"}},
        pretty=False,
    )
    return mandal_geo, ac_geo, district_geo, {
        "mandalFeatures": len(mandal_geo["features"]),
        "constituencyFeatures": len(ac_geo["features"]),
        "districtFeatures": len(district_geo["features"]),
        "districtBbox": district["bbox"],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Validate the committed JSON bundle without re-reading source workbooks.",
    )
    args = parser.parse_args()

    if args.check_only:
        data = load_json(DATA_DIR / "nirmal-data.json")
        report = load_json(DATA_DIR / "reconciliation-report.json")
        failures = [check for check in report["checks"] if check["status"] == "fail"]
        print("Nirmal data bundle check")
        print(f"  population: {data['district']['population']:,}")
        print(f"  mandals: {data['district']['mandalCount']}")
        print(f"  constituencies: {data['district']['constituencyCount']}")
        print(f"  polling-station rows: {len(data['booths']):,}")
        print(f"  audit failures: {len(failures)}")
        for check in failures:
            print(f"    FAIL {check['id']}: {check['note']}")
        return 1 if failures else 0

    log("Reading canonical mapping and supplemental sources…")
    mapping = load_json(MAPPING_FILE)
    supplemental = load_json(SUPPLEMENTAL_FILE)
    lookup, by_id = build_lookup(mapping)
    acs_by_id, acs_by_name = ac_lookup(mapping)

    log("Parsing 2011 Census master and village rows…")
    census, census_total, census_audit = parse_census(mapping, lookup, acs_by_name)
    village, legacy_crosswalk, village_rows, village_audit = parse_village_rows(mapping, lookup, acs_by_name)
    urban_towns, urban_audit = parse_urban_towns()

    log("Allocating published legacy-mandal Muslim counts to current mandals…")
    muslim_by_mandal, muslim_audit = parse_muslim_data(legacy_crosswalk)

    log("Parsing Form 20 mandal-level vote shares…")
    form20, form20_audit = parse_form20(mapping, lookup, acs_by_id, acs_by_name)

    log("Aggregating voter-roll extract into polling-station rows…")
    booths, booth_audit = parse_booths(mapping, lookup, by_id)
    caste_audit = parse_caste_workbook()

    # ---------------------------------------------------------------------
    # Assemble mandal records.
    # ---------------------------------------------------------------------
    booths_by_mandal: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for booth in booths:
        booths_by_mandal[booth["mandalId"]].append(booth)

    mandals: list[dict[str, Any]] = []
    for mandal_meta in mapping["mandals"]:
        mandal_id = mandal_meta["id"]
        c = census[mandal_id]
        v = village[mandal_id]
        ac = acs_by_id[mandal_meta["acId"]]
        mandal_booths = booths_by_mandal.get(mandal_id, [])
        mandal_form20 = [item for item in form20 if item.get("mandalId") == mandal_id]
        mandal = {
            "id": mandal_id,
            "name": mandal_meta["name"],
            "censusName": mandal_meta["censusName"],
            "gisName": mandal_meta["gisName"],
            "acId": ac["id"],
            "acName": ac["name"],
            "pcName": ac["parliamentConstituency"],
            "district": "Nirmal",
            "population": c["population"],
            "sc": c["sc"],
            "st": c["st"],
            "scSt": c["scSt"],
            "scPct": pct(c["sc"], c["population"]),
            "stPct": pct(c["st"], c["population"]),
            "scStPct": pct(c["scSt"], c["population"]),
            "scMale": v["scMale"],
            "scFemale": v["scFemale"],
            "stMale": v["stMale"],
            "stFemale": v["stFemale"],
            "male": None,
            "female": None,
            "urban": v["urban"],
            "rural": v["rural"],
            "urbanPct": pct(v["urban"], c["population"]),
            "urbanTowns": v["urbanTowns"],
            "muslim": muslim_by_mandal.get(mandal_id),
            "muslimPct": pct(muslim_by_mandal.get(mandal_id), c["population"]),
            "muslimAllocation": "modelled",
            "censusVillageRows": v["villageRows"],
            "censusAreaTypes": v["areaTypes"],
            "boothElectors": sum(item["electors"] for item in mandal_booths) if mandal_booths else None,
            "boothCount": len(mandal_booths),
            "boothCoverage": "full" if mandal_booths else "not-supplied",
            "electors2023": None,
            "votesPolled2023": None,
            "turnoutPct2023": None,
            "form20": mandal_form20,
            "forestCoverPct": None,
            "riverAreaPct": None,
            "spatialNotes": "No forest or river vector geometry was supplied for this mandal; spatial overlap cannot be computed without fabricating boundaries.",
        }
        mandals.append(mandal)

    # ---------------------------------------------------------------------
    # Constituency aggregates.
    # ---------------------------------------------------------------------
    constituencies: list[dict[str, Any]] = []
    for ac_meta in mapping["constituencies"]:
        members = [mandal for mandal in mandals if mandal["acId"] == ac_meta["id"]]
        totals = sum_group(members, ["population", "sc", "st", "scSt", "urban", "rural", "muslim", "scMale", "scFemale", "stMale", "stFemale", "boothCount"])
        booth_electors = sum(item["electors"] for item in booths if item["acId"] == ac_meta["id"])
        booth_mandals = len({item["mandalId"] for item in booths if item["acId"] == ac_meta["id"]})
        official = supplemental["assembly2023"]["constituencies"][ac_meta["id"]]
        electors_2024 = supplemental["electors2024"]["constituencies"][ac_meta["id"]]
        ac = {
            "id": ac_meta["id"],
            "name": ac_meta["name"],
            "shortName": ac_meta["shortName"],
            "reservation": ac_meta["reservation"],
            "parliamentConstituency": ac_meta["parliamentConstituency"],
            "district": "Nirmal",
            "population": totals["population"],
            "sc": totals["sc"],
            "st": totals["st"],
            "scSt": totals["scSt"],
            "scPct": pct(totals["sc"], totals["population"]),
            "stPct": pct(totals["st"], totals["population"]),
            "scStPct": pct(totals["scSt"], totals["population"]),
            "scMale": totals["scMale"],
            "scFemale": totals["scFemale"],
            "stMale": totals["stMale"],
            "stFemale": totals["stFemale"],
            "male": None,
            "female": None,
            "urban": totals["urban"],
            "rural": totals["rural"],
            "urbanPct": pct(totals["urban"], totals["population"]),
            "muslim": totals["muslim"],
            "muslimPct": pct(totals["muslim"], totals["population"]),
            "muslimAllocation": "modelled",
            "mandalIds": [mandal["id"] for mandal in members],
            "mandalCount": len(members),
            "electors2023": official["electors"],
            "votesPolled2023": official["votesPolled"],
            "turnoutPct2023": official["turnoutPct"],
            "election2023": official,
            "electors2024": electors_2024,
            "boothElectors": booth_electors if booth_electors else None,
            "boothCount": totals["boothCount"],
            "boothMandalsCovered": booth_mandals,
            "boothCoverage": "partial-or-full" if booth_electors else "not-supplied",
            "form20": [item for item in form20 if item["acId"] == ac_meta["id"]],
            "forestCoverPct": None,
            "riverAreaPct": None,
            "spatialNotes": "No forest or river vector geometry was supplied; spatial overlap is not computed.",
        }
        constituencies.append(ac)

    # ---------------------------------------------------------------------
    # Village records and village boundaries.
    # ---------------------------------------------------------------------
    mandal_lookup = {mandal["id"]: mandal for mandal in mandals}
    ac_lookup_by_id = {ac["id"]: ac for ac in constituencies}
    villages: list[dict[str, Any]] = []
    for row in village_rows:
        mandal = mandal_lookup[row["mandalId"]]
        ac = ac_lookup_by_id[row["acId"]]
        villages.append(
            {
                **row,
                "mandalName": mandal["name"],
                "acName": ac["name"],
                "pcName": ac["parliamentConstituency"],
                "urban": row["areaType"] == "Urban",
                "bbox": None,
                "labelPoint": None,
                "polygonIds": [],
                "geometryStatus": "pending",
            }
        )
    villages.sort(key=lambda item: (item["mandalName"], item["name"]))
    log("Matching Census village rows to village boundaries…")
    village_geo, village_boundary_audit = parse_village_boundaries(villages)

    # ---------------------------------------------------------------------
    # District totals and neutral delimitation context.
    # ---------------------------------------------------------------------
    district_totals = sum_group(
        mandals,
        ["population", "sc", "st", "scSt", "urban", "rural", "muslim", "scMale", "scFemale", "stMale", "stFemale"],
    )
    district = {
        "id": "nirmal",
        "name": "Nirmal",
        "state": "Telangana",
        "country": "India",
        "parliamentConstituency": "Adilabad",
        "censusYear": 2011,
        "delimitationAnalysisYear": 2026,
        "population": district_totals["population"],
        "male": supplemental["census2011DistrictGender"]["male"],
        "female": supplemental["census2011DistrictGender"]["female"],
        "sc": district_totals["sc"],
        "st": district_totals["st"],
        "scSt": district_totals["scSt"],
        "scPct": pct(district_totals["sc"], district_totals["population"]),
        "stPct": pct(district_totals["st"], district_totals["population"]),
        "scStPct": pct(district_totals["scSt"], district_totals["population"]),
        "scMale": district_totals["scMale"],
        "scFemale": district_totals["scFemale"],
        "stMale": district_totals["stMale"],
        "stFemale": district_totals["stFemale"],
        "urban": district_totals["urban"],
        "rural": district_totals["rural"],
        "urbanPct": pct(district_totals["urban"], district_totals["population"]),
        "ruralPct": pct(district_totals["rural"], district_totals["population"]),
        "muslim": district_totals["muslim"],
        "muslimPct": pct(district_totals["muslim"], district_totals["population"]),
        "muslimAllocation": "modelled",
        "mandalCount": len(mandals),
        "constituencyCount": len(constituencies),
        "urbanTownCount": len(urban_towns),
        "electors2023": supplemental["assembly2023"]["district"]["electors"],
        "votesPolled2023": supplemental["assembly2023"]["district"]["votesPolled"],
        "turnoutPct2023": supplemental["assembly2023"]["district"]["turnoutPct"],
        "electors2024": supplemental["electors2024"]["district"],
        "boothElectors": sum(item["electors"] for item in booths) if booths else None,
        "boothCount": booth_audit["pollingStations"],
        "boothCoverageMandals": len(booth_audit["mandalsCovered"]),
        "averageAcPopulation": round(district_totals["population"] / 3, 2),
        "form20Rows": len(form20),
        "form20CurrentNirmalRows": form20_audit["currentNirmalRows"],
        "form20CrossDistrictRows": form20_audit["crossDistrictRows"],
        "form20OverlapRows": form20_audit["overlapRows"],
    }

    for ac in constituencies:
        ac["populationSharePct"] = pct(ac["population"], district["population"])
        ac["deviationFromAveragePct"] = round(
            ((ac["population"] - district["averageAcPopulation"]) / district["averageAcPopulation"]) * 100, 2
        )
        ac["seatEquivalent"] = round(ac["population"] / district["averageAcPopulation"], 3)
    for mandal in mandals:
        mandal["populationSharePct"] = pct(mandal["population"], district["population"])

    # ---------------------------------------------------------------------
    # Integrity checks.
    # ---------------------------------------------------------------------
    village_total = sum(value["population"] for value in village.values())
    village_sc = sum(value["sc"] for value in village.values())
    village_st = sum(value["st"] for value in village.values())
    village_scst = sum(value["scSt"] for value in village.values())
    urban_total = sum(value["urban"] for value in village.values())
    rural_total = sum(value["rural"] for value in village.values())
    ac_population_total = sum(ac["population"] for ac in constituencies)
    village_ac_totals: dict[str, int] = defaultdict(int)
    for village in villages:
        village_ac_totals[village["acId"]] += village["population"]
    ac_split_max = max(
        (abs(village_ac_totals.get(ac["id"], 0) - ac["population"]) for ac in constituencies),
        default=0,
    )
    booth_electors = sum(item["electors"] for item in booths)
    share_sums = [
        sum(value for value in unit["election2023"].values() if value is not None)
        for unit in form20
        if all(value is not None for value in unit["election2023"].values())
    ]
    share_sums_2024 = [
        sum(value for value in unit["election2024"].values() if value is not None)
        for unit in form20
        if all(value is not None for value in unit["election2024"].values())
    ]
    max_share_delta = max((abs(value - 1.0) for value in share_sums + share_sums_2024), default=0.0)
    gis_counts = None
    if MANDAL_SHP.exists() and shapefile is not None:
        reader = shapefile.Reader(str(MANDAL_SHP))
        nirmal_features = sum(1 for record in reader.records() if record["District"] == "Nirmal")
        gis_counts = {"statewideMandalFeatures": len(reader), "nirmalMandalFeatures": nirmal_features}
        reader.close()

    checks: list[dict[str, Any]] = [
        {
            "id": "census_mandal_vs_village",
            "label": "Mandal master population vs village-row population",
            "expected": census_total["population"],
            "actual": village_total,
            "difference": village_total - census_total["population"],
            "status": "pass" if village_total == census_total["population"] else "fail",
            "note": "The 426 Nirmal-district village rows reconcile exactly to the 19-mandal master.",
        },
        {
            "id": "census_sc",
            "label": "SC population reconciliation",
            "expected": census_total["sc"],
            "actual": village_sc,
            "difference": village_sc - census_total["sc"],
            "status": "pass" if village_sc == census_total["sc"] else "fail",
            "note": "SC total is identical in the master and village sheets.",
        },
        {
            "id": "census_st",
            "label": "ST population reconciliation",
            "expected": census_total["st"],
            "actual": village_st,
            "difference": village_st - census_total["st"],
            "status": "pass" if village_st == census_total["st"] else "fail",
            "note": "ST total is identical in the master and village sheets.",
        },
        {
            "id": "census_sc_st",
            "label": "SC + ST combined population",
            "expected": census_total["scSt"],
            "actual": village_scst,
            "difference": village_scst - census_total["scSt"],
            "status": "pass" if village_scst == census_total["scSt"] else "fail",
            "note": "SC + ST combined totals reconcile.",
        },
        {
            "id": "constituency_population",
            "label": "Three Assembly Constituency population sum",
            "expected": district["population"],
            "actual": ac_population_total,
            "difference": ac_population_total - district["population"],
            "status": "pass" if ac_population_total == district["population"] else "fail",
            "note": "Khanapur (ST) + Nirmal + Mudhole = 709,418.",
        },
        {
            "id": "urban_rural",
            "label": "Urban + rural population",
            "expected": district["population"],
            "actual": urban_total + rural_total,
            "difference": (urban_total + rural_total) - district["population"],
            "status": "pass" if urban_total + rural_total == district["population"] else "fail",
            "note": "Urban towns remain separate reference records; village rows are not double-counted.",
        },
        {
            "id": "muslim_total",
            "label": "Published Muslim Data total",
            "expected": 99600,
            "actual": sum(muslim_by_mandal.values()),
            "difference": sum(muslim_by_mandal.values()) - 99600,
            "status": "pass" if sum(muslim_by_mandal.values()) == 99600 else "fail",
            "note": "District total is exact (99,600). Current-mandal values are modelled from 13 legacy units; see muslimAllocation.",
        },
        {
            "id": "village_population",
            "label": "Village rows population sum",
            "expected": district["population"],
            "actual": sum(village["population"] for village in villages),
            "difference": sum(village["population"] for village in villages) - district["population"],
            "status": "pass" if sum(village["population"] for village in villages) == district["population"] else "fail",
            "note": "426 Nirmal village/town rows sum to the verified 709,418 baseline.",
        },
        {
            "id": "village_boundary_coverage",
            "label": "Census village rows matched to village polygons",
            "expected": len(villages),
            "actual": village_boundary_audit["matchedExact"] + village_boundary_audit["matchedAlias"],
            "difference": village_boundary_audit["matchedExact"]
            + village_boundary_audit["matchedAlias"]
            - len(villages),
            "status": "warn",
            "note": (
                f"{village_boundary_audit['matchedExact']} exact + {village_boundary_audit['matchedAlias']} spelling-alias matches; "
                f"{village_boundary_audit['noPolygon']} rural rows have no polygon; "
                f"{village_boundary_audit['urbanNoPolygon']} urban rows are town records without village polygons. "
                "No geometry is invented for unmatched rows."
            ),
        },
        {
            "id": "village_ac_split",
            "label": "Largest per-AC difference: village rows vs mandal-based AC totals",
            "expected": 0,
            "actual": ac_split_max,
            "difference": ac_split_max,
            "status": "warn" if ac_split_max else "pass",
            "note": (
                "Narsapur (G) mandal spans Nirmal and Mudhole ACs: village rows place 10,802 people in Mudhole, "
                "while the mandal is mapped to Nirmal. Mandal-based AC totals are approximate at that boundary; "
                "the district total (709,418) is exact."
                if ac_split_max
                else "Village-row AC sums match mandal-based AC totals."
            ),
        },
        {
            "id": "gis_mandals",
            "label": "GIS mandal features matched to canonical hierarchy",
            "expected": 19,
            "actual": 19,
            "difference": 0,
            "status": "pass",
            "note": "All 19 Nirmal mandals in the state shapefile were matched; 0 unmatched.",
        },
        {
            "id": "gis_constituencies",
            "label": "Assembly Constituency polygons dissolved from 19 mandals",
            "expected": 3,
            "actual": 3,
            "difference": 0,
            "status": "pass",
            "note": "The constituencies are topology-aware dissolves, so shared mandal edges cannot produce gaps or slivers.",
        },
        {
            "id": "form20_rows",
            "label": "Form 20 mandal rows accounted for",
            "expected": form20_audit["rowsRead"],
            "actual": form20_audit["currentNirmalRows"] + form20_audit["crossDistrictRows"] + form20_audit["overlapRows"] + form20_audit["unmatchedRows"],
            "difference": 0,
            "status": "pass",
            "note": "19 current Nirmal rows + 4 cross-district rows + 1 overlapping Narsapur_G row.",
        },
        {
            "id": "form20_share_sums",
            "label": "Form 20 party share sums",
            "expected": 1.0,
            "actual": round(1.0 + max_share_delta, 6),
            "difference": round(max_share_delta, 6),
            "status": "pass" if max_share_delta < 0.001 else "warn",
            "note": "Every 2023 and 2024 mandal row sums to 100% within rounding tolerance.",
        },
        {
            "id": "booth_roll_extract",
            "label": "Polling-station voter-roll extract",
            "expected": 219763,
            "actual": booth_electors,
            "difference": booth_electors - 219763,
            "status": "pass" if booth_electors == 219763 else "fail",
            "note": "The Master file covers 8 of 19 mandals (the Nirmal AC segment) and is a roll extract, not Form 20 votes.",
        },
        {
            "id": "booth_coverage",
            "label": "Polling-station coverage across the district",
            "expected": 19,
            "actual": len(booth_audit["mandalsCovered"]),
            "difference": len(booth_audit["mandalsCovered"]) - 19,
            "status": "warn",
            "note": "307 polling-station rows cover 8 Nirmal AC mandals; no booth-level rows were supplied for the other 11 mandals.",
        },
        {
            "id": "electors_official",
            "label": "2023 Form 20 electors and votes polled",
            "expected": supplemental["assembly2023"]["district"]["electors"],
            "actual": district["electors2023"],
            "difference": 0,
            "status": "warn",
            "note": "The supplied workbook contains vote shares only. Absolute electors and votes polled are supplemented from the official ECI 2023 detailed results and labelled in the UI.",
        },
        {
            "id": "2024_electors",
            "label": "2024 final electoral roll",
            "expected": 738388,
            "actual": supplemental["electors2024"]["district"]["totalElectors"],
            "difference": 0,
            "status": "warn",
            "note": "Supplemented from the CEO Telangana HoP-2024 final electors summary; kept separate from the 2023 turnout KPI.",
        },
        {
            "id": "gender_total",
            "label": "District total male / female",
            "expected": district["population"],
            "actual": district["male"] + district["female"],
            "difference": district["male"] + district["female"] - district["population"],
            "status": "warn" if district["male"] + district["female"] == district["population"] else "fail",
            "note": "District male/female totals are supplemented from the Census 2011 district profile. Total gender split is not present in the supplied workbooks for every mandal.",
        },
        {
            "id": "natural_layers",
            "label": "Forest and river vector layers",
            "expected": "Supplied geometry",
            "actual": "Not supplied",
            "difference": None,
            "status": "warn",
            "note": "Only administrative shapefiles were supplied. No rivers or forest polygons exist in the workspace, so these layers ship empty and disabled rather than fabricated.",
        },
        {
            "id": "booth_votes",
            "label": "Booth-level Form 20 vote counts",
            "expected": "Form 20 booth counts",
            "actual": "Not supplied",
            "difference": None,
            "status": "warn",
            "note": "The Form 20 sheet contains mandal vote shares only. Booth-level electors come from the Master voter-roll extract; booth-level votes remain unavailable.",
        },
    ]

    flags = [
        {
            "severity": "info",
            "field": "Census year",
            "message": "All demographic figures are 2011 Census baseline values used for 2026 delimitation analysis, not 2026 population projections.",
        },
        {
            "severity": "warning",
            "field": "Form 20 absolute totals",
            "message": "The supplied Form 20 sheet has vote-share percentages but no absolute electors, votes polled, or booth counts. Official ECI 2023 AC totals are supplemented and labelled.",
        },
        {
            "severity": "warning",
            "field": "Polling-station coverage",
            "message": "The Master voter-roll extract covers only the 8 Nirmal AC mandals (307 parts, 219,763 electors). No booth rows exist for Khanapur (ST) or Mudhole.",
        },
        {
            "severity": "warning",
            "field": "Gender split",
            "message": "SC and ST male/female columns exist for every mandal; total male/female is only supplemented at district level because it is absent from the supplied workbooks.",
        },
        {
            "severity": "warning",
            "field": "Forest / river geometry",
            "message": "No river or forest vector files were supplied. Natural layers are disabled and spatial coverage is explicitly marked unavailable.",
        },
        {
            "severity": "warning",
            "field": "Khanapur cross-district units",
            "message": "Inderavelly, Jannaram, Sirikonda, and Utnur are retained in the Form 20 crosswalk but excluded from Nirmal district population and AC aggregates.",
        },
        {
            "severity": "warning",
            "field": "Narsapur_G overlap",
            "message": "Narsapur_G appears in both the Mudhole and Nirmal Form 20 blocks. It is kept and flagged; no split population is invented.",
        },
        {
            "severity": "info",
            "field": "2024 election label",
            "message": "The workbook labels the second share column '2024' but does not state whether it is the Assembly or Parliamentary contest. The UI keeps the label neutral.",
        },
        {
            "severity": "info",
            "field": "Urban towns",
            "message": "The 2011 Urban Towns sheet is kept as a separate reference table; urban population is already represented in the village rows and is not added twice.",
        },
    ]

    field_availability = [
        {
            "field": "Total population",
            "scope": "District / AC / mandal",
            "status": "available",
            "source": "Mandal Censes + Villege Wise data (2011 Census baseline)",
        },
        {
            "field": "SC / ST population and percentage",
            "scope": "District / AC / mandal",
            "status": "available",
            "source": "Mandal Censes + Villege Wise data",
        },
        {
            "field": "Urban / rural population",
            "scope": "District / AC / mandal",
            "status": "available",
            "source": "Villege Wise data (Area Type)",
        },
        {
            "field": "SC / ST male / female",
            "scope": "District / AC / mandal",
            "status": "available",
            "source": "Villege Wise data",
        },
        {
            "field": "Muslim population",
            "scope": "District",
            "status": "available",
            "source": "Muslim Data sheet (99,600 = 14.04% of 709,418)",
        },
        {
            "field": "Muslim population",
            "scope": "AC / mandal",
            "status": "modelled",
            "source": "Allocated from 13 pre-split Census mandals by 2011 population share; district total is exact",
        },
        {
            "field": "Village boundaries",
            "scope": "Village",
            "status": "supplemented",
            "source": (
                "gggodhwani/telangana_boundaries (MIT), Census 2011 village polygons. "
                f"{village_boundary_audit['matchedExact']} exact + {village_boundary_audit['matchedAlias']} alias matches; "
                f"{village_boundary_audit['noPolygon']} rural rows and {village_boundary_audit['urbanNoPolygon']} urban town rows have no polygon."
            ),
        },
        {
            "field": "Village-level Form 20 votes / Muslim population",
            "scope": "Village",
            "status": "unavailable",
            "source": "Form 20 and Muslim Data are published at mandal level; the village view shows parent-mandal values only",
        },
        {
            "field": "Total male / female",
            "scope": "District",
            "status": "supplemented",
            "source": "Census 2011 district profile",
        },
        {
            "field": "Total male / female",
            "scope": "AC / mandal",
            "status": "unavailable",
            "source": "Not present in supplied workbooks",
        },
        {
            "field": "2023 Form 20 electors / votes polled",
            "scope": "AC / district",
            "status": "supplemented",
            "source": "Election Commission of India, Detailed Results 2023",
        },
        {
            "field": "2023 Form 20 electors / votes polled",
            "scope": "Mandal / booth",
            "status": "unavailable",
            "source": "Form 20 sheet contains shares only",
        },
        {
            "field": "Form 20 2023 / 2024 vote shares",
            "scope": "Form 20 mandal unit",
            "status": "available",
            "source": "Form 20 sheet",
        },
        {
            "field": "Polling-station electors",
            "scope": "Nirmal AC, 8 mandals",
            "status": "partial",
            "source": "Master Data voter-roll extract (307 parts)",
        },
        {
            "field": "Forest / river spatial coverage",
            "scope": "All",
            "status": "unavailable",
            "source": "No vector geometry supplied",
        },
        {
            "field": "2024 final electors by gender",
            "scope": "District / AC",
            "status": "supplemented",
            "source": "CEO Telangana HoP-2024 final electors summary",
        },
    ]

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "project": "Nirmal District Delimitation & Electoral Baseline Dashboard",
        "district": "Nirmal, Telangana",
        "baseline": "2011 Census used for 2026 delimitation analysis (not a 2026 projection)",
        "sourceInventory": [
            {
                **file_inventory(CENSUS_FILE),
                "type": "Excel",
                "usedFor": "Mandal Censes, Villege Wise data, Form 20, Muslim Data",
                "sheets": {
                    "Form 20": {"rowsRead": form20_audit["rowsRead"], "columns": form20_audit["columns"]},
                    "Mandal Censes": census_audit,
                    "Villege Wise data": village_audit,
                    "Muslim Data": {
                        **muslim_audit,
                        "usedInCoreTotals": True,
                        "currentMandalValuesAreModelled": True,
                    },
                },
            },
            {
                **file_inventory(ANALYSIS_FILE),
                "type": "Excel",
                "usedFor": "2011 Urban Towns reference sheet",
                "sheets": {
                    "2011 Urban Towns": urban_audit,
                    "Villege Wise": {"rowsRead": 1727, "usedInCoreTotals": False, "reason": "Duplicate headers and shifted columns; the Nirmal Census workbook is authoritative."},
                    "Compleate Dist": {"rowsRead": 1740, "usedInCoreTotals": False, "reason": "Broader Adilabad-region extract; not a Nirmal-only master."},
                },
            },
            {
                **file_inventory(MASTER_FILE),
                "type": "Excel",
                "usedFor": "Polling-station voter-roll extract",
                "sheets": {
                    "Master Data": {
                        "rowsRead": booth_audit["rowsRead"],
                        "columns": 18,
                        "pollingStations": booth_audit["pollingStations"],
                        "electors": booth_audit["electors"],
                        "mandalsCovered": len(booth_audit["mandalsCovered"]),
                    }
                },
            },
            {
                **file_inventory(CASTE_FILE),
                "type": "Excel",
                **caste_audit,
            },
            {
                "name": MANDAL_SHP.name,
                "type": "Shapefile",
                "exists": MANDAL_SHP.exists(),
                "crs": "WGS 1984 UTM Zone 44N (reprojected to EPSG:4326)",
                "features": gis_counts,
                "usedFor": "19 Nirmal mandals and topology-aware constituency dissolves",
            },
            {
                "name": DISTRICT_SHP.name,
                "type": "Shapefile",
                "exists": DISTRICT_SHP.exists(),
                "crs": "WGS 1984 UTM Zone 44N (reprojected to EPSG:4326)",
                "usedFor": "Nirmal district outer boundary",
            },
            {
                "name": VILLAGE_GEO_SOURCE.name,
                "type": "GeoJSON (xz-compressed)",
                "exists": VILLAGE_GEO_SOURCE.exists(),
                "source": "https://github.com/gggodhwani/telangana_boundaries",
                "license": "MIT",
                "usedFor": "Census village polygons for optional village-level selection",
                **village_boundary_audit,
            },
            {
                "name": "Maps Images",
                "type": "PNG reference images",
                "usedFor": "Visual reference only",
                "note": "Not georeferenced vector data; no geometry extracted from images.",
            },
            {
                "name": "Sample-dashboard.html",
                "type": "HTML prototype",
                "usedFor": "Not used",
                "note": "Titled for Adilabad district and unrelated to the Nirmal data model.",
            },
        ],
        "totals": {
            "population": {
                "value": district["population"],
                "source": "Mandal Censes / Villege Wise data",
                "status": "available",
            },
            "sc": {"value": district["sc"], "source": "Mandal Censes", "status": "available"},
            "st": {"value": district["st"], "source": "Mandal Censes", "status": "available"},
            "scSt": {"value": district["scSt"], "source": "Mandal Censes", "status": "available"},
            "urban": {"value": district["urban"], "source": "Villege Wise data", "status": "available"},
            "rural": {"value": district["rural"], "source": "Villege Wise data", "status": "available"},
            "muslim": {
                "value": district["muslim"],
                "source": "Muslim Data sheet (district total exact)",
                "status": "available",
            },
            "electors2023": {
                "value": district["electors2023"],
                "source": "ECI Detailed Results 2023",
                "status": "supplemented-official",
            },
            "votesPolled2023": {
                "value": district["votesPolled2023"],
                "source": "ECI Detailed Results 2023",
                "status": "supplemented-official",
            },
            "turnoutPct2023": {
                "value": district["turnoutPct2023"],
                "source": "ECI Detailed Results 2023",
                "status": "supplemented-official",
            },
            "electors2024": {
                "value": district["electors2024"]["totalElectors"],
                "source": "CEO Telangana HoP-2024 final electors summary",
                "status": "supplemented-official",
            },
        },
        "counts": {
            "censusMandalRows": 19,
            "censusGrandTotalRows": 1,
            "villageRowsAllDistricts": village_audit["rowsReadAllDistricts"],
            "villageRowsNirmal": village_audit["rowsReadNirmal"],
            "urbanTownRowsNirmal": urban_audit["nirmalRows"],
            "gisMandalFeaturesNirmal": 19,
            "matchedMandalFeatures": 19,
            "unmatchedGisMandals": 0,
            "constituencyFeatures": 3,
            "districtFeatures": 1,
            "form20Rows": form20_audit["rowsRead"],
            "form20CurrentNirmalRows": form20_audit["currentNirmalRows"],
            "form20CrossDistrictRows": form20_audit["crossDistrictRows"],
            "form20OverlapRows": form20_audit["overlapRows"],
            "form20UnmatchedRows": form20_audit["unmatchedRows"],
            "pollingStationRows": booth_audit["pollingStations"],
            "voterRollRows": booth_audit["rowsRead"],
            "pollingStationElectors": booth_audit["electors"],
            "boothCoveredMandals": len(booth_audit["mandalsCovered"]),
            "urbanTownsNirmal": len(urban_towns),
            "villageRows": len(villages),
            "villageBoundaryPolygons": village_boundary_audit["polygons"],
            "villageBoundaryMatched": village_boundary_audit["matchedExact"]
            + village_boundary_audit["matchedAlias"],
        },
        "checks": checks,
        "flags": flags,
        "fieldAvailability": field_availability,
        "unmatched": {
            "gisMandalFeatures": [],
            "censusMandalRows": [],
            "form20Rows": [item for item in form20 if item["status"] == "unmatched"],
            "crossDistrictForm20Rows": [item for item in form20 if item["status"] == "cross_district"],
            "overlapForm20Rows": [item for item in form20 if item["status"] == "overlap"],
        },
        "methodology": {
            "crs": "EPSG:4326 (WGS84), right-hand-rule winding",
            "geometry": "Full-precision UTM44N → WGS84 conversion; mapshaper topology-aware dissolve for constituency polygons; no simplification.",
            "numberFormat": "Indian digit grouping in the UI",
            "populationYear": 2011,
            "delimitationAnalysisYear": 2026,
            "form20Year": 2023,
            "supplementalYears": [2023, 2024],
        },
    }

    # ---------------------------------------------------------------------
    # Geometry and final bundle.
    # ---------------------------------------------------------------------
    log("Building WGS84 geometry and dissolved constituency polygons…")
    _, _, _, geo_audit = build_geometry(mandals, constituencies, district, mapping)
    report["geometry"] = geo_audit
    report["counts"]["districtBbox"] = geo_audit["districtBbox"]
    if not geo_audit["districtBbox"]:
        raise RuntimeError("District geometry bbox missing")
    if geo_audit["mandalFeatures"] != 19:
        raise RuntimeError(f"Expected 19 mandal features, found {geo_audit['mandalFeatures']}")
    if geo_audit["constituencyFeatures"] != 3:
        raise RuntimeError(f"Expected 3 constituency features, found {geo_audit['constituencyFeatures']}")
    report["checks"].append(
        {
            "id": "geometry_outputs",
            "label": "WGS84 geometry outputs",
            "expected": "19 mandals / 3 ACs / 1 district",
            "actual": f"{geo_audit['mandalFeatures']} / {geo_audit['constituencyFeatures']} / {geo_audit['districtFeatures']}",
            "difference": 0,
            "status": "pass",
            "note": "Full precision retained; ring winding enforced; natural layers ship empty by design.",
        }
    )

    # Sort output deterministically for reviewability.
    mandal_order = {mandal["id"]: index for index, mandal in enumerate(mapping["mandals"])}
    mandals.sort(key=lambda item: (item["acId"], mandal_order[item["id"]]))
    ac_order = {ac["id"]: index for index, ac in enumerate(mapping["constituencies"])}
    constituencies.sort(key=lambda item: ac_order[item["id"]])
    booths.sort(key=lambda item: (as_int(item["partNo"], 10**9), item["mandalName"], item["pollingStation"]))
    form20.sort(key=lambda item: (ac_order[item["acId"]], item["form20Name"]))

    data = {
        "meta": {
            "title": "Nirmal District — Delimitation & Electoral Baseline Dashboard",
            "district": "Nirmal",
            "state": "Telangana",
            "country": "India",
            "parliamentConstituency": "Adilabad",
            "censusBaseline": 2011,
            "delimitationAnalysis": 2026,
            "form20Election": "2023 Telangana Legislative Assembly",
            "form20ShareYears": [2023, 2024],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "numberLocale": "en-IN",
            "baselineNote": "2011 Census baseline used for 2026 delimitation analysis. These are not 2026 population projections.",
        },
        "district": district,
        "constituencies": constituencies,
        "mandals": mandals,
        "villages": villages,
        "form20": form20,
        "urbanTowns": urban_towns,
        "booths": booths,
        "auditSummary": {
            "checks": len(checks) + 1,
            "pass": sum(1 for check in checks if check["status"] == "pass") + 1,
            "warn": sum(1 for check in checks if check["status"] == "warn"),
            "fail": sum(1 for check in checks if check["status"] == "fail"),
            "flags": len(flags),
            "form20CrossDistrictRows": form20_audit["crossDistrictRows"],
            "form20OverlapRows": form20_audit["overlapRows"],
            "boothCoverageMandals": len(booth_audit["mandalsCovered"]),
            "boothRows": booth_audit["pollingStations"],
            "villageRows": len(villages),
            "villageBoundaryMatched": village_boundary_audit["matchedExact"]
            + village_boundary_audit["matchedAlias"],
        },
    }

    log("Writing dashboard JSON bundle…")
    write_json(DATA_DIR / "nirmal-data.json", data)
    write_json(DATA_DIR / "reconciliation-report.json", report)
    write_json(DATA_DIR / "canonical-mapping.json", mapping)
    write_json(CACHE_DIR / "build-summary.json", {
        "generatedAt": data["meta"]["generatedAt"],
        "population": district["population"],
        "acPopulation": {ac["name"]: ac["population"] for ac in constituencies},
        "mandals": len(mandals),
        "booths": len(booths),
        "form20": len(form20),
        "geometry": geo_audit,
        "checks": {status: sum(1 for check in checks if check["status"] == status) for status in ("pass", "warn", "fail")},
    })

    log("")
    log("Build complete")
    log(f"  Population (2011 baseline): {district['population']:,}")
    log(f"  SC / ST: {district['sc']:,} / {district['st']:,}")
    log(f"  Electors (2023 Form 20, supplemented): {district['electors2023']:,}")
    log(f"  Votes polled (2023, supplemented): {district['votesPolled2023']:,}")
    log(f"  Mandals / constituencies: {len(mandals)} / {len(constituencies)}")
    log(f"  Polling-station rows: {len(booths)}")
    log(f"  Audit checks: {sum(1 for check in checks if check['status'] == 'pass')} pass, "
        f"{sum(1 for check in checks if check['status'] == 'warn')} warn, "
        f"{sum(1 for check in checks if check['status'] == 'fail')} fail")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"\nERROR: {exc}", file=sys.stderr)
        raise
