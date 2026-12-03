import hashlib
import os
import re
from contextlib import closing, contextmanager
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
from urllib.parse import urlsplit

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from .image_processing import MAX_BYTES

MODEL_LIMITS = {"best.onnx": 20 * 1024**2, "clip-image.onnx": 400 * 1024**2}
MODEL_DIGESTS = {"best.onnx": "AI_DETECTOR_SHA256", "clip-image.onnx": "AI_ENCODER_SHA256"}
LOCAL_MODELS = Path(__file__).resolve().parents[1] / "model"


@lru_cache(maxsize=1)
def s3():
    endpoint = os.environ["S3_ENDPOINT"]
    url = urlsplit(endpoint)
    local = not os.getenv("VERCEL") and url.hostname in {"localhost", "127.0.0.1", "::1"}
    if (url.scheme != "https" and not (local and url.scheme == "http")) or not url.hostname:
        raise ValueError("S3 requires a configured HTTPS endpoint")
    client = boto3.client(
        "s3",
        endpoint_url=endpoint,
        region_name=os.getenv("S3_REGION", "us-east-1"),
        aws_access_key_id=os.environ["S3_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["S3_SECRET_ACCESS_KEY"],
        aws_session_token=os.getenv("S3_SESSION_TOKEN"),
        config=Config(
            connect_timeout=3,
            read_timeout=8,
            retries={"total_max_attempts": 1},
            s3={"addressing_style": "path"},
            ignore_configured_endpoint_urls=True,
        ),
    )
    return client, os.environ["S3_BUCKET"]


def object_data(key, limit, deadline, content_type=None):
    client, bucket = s3()
    response = client.get_object(Bucket=bucket, Key=key)
    with closing(response["Body"]) as body:
        size = response["ContentLength"]
        if not 0 < size <= limit or (content_type and response["ContentType"] != content_type):
            raise ValueError("Unexpected S3 object size or type")
        received = 0
        for chunk in body.iter_chunks(chunk_size=1024**2):
            if monotonic() >= deadline:
                raise TimeoutError("S3 read deadline exceeded")
            received += len(chunk)
            if received > size:
                raise ValueError("S3 object exceeded declared size")
            yield chunk
        if received != size:
            raise ValueError("S3 object did not match its declared size")


def read_photo(key: str, content_type: str, deadline: float) -> bytes:
    limit = 3 * 1024**2 if key.startswith("search/") else MAX_BYTES
    try:
        return b"".join(object_data(key, limit, deadline, content_type))
    except ClientError as exc:
        if exc.response["Error"]["Code"] in {"NoSuchKey", "404", "NotFound", "AccessDenied"}:
            raise FileNotFoundError("Photo object not found") from exc
        raise


@contextmanager
def model_file(name: str, deadline: float):
    if not os.getenv("VERCEL"):
        local = Path(os.environ.get("AI_MODEL_DIR", LOCAL_MODELS)) / name
        if local.is_file():
            yield local
            return

    release, expected = os.environ["AI_MODEL_RELEASE"], os.environ[MODEL_DIGESTS[name]]
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", release) or not re.fullmatch(
        r"[0-9a-fA-F]{64}", expected
    ):
        raise ValueError("Invalid model release or checksum")
    key = f"models/onnx/{release}/{name}"
    with TemporaryDirectory(prefix="lensistry-onnx-") as temp:
        path = Path(temp) / name
        digest = hashlib.sha256()
        with path.open("wb") as file:
            for chunk in object_data(key, MODEL_LIMITS[name], deadline):
                digest.update(chunk)
                file.write(chunk)
        if digest.hexdigest() != expected.lower():
            raise ValueError("Model checksum mismatch")
        yield path
