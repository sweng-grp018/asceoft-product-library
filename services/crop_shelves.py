"""Run the YOLO detector on shelf photos and save individual product crops for sorting.

Usage (from services/):
  uv run python crop_shelves.py --input eval_data/shelves --output eval_data/crops_unsorted
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

from app.main import bounded_box, yolo_model
from evaluate_sku import list_images


def crop_shelf_images(
    input_dir: Path,
    output_dir: Path,
    conf: float = 0.25,
    min_size: int = 16,
) -> tuple[int, int]:
    """Detect products in all shelf images under input_dir and save crops to output_dir."""
    images = list_images(input_dir)
    if not images:
        raise SystemExit(f"No images found in {input_dir}")

    output_dir.mkdir(parents=True, exist_ok=True)
    model = yolo_model()
    total_crops = 0

    for image_path in images:
        with Image.open(image_path) as raw:
            image = raw.convert("RGB")

        width, height = image.size
        result = model.predict(image, conf=conf, max_det=100, verbose=False)[0]

        saved_for_image = 0
        for idx, box in enumerate(result.boxes, start=1):
            bounds = bounded_box(box.xyxy[0].tolist(), width, height)
            if bounds[2] - bounds[0] < min_size or bounds[3] - bounds[1] < min_size:
                continue

            crop = image.crop(bounds)
            out_name = f"{image_path.stem}_crop_{idx:03d}.jpg"
            crop.save(output_dir / out_name, format="JPEG", quality=95)
            saved_for_image += 1
            total_crops += 1

        print(f"{image_path.name}: saved {saved_for_image} crops")

    return len(images), total_crops


def main() -> None:
    parser = argparse.ArgumentParser(description="Auto-crop detected products from shelf photos.")
    parser.add_argument(
        "--input",
        type=Path,
        default=Path("eval_data/shelves"),
        help="Directory containing shelf photos (default: eval_data/shelves)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("eval_data/crops_unsorted"),
        help="Directory to write cropped product images (default: eval_data/crops_unsorted)",
    )
    parser.add_argument(
        "--conf",
        type=float,
        default=0.25,
        help="YOLO confidence threshold (default: 0.25)",
    )
    parser.add_argument(
        "--min-size",
        type=int,
        default=16,
        help="Minimum crop width/height in pixels (default: 16)",
    )
    args = parser.parse_args()

    num_images, total_crops = crop_shelf_images(
        input_dir=args.input,
        output_dir=args.output,
        conf=args.conf,
        min_size=args.min_size,
    )
    print(f"\nDone: processed {num_images} shelf images -> {total_crops} crops in {args.output}")


if __name__ == "__main__":
    main()
