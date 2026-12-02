"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
} from "react";
import {
  AlertCircle,
  Camera,
  Check,
  LoaderCircle,
  RotateCcw,
  SwitchCamera,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  canUseLiveCamera,
  captureVideoFrameToFile,
  mapCameraError,
  normalizeCapturedFile,
} from "@/lib/camera-capture";
import { describeBytes, IMAGE_MAX_BYTES } from "@/lib/image";

type FacingMode = "environment" | "user";
type CaptureStage = "idle" | "starting" | "live" | "review" | "error";

export type CameraCaptureProps = {
  label?: string;
  confirmLabel?: string;
  title: string;
  description: string;
  maxBytes?: number;
  maxDimension?: number;
  filenamePrefix?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  onCapture: (file: File) => void | Promise<void>;
};

export function CameraCapture({
  label = "Take photo",
  confirmLabel = "Use photo",
  title,
  description,
  maxBytes = IMAGE_MAX_BYTES,
  maxDimension = 1920,
  filenamePrefix = "captured-photo",
  variant = "outline",
  size = "xl",
  className,
  disabled = false,
  onCapture,
}: CameraCaptureProps) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<CaptureStage>("idle");
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const nativeInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const openRef = useRef(open);
  openRef.current = open;

  const stopStream = useCallback(() => {
    requestIdRef.current += 1;
    const active = streamRef.current;
    if (active) {
      for (const track of active.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearPreview = useCallback(() => {
    setCapturedFile(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  }, []);

  const startCamera = useCallback(
    async (targetFacing: FacingMode) => {
      stopStream();
      clearPreview();
      setErrorMessage(null);
      setStage("starting");

      if (!canUseLiveCamera()) {
        setErrorMessage(mapCameraError(new DOMException("Insecure context", "SecurityError")));
        setStage("error");
        return;
      }

      const currentRequest = requestIdRef.current;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch (firstError) {
          const errorName =
            firstError instanceof Error ||
            (typeof firstError === "object" && firstError !== null && "name" in firstError)
              ? String((firstError as { name?: unknown }).name ?? "")
              : "";
          if (errorName === "OverconstrainedError" || errorName === "ConstraintNotSatisfiedError") {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw firstError;
          }
        }

        if (requestIdRef.current !== currentRequest) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        setStage("live");
      } catch (error) {
        if (requestIdRef.current !== currentRequest) return;
        setErrorMessage(mapCameraError(error));
        setStage("error");
      }
    },
    [clearPreview, stopStream],
  );

  // Attach the active MediaStream whenever the live <video> mounts.
  useEffect(() => {
    if (stage !== "live" || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    void video.play().catch(() => {
      // Autoplay with muted+playsInline may still reject in restricted webviews; user can still capture once ready.
    });
  }, [stage]);

  // Release the camera when the tab is hidden or the component unmounts.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden && openRef.current) {
        stopStream();
        setOpen(false);
        setStage("idle");
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function openNativeCamera() {
    stopStream();
    setOpen(false);
    setStage("idle");
    nativeInputRef.current?.click();
  }

  function handleTriggerClick() {
    if (disabled) return;
    if (!canUseLiveCamera()) {
      nativeInputRef.current?.click();
      return;
    }
    setOpen(true);
    void startCamera(facingMode);
  }

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      stopStream();
      clearPreview();
      setErrorMessage(null);
      setStage("idle");
      setBusy(false);
    }
    setOpen(nextOpen);
  }

  async function handleSnap() {
    if (!videoRef.current || busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const file = await captureVideoFrameToFile(videoRef.current, {
        maxBytes,
        maxDimension,
        filenamePrefix,
      });
      stopStream();
      const nextUrl = URL.createObjectURL(file);
      setCapturedFile(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setStage("review");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not capture that frame. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!capturedFile || busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await onCapture(capturedFile);
      handleDialogOpenChange(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "We could not use that photo. Try again.",
      );
      setBusy(false);
    }
  }

  async function handleNativeFileChange(event: ChangeEvent<HTMLInputElement>) {
    const rawFile = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!rawFile) return;

    const normalized = await normalizeCapturedFile(rawFile, {
      maxBytes,
      maxDimension,
      filenamePrefix,
    });
    await onCapture(normalized);
  }

  function handleSwitchCamera() {
    const nextFacing: FacingMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    void startCamera(nextFacing);
  }

  return (
    <>
      <input
        ref={nativeInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={handleNativeFileChange}
      />

      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={disabled}
        onClick={handleTriggerClick}
      >
        <Camera data-icon="inline-start" />
        {label}
      </Button>

      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="max-h-[90dvh] gap-4 overflow-hidden sm:max-w-2xl motion-reduce:animate-none">
          <DialogHeader className="pr-8">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="relative flex aspect-[4/3] max-h-[58dvh] w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-neutral-950">
            {stage === "starting" && (
              <div
                role="status"
                className="flex flex-col items-center gap-3 px-4 text-center text-white"
              >
                <LoaderCircle aria-hidden className="size-8 animate-spin" />
                <p className="text-sm font-medium">Opening camera…</p>
              </div>
            )}

            {stage === "live" && (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Live camera preview"
                  className="h-full w-full object-contain"
                />
                {/* Subtle geometric framing guides inside the viewfinder */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-4 sm:inset-6">
                  <span className="absolute top-0 left-0 size-5 rounded-tl-md border-t-2 border-l-2 border-white/80" />
                  <span className="absolute top-0 right-0 size-5 rounded-tr-md border-t-2 border-r-2 border-white/80" />
                  <span className="absolute bottom-0 left-0 size-5 rounded-bl-md border-b-2 border-l-2 border-white/80" />
                  <span className="absolute right-0 bottom-0 size-5 rounded-br-md border-r-2 border-b-2 border-white/80" />
                </div>
              </>
            )}

            {stage === "review" && previewUrl && (
              <img
                src={previewUrl}
                alt="Captured photo preview"
                className="h-full w-full bg-page object-contain"
              />
            )}

            {stage === "error" && (
              <div
                role="alert"
                className="flex max-w-md flex-col items-center gap-3 px-6 py-8 text-center text-white"
              >
                <AlertCircle aria-hidden className="size-8 text-amber-300" />
                <p className="text-sm leading-relaxed">{errorMessage}</p>
              </div>
            )}
          </div>

          {errorMessage && stage !== "error" && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          )}

          {stage === "review" && capturedFile && (
            <p className="text-xs text-ink-muted">
              Ready as {capturedFile.name} ({describeBytes(capturedFile.size)}).
            </p>
          )}

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {stage === "live" && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={handleSwitchCamera}
                  >
                    <SwitchCamera data-icon="inline-start" />
                    Switch camera
                  </Button>
                  <Button type="button" variant="ghost" disabled={busy} onClick={openNativeCamera}>
                    <Upload data-icon="inline-start" />
                    Use device camera
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="brand"
                  className="w-full sm:w-auto"
                  disabled={busy}
                  onClick={handleSnap}
                >
                  {busy ? (
                    <LoaderCircle data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <Camera data-icon="inline-start" />
                  )}
                  {busy ? "Capturing…" : "Capture photo"}
                </Button>
              </>
            )}

            {stage === "review" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={busy}
                  onClick={() => void startCamera(facingMode)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Retake
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  className="w-full sm:w-auto"
                  disabled={busy}
                  onClick={handleConfirm}
                >
                  {busy ? (
                    <LoaderCircle data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <Check data-icon="inline-start" />
                  )}
                  {busy ? "Saving…" : confirmLabel}
                </Button>
              </>
            )}

            {stage === "error" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => void startCamera(facingMode)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Try again
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  className="w-full sm:w-auto"
                  onClick={openNativeCamera}
                >
                  <Camera data-icon="inline-start" />
                  Open device camera
                </Button>
              </>
            )}

            {stage === "starting" && (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={openNativeCamera}
              >
                <Upload data-icon="inline-start" />
                Use device camera
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
