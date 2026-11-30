"""Evaluate Top-1, Top-3, and Unknown Rejection metrics for OpenCLIP SKU matching.

Expected directory layout (paths configurable via CLI flags):
  eval_data/
    catalog/
      <SKU_CODE>/
        ref1.jpg
        ref2.png
    queries/
      registered/
        <SKU_CODE>/
          test1.jpg
      unknown/
        unknown1.jpg

Usage (from services/):
  uv run python evaluate_sku.py --data-dir eval_data
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

from app.main import embed_image

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
DEFAULT_THRESHOLD = 0.78


@dataclass(frozen=True)
class CatalogIndex:
    sku_codes: list[str]
    sku_indices: np.ndarray
    embeddings: np.ndarray


def list_images(directory: Path) -> list[Path]:
    if not directory.exists():
        return []
    return sorted(
        path for path in directory.rglob("*") if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    )


def build_catalog_index(
    sku_embeddings: dict[str, list[list[float]]],
) -> CatalogIndex:
    """Flatten per-SKU reference embeddings into a normalized matrix."""
    sku_codes = sorted(sku_embeddings.keys())
    vectors: list[list[float]] = []
    sku_indices: list[int] = []

    for sku_idx, sku_code in enumerate(sku_codes):
        for vec in sku_embeddings[sku_code]:
            vectors.append(vec)
            sku_indices.append(sku_idx)

    if not vectors:
        raise ValueError("Catalog index is empty. Add reference images under catalog/<SKU>/")

    matrix = np.asarray(vectors, dtype=np.float32)
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    matrix = matrix / np.clip(norms, 1e-12, None)

    return CatalogIndex(
        sku_codes=sku_codes,
        sku_indices=np.asarray(sku_indices, dtype=np.int32),
        embeddings=matrix,
    )


def rank_skus(query_embedding: list[float], catalog: CatalogIndex) -> list[tuple[str, float]]:
    """Return all catalog SKUs ranked descending by max cosine similarity across reference photos."""
    query = np.asarray(query_embedding, dtype=np.float32)
    query = query / max(float(np.linalg.norm(query)), 1e-12)

    ref_scores = catalog.embeddings @ query
    num_skus = len(catalog.sku_codes)
    best_per_sku = np.full(num_skus, -1.0, dtype=np.float32)
    np.maximum.at(best_per_sku, catalog.sku_indices, ref_scores)

    order = np.argsort(-best_per_sku, kind="stable")
    return [(catalog.sku_codes[idx], float(best_per_sku[idx])) for idx in order]


def compute_metrics(
    registered_queries: list[tuple[str, list[float]]],
    unknown_queries: list[list[float]],
    catalog: CatalogIndex,
    threshold: float = DEFAULT_THRESHOLD,
) -> dict:
    """Compute Top-1, Top-3, and Unknown Rejection metrics."""
    top1_correct = 0
    top1_thresholded_correct = 0
    top3_correct = 0
    registered_details: list[dict] = []

    for expected_sku, vec in registered_queries:
        ranked = rank_skus(vec, catalog)
        top_skus = [sku for sku, _ in ranked[:3]]
        top1_sku, top1_score = ranked[0]

        is_top1 = top1_sku == expected_sku
        is_top1_thresholded = is_top1 and top1_score >= threshold
        is_top3 = expected_sku in top_skus

        top1_correct += int(is_top1)
        top1_thresholded_correct += int(is_top1_thresholded)
        top3_correct += int(is_top3)

        registered_details.append({
            "expectedSku": expected_sku,
            "predictedTop1": top1_sku,
            "top1Score": round(top1_score, 4),
            "top3Skus": top_skus,
            "top1Match": is_top1,
            "top1AboveThreshold": is_top1_thresholded,
            "top3Match": is_top3,
        })

    unknown_rejected = 0
    unknown_details: list[dict] = []

    for vec in unknown_queries:
        ranked = rank_skus(vec, catalog)
        top1_sku, top1_score = ranked[0]
        rejected = top1_score < threshold
        unknown_rejected += int(rejected)
        unknown_details.append({
            "closestSku": top1_sku,
            "top1Score": round(top1_score, 4),
            "rejected": rejected,
        })

    total_reg = len(registered_queries)
    total_unk = len(unknown_queries)

    return {
        "threshold": threshold,
        "catalogSkuCount": len(catalog.sku_codes),
        "registeredCount": total_reg,
        "unknownCount": total_unk,
        "top1Accuracy": (top1_correct / total_reg) if total_reg else None,
        "top1ThresholdedAccuracy": (top1_thresholded_correct / total_reg) if total_reg else None,
        "top3Accuracy": (top3_correct / total_reg) if total_reg else None,
        "unknownRejectionRate": (unknown_rejected / total_unk) if total_unk else None,
        "falsePositiveRate": ((total_unk - unknown_rejected) / total_unk) if total_unk else None,
        "registeredDetails": registered_details,
        "unknownDetails": unknown_details,
    }


def load_image_embedding(path: Path) -> list[float]:
    with Image.open(path) as img:
        return embed_image(img.convert("RGB"))


def load_sku_folder(root: Path) -> dict[str, list[Path]]:
    if not root.exists():
        return {}
    sku_files: dict[str, list[Path]] = {}
    for sku_dir in sorted(p for p in root.iterdir() if p.is_dir()):
        images = list_images(sku_dir)
        if images:
            sku_files[sku_dir.name] = images
    return sku_files


def format_pct(value: float | None) -> str:
    return f"{value * 100:.2f}%" if value is not None else "N/A (0 samples)"


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate OpenCLIP SKU identification metrics (2-4).")
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=Path("eval_data"),
        help="Root directory containing catalog/, queries/registered/, and queries/unknown/",
    )
    parser.add_argument("--catalog", type=Path, default=None, help="Override catalog/ directory")
    parser.add_argument(
        "--registered", type=Path, default=None, help="Override queries/registered/ directory"
    )
    parser.add_argument(
        "--unknown", type=Path, default=None, help="Override queries/unknown/ directory"
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_THRESHOLD,
        help=f"Cosine similarity threshold for unknown rejection (default: {DEFAULT_THRESHOLD})",
    )
    parser.add_argument(
        "--json-out",
        type=Path,
        default=None,
        help="Optional path to write full JSON results and per-image breakdown",
    )
    args = parser.parse_args()

    catalog_dir = args.catalog or (args.data_dir / "catalog")
    registered_dir = args.registered or (args.data_dir / "queries" / "registered")
    unknown_dir = args.unknown or (args.data_dir / "queries" / "unknown")

    catalog_files = load_sku_folder(catalog_dir)
    if not catalog_files:
        raise SystemExit(f"No SKU reference images found in {catalog_dir}")

    print(f"Embedding catalog reference images for {len(catalog_files)} SKUs...")
    sku_embeddings = {
        sku: [load_image_embedding(path) for path in paths] for sku, paths in catalog_files.items()
    }
    catalog = build_catalog_index(sku_embeddings)

    registered_files = load_sku_folder(registered_dir)
    registered_queries: list[tuple[str, list[float]]] = []
    for sku, paths in registered_files.items():
        if sku not in catalog.sku_codes:
            print(f"Warning: registered query SKU '{sku}' has no reference photos in {catalog_dir}")
        for path in paths:
            registered_queries.append((sku, load_image_embedding(path)))

    unknown_paths = list_images(unknown_dir)
    unknown_queries = [load_image_embedding(path) for path in unknown_paths]

    print(
        f"Evaluating {len(registered_queries)} registered queries and "
        f"{len(unknown_queries)} unknown queries (threshold={args.threshold})..."
    )
    results = compute_metrics(
        registered_queries=registered_queries,
        unknown_queries=unknown_queries,
        catalog=catalog,
        threshold=args.threshold,
    )

    print("\n=== SKU Identification & Rejection Results ===")
    print(f"Catalog SKUs:                    {results['catalogSkuCount']}")
    print(f"Registered test crops:           {results['registeredCount']}")
    print(f"Unknown test crops:              {results['unknownCount']}")
    print(f"Similarity threshold:            {results['threshold']}")
    print(f"Top-1 SKU Accuracy (retrieval):  {format_pct(results['top1Accuracy'])}")
    print(f"Top-1 SKU Accuracy (>= thresh):  {format_pct(results['top1ThresholdedAccuracy'])}")
    print(f"Top-3 SKU Retrieval Accuracy:    {format_pct(results['top3Accuracy'])}")
    print(f"Unknown Product Rejection Rate:  {format_pct(results['unknownRejectionRate'])}")
    print(f"Unknown False Positive Rate:     {format_pct(results['falsePositiveRate'])}")

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(results, indent=2), encoding="utf-8")
        print(f"\nSaved detailed results to {args.json_out}")


if __name__ == "__main__":
    main()
