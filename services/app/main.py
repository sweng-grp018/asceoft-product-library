"""Standalone, synchronous POC inference API.

Detection loads the team's local YOLO26n checkpoint, fine-tuned on SKU-110K.
OpenCLIP embeds the detected crops for SKU matching and downloads its weights on first use.
"""

from __future__ import annotations

import base64
import binascii
import io
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Protocol, cast, runtime_checkable

from fastapi import FastAPI, HTTPException
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field
from typing_extensions import TypedDict

if TYPE_CHECKING:
    from collections.abc import Callable

    from torch import Tensor
    from ultralytics.engine.results import Results

MAX_BYTES = 10 * 1024 * 1024
DETECTOR_WEIGHTS = Path(__file__).resolve().parents[1] / "model" / "best.pt"
Image.MAX_IMAGE_PIXELS = 20_000_000
app = FastAPI(title="Lensistry AI", version="0.1.0")


class ImagePayload(BaseModel):
    imageBase64: str = Field(min_length=1, max_length=14_000_000)


class ImageEmbedding(TypedDict):
    embedding: list[float]
    model: str


class Detection(TypedDict):
    boundingBox: list[int]
    detectorScore: float
    embedding: list[float]


class DetectionResponse(TypedDict):
    width: int
    height: int
    detectorModel: str
    detections: list[Detection]


@runtime_checkable
class ImageEncoder(Protocol):
    def encode_image(self, image: Tensor, /) -> Tensor: ...


def decode_image(value: str) -> Image.Image:
    try:
        data = base64.b64decode(value, validate=True)
        if not 0 < len(data) <= MAX_BYTES:
            raise ValueError("Invalid image size")
        image = Image.open(io.BytesIO(data))
        if image.format not in {"JPEG", "PNG", "WEBP"}:
            raise ValueError("Unsupported image format")
        _ = image.load()
        return image.convert("RGB")
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=422, detail="Invalid image") from exc


@lru_cache(maxsize=1)
def clip_model() -> tuple[ImageEncoder, Callable[[Image.Image], Tensor]]:
    import open_clip  # pyright: ignore[reportMissingTypeStubs]

    model, _, transform = open_clip.create_model_and_transforms(  # pyright: ignore[reportUnknownMemberType]
        "ViT-B-32", pretrained="openai", device="cpu"
    )
    if not isinstance(model, ImageEncoder):
        raise TypeError("OpenCLIP model does not expose an image encoder")
    _ = model.eval()
    return model, cast("Callable[[Image.Image], Tensor]", transform)


@lru_cache(maxsize=1)
def yolo_model():
    from ultralytics import YOLO

    return YOLO(DETECTOR_WEIGHTS)


def embed_image(image: Image.Image) -> list[float]:
    import torch
    from torch.nn.functional import normalize

    model, transform = clip_model()
    with torch.inference_mode():
        vector = model.encode_image(transform(image).unsqueeze(0))
        vector = normalize(vector, dim=-1)
    return cast("list[float]", vector[0].cpu().tolist())  # pyright: ignore[reportUnknownMemberType]


def bounded_box(xyxy: list[float], width: int, height: int) -> tuple[int, int, int, int]:
    x1, y1, x2, y2 = xyxy
    return (
        max(0, min(int(x1), width - 1)),
        max(0, min(int(y1), height - 1)),
        max(1, min(int(x2), width)),
        max(1, min(int(y2), height)),
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/embed")
def embed(body: ImagePayload) -> ImageEmbedding:
    image = decode_image(body.imageBase64)
    return {"embedding": embed_image(image), "model": "openclip-ViT-B-32-openai"}


@app.post("/detect")
def detect(body: ImagePayload) -> DetectionResponse:
    image = decode_image(body.imageBase64)
    width, height = image.size
    results = cast(
        "list[Results]",
        yolo_model().predict(image, stream=False, conf=0.25, max_det=100, verbose=False),  # pyright: ignore[reportUnknownMemberType]
    )
    boxes = results[0].boxes
    detections: list[Detection] = []
    if boxes is not None:
        coordinates = cast("list[list[float]]", boxes.xyxy.tolist())  # pyright: ignore[reportUnknownMemberType]
        scores = cast("list[float]", boxes.conf.tolist())  # pyright: ignore[reportUnknownMemberType]
        for xyxy, score in zip(coordinates, scores, strict=True):
            bounds = bounded_box(xyxy, width, height)
            if bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
                continue
            crop = image.crop(bounds)
            detections.append(
                {
                    "boundingBox": list(bounds),
                    "detectorScore": score,
                    "embedding": embed_image(crop),
                }
            )
    return {
        "width": width,
        "height": height,
        "detectorModel": "yolo26n",
        "detections": detections,
    }
