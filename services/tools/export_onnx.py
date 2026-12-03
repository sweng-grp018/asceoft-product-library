"""Export the existing detector and the OpenAI CLIP image encoder in FP32."""

import argparse
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory

import onnx
import open_clip
import torch
from ultralytics import YOLO

SERVICES = Path(__file__).resolve().parents[1]


class ImageEncoder(torch.nn.Module):
    def __init__(self, visual):
        super().__init__()
        self.visual = visual

    def forward(self, images):
        return torch.nn.functional.normalize(self.visual(images), dim=-1)


def export_detector(checkpoint: Path, destination: Path):
    # Ultralytics writes next to the source checkpoint. Keep that directory untouched.
    with TemporaryDirectory() as temp:
        source = Path(temp) / "best.pt"
        shutil.copyfile(checkpoint, source)
        model = YOLO(source)
        if model.names != {0: "object"} or model.model.end2end or model.overrides["imgsz"] != 640:
            raise ValueError(
                "Expected the single-class 640 px Lensistry checkpoint with external NMS"
            )
        exported = model.export(
            format="onnx",
            device="cpu",
            imgsz=640,
            dynamic=True,
            simplify=False,
            opset=17,
        )
        onnx.checker.check_model(exported)
        shutil.copyfile(exported, destination)


def export_encoder(checkpoint: Path | None, destination: Path):
    model, _, _ = open_clip.create_model_and_transforms(
        "ViT-B-32", pretrained=str(checkpoint) if checkpoint else "openai", device="cpu"
    )
    encoder = ImageEncoder(model.eval().visual).eval()
    del model
    # The fused PyTorch attention operator has no TorchScript ONNX symbolic.
    torch.backends.mha.set_fastpath_enabled(False)
    with torch.inference_mode():
        torch.onnx.export(
            encoder,
            (torch.zeros(1, 3, 224, 224),),
            str(destination),
            dynamo=False,
            opset_version=17,
            input_names=["images"],
            output_names=["embeddings"],
            dynamic_axes={"images": {0: "batch"}, "embeddings": {0: "batch"}},
        )
    onnx.checker.check_model(str(destination))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, default=SERVICES / "model" / "best.pt")
    parser.add_argument("--clip-checkpoint", type=Path)
    parser.add_argument("--output", type=Path, default=SERVICES / "onnx_service" / "model")
    parser.add_argument("--detector-only", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(2)
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output) as staging:
        detector = Path(staging) / "best.onnx"
        encoder = Path(staging) / "clip-image.onnx"
        export_detector(args.checkpoint, detector)
        if not args.detector_only:
            export_encoder(args.clip_checkpoint, encoder)
            encoder.replace(args.output / encoder.name)
        detector.replace(args.output / detector.name)


if __name__ == "__main__":
    main()
