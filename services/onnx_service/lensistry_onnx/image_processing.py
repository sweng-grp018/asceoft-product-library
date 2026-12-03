from dataclasses import dataclass
from io import BytesIO

import cv2
import numpy as np
from PIL import Image

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 20_000_000
FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
IMAGE_SIZE = 640
STRIDE = 32
CONFIDENCE = 0.25
NMS_IOU = 0.5
MAX_DETECTIONS = 100
CLASS_NAMES = {0: "object"}
CLIP_SIZE = 224
CLIP_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
CLIP_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)


def decode_image(data: bytes, content_type: str) -> Image.Image:
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("Image size is invalid")
    with Image.open(BytesIO(data)) as image:
        if FORMATS.get(image.format) != content_type or image.width * image.height > MAX_PIXELS:
            raise ValueError("Image type or dimensions are invalid")
        return image.convert("RGB")


@dataclass(frozen=True)
class Letterbox:
    width: int
    height: int
    resized_width: int
    resized_height: int
    left: int
    top: int


def detector_input(image: Image.Image) -> tuple[np.ndarray, Letterbox]:
    width, height = image.size
    gain = IMAGE_SIZE / max(width, height)
    resized_width = max(round(width * gain), 1)
    resized_height = max(round(height * gain), 1)
    pad_x = (IMAGE_SIZE - resized_width) % STRIDE
    pad_y = (IMAGE_SIZE - resized_height) % STRIDE
    left, top = round(pad_x / 2 - 0.1), round(pad_y / 2 - 0.1)
    resized = cv2.resize(
        np.asarray(image), (resized_width, resized_height), interpolation=cv2.INTER_LINEAR
    )
    padded = np.full((resized_height + pad_y, resized_width + pad_x, 3), 114, dtype=np.uint8)
    padded[top : top + resized_height, left : left + resized_width] = resized
    tensor = np.ascontiguousarray(padded.transpose(2, 0, 1)[None], dtype=np.float32) / 255
    return tensor, Letterbox(width, height, resized_width, resized_height, left, top)


def nms(boxes: np.ndarray, scores: np.ndarray) -> list[int]:
    # The checkpoint has a single product class. Suppress boxes before inverse letterboxing.
    areas = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
    order = np.argsort(-scores, kind="stable")
    kept = []
    while order.size and len(kept) < MAX_DETECTIONS:
        first, remaining = order[0], order[1:]
        kept.append(int(first))
        lo = np.maximum(boxes[first, :2], boxes[remaining, :2])
        hi = np.minimum(boxes[first, 2:], boxes[remaining, 2:])
        intersection = np.maximum(hi - lo, 0).prod(axis=1)
        overlap = intersection > NMS_IOU * (areas[first] + areas[remaining] - intersection)
        order = remaining[~overlap]
    return kept


def detector_boxes(
    output: np.ndarray, geometry: Letterbox
) -> list[tuple[tuple[int, int, int, int], float]]:
    if output.ndim != 3 or output.shape[:2] != (1, 4 + len(CLASS_NAMES)):
        raise ValueError("Unexpected YOLO26n output shape")
    candidates = output[0].T
    candidates = candidates[candidates[:, 4] > CONFIDENCE]
    centers, half_sizes = candidates[:, :2], candidates[:, 2:4] / 2
    boxes = np.concatenate((centers - half_sizes, centers + half_sizes), axis=1)
    scores = candidates[:, 4]
    kept = nms(boxes, scores)
    boxes[:, ::2] = (
        (boxes[:, ::2] - geometry.left) / (geometry.resized_width / geometry.width)
    ).clip(0, geometry.width)
    boxes[:, 1::2] = (
        (boxes[:, 1::2] - geometry.top) / (geometry.resized_height / geometry.height)
    ).clip(0, geometry.height)
    detections = []
    for index in kept:
        x1, y1, x2, y2 = map(int, boxes[index])
        bounds = (
            min(x1, geometry.width - 1),
            min(y1, geometry.height - 1),
            max(1, x2),
            max(1, y2),
        )
        if bounds[2] > bounds[0] and bounds[3] > bounds[1]:
            detections.append((bounds, float(scores[index])))
    return detections


def encoder_input(image: Image.Image) -> np.ndarray:
    width, height = image.size
    # Match torchvision's resize-shortest-edge and center crop for the OpenAI ViT-B/32.
    shortest = min(width, height)
    size = (width * CLIP_SIZE // shortest, height * CLIP_SIZE // shortest)
    left, top = (round((side - CLIP_SIZE) / 2) for side in size)
    if size[0] * size[1] <= MAX_PIXELS:
        resized = image.resize(size, Image.Resampling.BICUBIC)
        crop = resized.crop((left, top, left + CLIP_SIZE, top + CLIP_SIZE))
    else:
        # Restrict the bicubic resize to the center window for very thin crops.
        scale = shortest / CLIP_SIZE
        crop = image.resize(
            (CLIP_SIZE, CLIP_SIZE),
            Image.Resampling.BICUBIC,
            box=tuple(edge * scale for edge in (left, top, left + CLIP_SIZE, top + CLIP_SIZE)),
        )
    scaled = np.asarray(crop, dtype=np.float32) / 255
    return ((scaled - CLIP_MEAN) / CLIP_STD).transpose(2, 0, 1)
