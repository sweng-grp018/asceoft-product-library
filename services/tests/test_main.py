import base64
import io
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from PIL import Image

from app.main import ImagePayload, bounded_box, decode_image, detect, yolo_model


def test_bounds_clamp_to_image():
    assert bounded_box([-4, -3, 200, 400], 100, 50) == (0, 0, 100, 50)


def test_decode_rejects_invalid_image():
    with pytest.raises(HTTPException) as error:
        decode_image("not base64")
    assert error.value.status_code == 422


def test_decode_rejects_invalid_photo_after_yolo_patches_pillow(monkeypatch):
    def patched_open(*args, **kwargs):
        raise ModuleNotFoundError("No module named 'pi_heif'")

    monkeypatch.setattr(Image, "open", patched_open)
    with pytest.raises(HTTPException) as error:
        decode_image(base64.b64encode(b"not an image").decode())
    assert error.value.status_code == 422


def test_decode_valid_png():
    buff = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buff, format="PNG")
    image = decode_image(base64.b64encode(buff.getvalue()).decode())
    assert image.size == (10, 10)


def test_detection_loads_and_reports_bundled_checkpoint(monkeypatch, tmp_path):
    def load_model(weights):
        assert Path(weights) == Path(__file__).resolve().parents[1] / "model" / "best.pt"
        return SimpleNamespace(predict=lambda *args, **kwargs: [SimpleNamespace(boxes=[])])

    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("YOLO_WEIGHTS", raising=False)
    monkeypatch.setitem(sys.modules, "ultralytics", SimpleNamespace(YOLO=load_model))
    buff = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buff, format="PNG")
    yolo_model.cache_clear()
    try:
        result = detect(ImagePayload(imageBase64=base64.b64encode(buff.getvalue()).decode()))
    finally:
        yolo_model.cache_clear()
    assert result == {"width": 10, "height": 10, "detectorModel": "best.pt", "detections": []}
