import os
from pathlib import Path
from threading import Lock, Timer
from time import monotonic

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

from .image_processing import detector_boxes, detector_input, encoder_input
from .storage import model_file

EMBEDDING_MODEL = "openclip-ViT-B-32-openai"
DETECTOR_MODEL = "yolo26n"
CLIP_BATCH = 4


def create_session(path: Path | bytes) -> ort.InferenceSession:
    cv2.setNumThreads(1)
    options = ort.SessionOptions()
    options.intra_op_num_threads = int(os.getenv("AI_CPU_THREADS", "1"))
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    source = path if isinstance(path, bytes) else str(path)
    return ort.InferenceSession(source, sess_options=options, providers=["CPUExecutionProvider"])


class Inference:
    def __init__(self):
        self.sessions: dict[str, ort.InferenceSession] = {}
        self.lock = Lock()

    def run(self, model: str, tensor: np.ndarray, deadline: float) -> np.ndarray:
        with self.lock:
            if model not in self.sessions:
                with model_file(model, deadline) as path:
                    self.sessions[model] = create_session(path)
            session = self.sessions[model]

        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError("Inference deadline exceeded")
        options = ort.RunOptions()

        def terminate():
            options.terminate = True

        timer = Timer(remaining, terminate)
        timer.daemon = True
        timer.start()
        try:
            return session.run(None, {"images": tensor}, options)[0]
        except Exception as error:
            if options.terminate:
                raise TimeoutError("Inference deadline exceeded") from error
            raise
        finally:
            timer.cancel()

    def boxes(self, image: Image.Image, deadline: float):
        tensor, geometry = detector_input(image)
        return detector_boxes(self.run("best.onnx", tensor, deadline), geometry)

    def embeddings(self, images: list[Image.Image], deadline: float) -> list[list[float]]:
        tensor = np.stack([encoder_input(image) for image in images])
        return self.run("clip-image.onnx", tensor, deadline).tolist()

    def embed(self, image: Image.Image, deadline: float) -> dict:
        return {"embedding": self.embeddings([image], deadline)[0], "model": EMBEDDING_MODEL}

    def detect(self, image: Image.Image, deadline: float) -> dict:
        boxes = self.boxes(image, deadline)
        detections = []
        for start in range(0, len(boxes), CLIP_BATCH):
            batch = boxes[start : start + CLIP_BATCH]
            embeddings = self.embeddings([image.crop(bounds) for bounds, _ in batch], deadline)
            detections.extend(
                {"boundingBox": bounds, "detectorScore": score, "embedding": embedding}
                for (bounds, score), embedding in zip(batch, embeddings, strict=True)
            )
        return {
            "width": image.width,
            "height": image.height,
            "detectorModel": DETECTOR_MODEL,
            "detections": detections,
        }
