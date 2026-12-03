import asyncio
import logging
import os
import re
from threading import BoundedSemaphore
from time import monotonic
from typing import Literal

import jwt
from botocore.exceptions import ConnectTimeoutError, ReadTimeoutError
from fastapi import FastAPI, HTTPException, Request, Response
from lensistry_onnx.image_processing import decode_image
from lensistry_onnx.inference import Inference
from lensistry_onnx.storage import read_photo
from PIL import Image
from pydantic import BaseModel, ConfigDict, ValidationError
from starlette.concurrency import run_in_threadpool

app = FastAPI(title="Lensistry ONNX inference", docs_url=None, redoc_url=None, openapi_url=None)
logger = logging.getLogger(__name__)
inference = Inference()
available = BoundedSemaphore(1)
MAX_REQUEST_BYTES = 1024
REQUEST_SECONDS = 105
ISSUER = "lensistry-api"
AUDIENCE = "lensistry-onnx"
UUID = r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
ALLOWED_KEYS = {
    "/detect": re.compile(rf"(?:shelf/{UUID}|search/{UUID}/{UUID})"),
    "/embed": re.compile(rf"(?:reference/{UUID}/{UUID}|search/{UUID}/{UUID})"),
}


class PhotoReference(BaseModel):
    model_config = ConfigDict(extra="forbid")
    objectKey: str
    contentType: Literal["image/jpeg", "image/png", "image/webp"]


def authorize(request: Request) -> dict:
    secret = os.environ.get("AI_SERVICE_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "Inference authentication is unavailable")
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 2048:
        raise HTTPException(401, "Authentication required")
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience=AUDIENCE,
            issuer=ISSUER,
            leeway=5,
            options={"require": ["exp", "iat", "sub", "route", "contentType"]},
        )
        if claims["exp"] - claims["iat"] > 60:
            raise jwt.InvalidTokenError("Invalid lifetime")
        return claims
    except (jwt.InvalidTokenError, TypeError) as error:
        raise HTTPException(401, "Invalid or expired token") from error


async def read_reference(request: Request, route: str) -> PhotoReference:
    claims = authorize(request)
    if request.headers.get("content-type", "").partition(";")[0].lower() != "application/json":
        raise HTTPException(415, "Expected JSON")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_REQUEST_BYTES:
            raise HTTPException(413, "Request body is too large")
        body.extend(chunk)
    try:
        reference = PhotoReference.model_validate_json(body)
    except ValidationError as error:
        raise HTTPException(422, "Invalid photo reference") from error
    if not ALLOWED_KEYS[route].fullmatch(reference.objectKey):
        raise HTTPException(422, "Invalid photo reference")
    if (
        claims["sub"] != reference.objectKey
        or claims["route"] != route
        or claims["contentType"] != reference.contentType
    ):
        raise HTTPException(403, "Token does not authorize this photo or operation")
    return reference


def process_photo(reference: PhotoReference, route: str, response: Response) -> dict:
    start = monotonic()
    deadline = start + REQUEST_SECONDS
    try:
        data = read_photo(reference.objectKey, reference.contentType, deadline)
    except FileNotFoundError as error:
        raise HTTPException(404, "Photo not found") from error
    except ValueError as error:
        raise HTTPException(422, "Invalid photo object") from error
    fetched = monotonic()
    try:
        image = decode_image(data, reference.contentType)
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        raise HTTPException(422, "Invalid image") from error
    with image:
        loaded_before = len(inference.sessions)
        result = (
            inference.detect(image, deadline)
            if route == "/detect"
            else inference.embed(image, deadline)
        )
    finished = monotonic()
    cold = len(inference.sessions) > loaded_before
    response.headers["Server-Timing"] = (
        f"s3;dur={(fetched - start) * 1000:.1f}, "
        f"inference;dur={(finished - fetched) * 1000:.1f}, "
        f'model_cache;desc="{"cold" if cold else "warm"}"'
    )
    return result


async def infer(request: Request, response: Response, route: str) -> dict:
    try:
        async with asyncio.timeout(5):
            reference = await read_reference(request, route)
    except TimeoutError as error:
        raise HTTPException(408, "Photo reference timed out") from error
    if not available.acquire(blocking=False):
        raise HTTPException(429, "Inference is busy", headers={"Retry-After": "1"})
    try:
        return await run_in_threadpool(process_photo, reference, route, response)
    except (TimeoutError, ConnectTimeoutError, ReadTimeoutError) as error:
        raise HTTPException(504, "Inference timed out") from error
    except HTTPException:
        raise
    except Exception as error:
        logger.error(
            "Inference failed (%s, errno=%s)", type(error).__name__, getattr(error, "errno", None)
        )
        raise HTTPException(503, "Inference unavailable") from error
    finally:
        available.release()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/detect")
async def detect(request: Request, response: Response) -> dict:
    return await infer(request, response, "/detect")


@app.post("/embed")
async def embed(request: Request, response: Response) -> dict:
    return await infer(request, response, "/embed")
