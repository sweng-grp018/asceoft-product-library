"""Compare production ONNX predictions with the PyTorch pipeline on local images."""

import argparse
import json
from pathlib import Path
from time import monotonic

import numpy as np
import open_clip
import torch
from lensistry_onnx.image_processing import encoder_input
from lensistry_onnx.inference import Inference
from PIL import Image
from ultralytics import YOLO


def match_boxes(predicted, expected, threshold):
    """Pair in confidence order, using the strongest remaining overlap for each box."""
    predicted, expected = np.array(predicted).reshape(-1, 4), np.array(expected).reshape(-1, 4)
    low = np.maximum(predicted[:, None, :2], expected[None, :, :2])
    high = np.minimum(predicted[:, None, 2:], expected[None, :, 2:])
    intersection = np.maximum(high - low, 0).prod(axis=2)
    union = (
        (predicted[:, 2:] - predicted[:, :2]).prod(axis=1)[:, None]
        + (expected[:, 2:] - expected[:, :2]).prod(axis=1)[None]
        - intersection
    )
    iou = np.divide(
        intersection, union, out=np.zeros_like(intersection, dtype=float), where=union > 0
    )
    matched = []
    for i, overlaps in enumerate(iou):
        if not overlaps.size:
            break
        j = int(np.argmax(overlaps))
        if overlaps[j] >= threshold:
            matched.append((i, j))
            iou[:, j] = -1
    return matched


def pytorch_boxes(model, image):
    result = model.predict(image, conf=0.25, max_det=100, device="cpu", verbose=False)[0]
    width, height = image.size
    pairs = []
    for x1, y1, x2, y2, score, cls in result.boxes.data.tolist():
        if cls != 0:
            raise ValueError("Unexpected checkpoint class")
        bounds = (
            min(int(x1), width - 1),
            min(int(y1), height - 1),
            max(int(x2), 1),
            max(int(y2), 1),
        )
        if bounds[2] > bounds[0] and bounds[3] > bounds[1]:
            pairs.append((bounds, score))
    return pairs


def read_labels(path, width, height):
    labels = []
    for line in path.read_text(encoding="utf-8").splitlines():
        cls, x, y, w, h = map(float, line.split())
        if cls != 0:
            raise ValueError(f"Unexpected class in {path.name}")
        labels.append(
            ((x - w / 2) * width, (y - h / 2) * height, (x + w / 2) * width, (y + h / 2) * height)
        )
    return labels


def metrics(matches, predictions, labels):
    return {
        "true_positives": matches,
        "predictions": predictions,
        "precision": matches / max(predictions, 1),
        "recall": matches / max(labels, 1),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("images", type=Path, nargs="+")
    parser.add_argument("--checkpoint", type=Path, default=Path("services/model/best.pt"))
    parser.add_argument(
        "--labels", type=Path, help="Optional parallel directory of YOLO validation labels"
    )
    parser.add_argument("--clip-images", type=int, default=12)
    args = parser.parse_args()
    paths = sorted(
        {
            image
            for entry in args.images
            for image in (entry.iterdir() if entry.is_dir() else [entry])
            if image.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        }
    )
    if not paths:
        parser.error("No images found")

    torch.set_num_threads(1)
    detector = YOLO(args.checkpoint)
    runtime = Inference()
    if args.clip_images:
        clip, _, transform = open_clip.create_model_and_transforms(
            "ViT-B-32", pretrained="openai", device="cpu"
        )
        clip.eval()
    counts = {"pt": 0, "onnx": 0, "matched": 0, "labels": 0, "pt_tp": 0, "onnx_tp": 0}
    max_box_delta, max_score_delta, min_cosine, max_input_delta = 0, 0.0, 1.0, 0.0
    differing_images = []
    for i, path in enumerate(paths):
        with Image.open(path) as source:
            image = source.convert("RGB")
        deadline = monotonic() + 105
        pt, candidate = pytorch_boxes(detector, image), runtime.boxes(image, deadline)
        pt_boxes, ort_boxes = [pair[0] for pair in pt], [pair[0] for pair in candidate]
        matches = match_boxes(ort_boxes, pt_boxes, 0.8)
        counts["pt"] += len(pt)
        counts["onnx"] += len(candidate)
        counts["matched"] += len(matches)
        if len(matches) != len(pt) or len(matches) != len(candidate):
            differing_images.append(path.name)
        for a, b in matches:
            max_box_delta = max(
                max_box_delta,
                max(abs(x - y) for x, y in zip(ort_boxes[a], pt_boxes[b], strict=True)),
            )
            max_score_delta = max(max_score_delta, abs(candidate[a][1] - pt[b][1]))
        if args.labels:
            labels = read_labels(args.labels / path.with_suffix(".txt").name, *image.size)
            counts["labels"] += len(labels)
            counts["pt_tp"] += len(match_boxes(pt_boxes, labels, 0.5))
            counts["onnx_tp"] += len(match_boxes(ort_boxes, labels, 0.5))

        if i < args.clip_images:
            crops = [image, *(image.crop(box) for box in pt_boxes[:3])]
            torch_input = torch.stack([transform(crop) for crop in crops])
            numpy_input = np.stack([encoder_input(crop) for crop in crops])
            max_input_delta = max(
                max_input_delta, float(np.max(np.abs(torch_input.numpy() - numpy_input)))
            )
            with torch.inference_mode():
                expected = torch.nn.functional.normalize(
                    clip.encode_image(torch_input), dim=-1
                ).numpy()
            actual = np.array(runtime.embeddings(crops, deadline))
            cosine = (expected * actual).sum(axis=1) / (
                np.linalg.norm(expected, axis=1) * np.linalg.norm(actual, axis=1)
            )
            min_cosine = min(min_cosine, float(cosine.min()))

    report = {
        "images": len(paths),
        "clip_images": min(args.clip_images, len(paths)),
        **counts,
        "images_with_unpaired_boxes": differing_images,
        "max_box_delta_px": max_box_delta,
        "max_score_delta": max_score_delta,
        "min_clip_cosine": min_cosine,
        "max_clip_preprocess_delta": max_input_delta,
    }
    if args.labels:
        report["pt_at_iou_50"] = metrics(counts["pt_tp"], counts["pt"], counts["labels"])
        report["onnx_at_iou_50"] = metrics(counts["onnx_tp"], counts["onnx"], counts["labels"])
    print(json.dumps(report, indent=2))
    # Allow rare reordering near the top-100 boundary from FP32 arithmetic.
    unpaired = (counts["pt"] + counts["onnx"] - 2 * counts["matched"]) / max(
        counts["pt"] + counts["onnx"], 1
    )
    if unpaired > 0.001 or max_box_delta > 2 or max_score_delta > 0.001 or min_cosine < 0.9999:
        raise SystemExit("Parity thresholds failed")


if __name__ == "__main__":
    main()
