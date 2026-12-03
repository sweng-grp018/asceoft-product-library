import hashlib
from contextlib import contextmanager
from io import BytesIO
from threading import Event
from time import monotonic, time

import boto3
import jwt
import numpy as np
import pytest
import server as service
from botocore.response import StreamingBody
from botocore.stub import Stubber
from fastapi.testclient import TestClient
from lensistry_onnx import inference, storage
from lensistry_onnx.image_processing import Letterbox, detector_boxes, detector_input, encoder_input
from PIL import Image

SECRET = "test-only-secret-that-is-greater-than-32-bytes"
KEY = "shelf/3d44b84a-bfb2-4694-90b8-a9f86da4bccd"
REFERENCE = {"objectKey": KEY, "contentType": "image/png"}


def auth(route="/detect", key=KEY, expires_in=60):
    now = int(time())
    token = jwt.encode(
        {
            "iss": "lensistry-api",
            "aud": "lensistry-onnx",
            "sub": key,
            "iat": now,
            "exp": now + expires_in,
            "route": route,
            "contentType": "image/png",
        },
        SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def png():
    output = BytesIO()
    Image.new("RGB", (320, 640)).save(output, format="PNG")
    return output.getvalue()


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_SECRET", SECRET)
    return TestClient(service.app)


def test_letterbox_and_opencv_colour_order():
    tensor, geometry = detector_input(Image.new("RGB", (1, 1280), color=(255, 0, 0)))
    assert tensor.shape == (1, 3, 640, 32)
    assert geometry == Letterbox(1, 1280, 1, 640, 15, 0)
    assert list(tensor[0, :, 0, 15]) == [1.0, 0.0, 0.0]
    assert list(tensor[0, :, 0, 16]) == pytest.approx([114 / 255] * 3)
    assert encoder_input(Image.new("RGB", (10000, 1))).shape == (3, 224, 224)


def test_detection_threshold_nms_and_bounds():
    raw = np.array(
        [
            [
                [64, 64, 32, 32, 0.9],
                [64, 64, 32, 32, 0.8],
                [20, 20, 20, 20, 0.25],
                [20, 20, 20, 20, 0.3],
            ]
        ],
        dtype=np.float32,
    ).transpose(0, 2, 1)
    result = detector_boxes(raw, Letterbox(100, 50, 100, 50, 10, 10))
    assert [box for box, _ in result] == [(38, 38, 70, 50), (0, 0, 20, 20)]
    assert [score for _, score in result] == pytest.approx([0.9, 0.3])


def test_auth_and_reference_validation_before_storage(client, monkeypatch):
    def unexpected_storage(*args):
        pytest.fail("Rejected requests must not reach storage")

    monkeypatch.setattr(service, "read_photo", unexpected_storage)
    assert client.post("/detect", json=REFERENCE).status_code == 401
    assert client.post("/detect", headers=auth(expires_in=-1), json=REFERENCE).status_code == 401
    assert client.post("/detect", headers=auth(route="/embed"), json=REFERENCE).status_code == 403
    other = "shelf/47f9807b-6294-410c-ae82-ec1eff95c937"
    assert client.post("/detect", headers=auth(key=other), json=REFERENCE).status_code == 403
    assert client.post("/embed", headers=auth("/embed"), json=REFERENCE).status_code == 422
    assert (
        client.post(
            "/detect", headers=auth(), json=dict(REFERENCE, url="https://example.org")
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/detect",
            headers=auth(),
            json=dict(REFERENCE, objectKey="https://example.org/photo.png"),
        ).status_code
        == 422
    )
    assert (
        client.post("/detect", headers=auth(), json={"imageBase64": "A" * 1200}).status_code == 413
    )


def test_s3_to_detection_contract_and_session_reuse(client, monkeypatch):
    s3 = boto3.client(
        "s3", region_name="us-east-1", aws_access_key_id="test", aws_secret_access_key="test"
    )
    monkeypatch.setattr(storage, "s3", lambda: (s3, "private"))
    monkeypatch.setattr(service, "inference", inference.Inference())
    started = []

    @contextmanager
    def model_path(name, deadline):
        yield name

    class Session:
        def __init__(self, name):
            self.name = name
            started.append(name)

        def run(self, outputs, feeds, options):
            if self.name == "best.onnx":
                assert feeds["images"].shape == (1, 3, 640, 320)
                return [np.array([[[120], [150], [100], [200], [0.9]]])]
            assert feeds["images"].shape == (1, 3, 224, 224)
            return [np.tile([1.0] + [0.0] * 511, (1, 1))]

    monkeypatch.setattr(inference, "model_file", model_path)
    monkeypatch.setattr(inference, "create_session", Session)
    data = png()
    with Stubber(s3) as stub:
        for cache in ("cold", "warm"):
            stub.add_response(
                "get_object",
                {
                    "ContentLength": len(data),
                    "ContentType": REFERENCE["contentType"],
                    "Body": StreamingBody(BytesIO(data), len(data)),
                },
                {"Bucket": "private", "Key": KEY},
            )
            result = client.post("/detect", headers=auth(), json=REFERENCE)
            assert result.status_code == 200
            assert f'desc="{cache}"' in result.headers["server-timing"]
            assert result.json() == {
                "width": 320,
                "height": 640,
                "detectorModel": "yolo26n",
                "detections": [
                    {
                        "boundingBox": [70, 50, 170, 250],
                        "detectorScore": 0.9,
                        "embedding": [1.0] + [0.0] * 511,
                    }
                ],
            }
        stub.assert_no_pending_responses()
    assert started == ["best.onnx", "clip-image.onnx"]


def test_object_limits_and_content_type(client, monkeypatch):
    payload = png()

    class Bucket:
        def get_object(self, **request):
            return {
                "ContentType": "image/png",
                "ContentLength": 4 * 1024**2,
                "Body": BytesIO(payload),
            }

    monkeypatch.setattr(storage, "s3", lambda: (Bucket(), "test"))
    with pytest.raises(ValueError, match="size or type"):
        storage.read_photo("search/key", "image/png", monotonic() + 1)
    monkeypatch.setattr(service, "read_photo", lambda *args: b"jpg or png content required")
    assert client.post("/detect", headers=auth(), json=REFERENCE).status_code == 422


def test_busy_response_does_not_wait_or_read_s3(client, monkeypatch):
    called = Event()
    monkeypatch.setattr(service, "read_photo", lambda *args: called.set())
    assert service.available.acquire(blocking=False)
    try:
        result = client.post("/detect", headers=auth(), json=REFERENCE)
        assert result.status_code == 429
        assert result.headers["retry-after"] == "1"
        assert not called.is_set()
    finally:
        service.available.release()


def test_downloaded_model_must_match_release_checksum(monkeypatch):
    data = b"bundled model"
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("AI_MODEL_RELEASE", "test-release")
    monkeypatch.setenv("AI_DETECTOR_SHA256", hashlib.sha256(data).hexdigest())

    def read(key, limit, deadline):
        assert key == "models/onnx/test-release/best.onnx"
        assert 0 < len(data) < limit
        yield data

    monkeypatch.setattr(storage, "object_data", read)
    with storage.model_file("best.onnx", monotonic() + 1) as path:
        assert path.read_bytes() == data
    assert not path.exists()

    monkeypatch.setenv("AI_DETECTOR_SHA256", "0" * 64)
    with (
        pytest.raises(ValueError, match="checksum mismatch"),
        storage.model_file("best.onnx", monotonic() + 1),
    ):
        pytest.fail("An invalid model must never reach ONNX Runtime")
