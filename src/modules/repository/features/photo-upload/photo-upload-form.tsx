"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, LoaderCircle } from "lucide-react";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhotoFileInput } from "@/components/photo-file-input";
import { Button } from "@/components/ui/button";
import { uploadPhoto } from "./upload-photo";
import { validateImageFile } from "@/lib/image";

function photoProblem(file: File) {
  return (
    validateImageFile(file) ?? (file.size ? null : `${file.name} is empty. Choose another photo.`)
  );
}

export function PhotoUploadForm({
  productId,
  onSaved,
}: {
  productId?: string;
  onSaved?: () => void;
}) {
  const FileInput = productId ? PhotoFileInput : Input;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const uploading = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data
      .getAll("image")
      .filter((file): file is File => file instanceof File && Boolean(file.name));
    if (!files.length) return;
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
          await uploadPhoto(file, productId);
          saved += 1;
          onSaved?.();
        } catch {
          failedFiles.push(file);
          failures.push(
            `${productId ? `${file.name}: ` : ""}We could not save that photo. Check that it is a JPG, PNG or WebP under 10 MB, then try again.`,
          );
        }
      }
      if (!failedFiles.length) form.reset();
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
  return (
    <form onSubmit={submit}>
      <FieldGroup className="gap-4">
        <Field data-invalid={errors.length > 0}>
          <FieldLabel htmlFor="upload-photo">Photo</FieldLabel>
          <FileInput
            ref={inputRef}
            id="upload-photo"
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple={Boolean(productId)}
            aria-invalid={errors.length > 0}
            aria-describedby={productId ? "upload-photo-hint" : undefined}
            aria-errormessage={errors.length ? "upload-photo-errors" : undefined}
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
            <FieldDescription id="upload-photo-hint">
              JPG, PNG or WebP up to 10 MB each.
              <span className="block" role="status">
                {selectedFiles.length > 0 &&
                  `${selectedFiles.length} ${selectedFiles.length === 1 ? "photo" : "photos"} selected.`}
              </span>
            </FieldDescription>
          )}
        </Field>
        <FieldError id="upload-photo-errors">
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
        <Button type="submit" variant="brand" size="xl" disabled={pending} className="w-fit">
          {pending ? (
            <LoaderCircle className="animate-spin" data-icon="inline-start" />
          ) : (
            <ImagePlus data-icon="inline-start" />
          )}
          {pending ? (progress.total > 1 ? "Saving photos…" : "Saving photo…") : "Save photo"}
        </Button>
      </FieldGroup>
    </form>
  );
}
