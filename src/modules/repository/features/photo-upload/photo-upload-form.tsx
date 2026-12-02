"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, LoaderCircle } from "lucide-react";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { PhotoFileInput } from "@/components/photo-file-input";
import { CameraCapture } from "@/components/camera-capture";
import { Button } from "@/components/ui/button";
import { uploadPhoto } from "./upload-photo";
import { IMAGE_MAX_BYTES, validateImageFile } from "@/lib/image";

function photoProblem(file: File) {
  return (
    validateImageFile(file) ?? (file.size ? null : `${file.name} is empty. Choose another photo.`)
  );
}

export function PhotoUploadForm({
  productId,
  inputId = "upload-photo",
  showCamera = true,
  onSaved,
}: {
  productId?: string;
  inputId?: string;
  showCamera?: boolean;
  onSaved?: (imageId?: string) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const uploading = useRef(false);
  const hintId = `${inputId}-hint`;
  const errorsId = `${inputId}-errors`;

  async function uploadFiles(
    files: File[],
    options?: { capturedAt?: string; resetForm?: () => void },
  ) {
    if (!files.length || uploading.current) return;
    uploading.current = true;
    setPending(true);
    setErrors([]);
    setMessage("");
    const failedFiles: File[] = [];
    const failures: string[] = [];
    let saved = 0;
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length });
        const problem = productId ? photoProblem(file) : null;
        if (problem) {
          failedFiles.push(file);
          failures.push(problem);
          continue;
        }
        try {
          const result = await uploadPhoto(file, productId, { capturedAt: options?.capturedAt });
          saved += 1;
          onSaved?.(result.imageId);
        } catch {
          failedFiles.push(file);
          failures.push(
            `${productId ? `${file.name}: ` : ""}We could not save that photo. Check that it is a JPG, PNG or WebP under 10 MB, then try again.`,
          );
        }
      }
      if (!failedFiles.length) options?.resetForm?.();
      else if (productId && inputRef.current) {
        const remaining = new DataTransfer();
        for (const file of failedFiles) remaining.items.add(file);
        inputRef.current.files = remaining.files;
      }
      setSelectedFiles(failedFiles);
      setErrors(failures);
      if (saved) {
        setMessage(saved === 1 ? "Photo saved." : `${saved} photos saved.`);
        router.refresh();
      }
    } finally {
      uploading.current = false;
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data
      .getAll("image")
      .filter((file): file is File => file instanceof File && Boolean(file.name));
    await uploadFiles(files, { resetForm: () => form.reset() });
  }

  return (
    <form onSubmit={submit}>
      <FieldGroup className="gap-4">
        <Field data-invalid={errors.length > 0}>
          <FieldLabel htmlFor={inputId}>Photo</FieldLabel>
          <PhotoFileInput
            ref={inputRef}
            id={inputId}
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple={Boolean(productId)}
            aria-invalid={errors.length > 0}
            aria-describedby={productId ? hintId : undefined}
            aria-errormessage={errors.length ? errorsId : undefined}
            required
            disabled={pending}
            onChange={(event) => {
              if (!productId) return;
              const files = Array.from(event.currentTarget.files ?? []);
              setSelectedFiles(files);
              setErrors(
                files.map(photoProblem).filter((problem): problem is string => Boolean(problem)),
              );
              setMessage("");
            }}
          />
          {productId && (
            <FieldDescription id={hintId}>
              JPG, PNG or WebP up to 10 MB each.
              <span className="block" role="status">
                {selectedFiles.length > 0 &&
                  `${selectedFiles.length} ${selectedFiles.length === 1 ? "photo" : "photos"} selected.`}
              </span>
            </FieldDescription>
          )}
        </Field>
        <FieldError id={errorsId}>
          {errors.length > 0 && (
            <ul className="flex flex-col gap-1">
              {errors.map((error, index) => (
                <li key={index} className="[overflow-wrap:anywhere]">
                  {error}
                </li>
              ))}
            </ul>
          )}
        </FieldError>
        {pending && progress.total > 1 && (
          <p role="status" className="text-sm text-ink-muted">
            Saving photo {progress.current} of {progress.total}…
          </p>
        )}
        {message && (
          <p role="status" className="text-sm text-status-ready-fg">
            {message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-fit">
            {pending ? (
              <LoaderCircle className="animate-spin" data-icon="inline-start" />
            ) : (
              <ImagePlus data-icon="inline-start" />
            )}
            {pending ? (progress.total > 1 ? "Saving photos…" : "Saving photo…") : "Save photo"}
          </Button>
          {showCamera && (
            <CameraCapture
              label="Take photo"
              confirmLabel="Save photo"
              title={productId ? "Take a product reference photo" : "Take a shelf photo"}
              description={
                productId
                  ? "Snap a clear photo of the product pack on a plain background."
                  : "Point your camera at the shelf and snap a clear photo."
              }
              maxBytes={IMAGE_MAX_BYTES}
              maxDimension={1920}
              filenamePrefix={productId ? "reference-photo" : "shelf-photo"}
              disabled={pending}
              onCapture={(file) =>
                uploadFiles([file], {
                  capturedAt: productId ? undefined : new Date().toISOString(),
                })
              }
            />
          )}
        </div>
      </FieldGroup>
    </form>
  );
}
