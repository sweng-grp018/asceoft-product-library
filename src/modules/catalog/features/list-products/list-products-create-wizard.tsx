"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { SheetClose } from "@/components/ui/sheet";
import { previewCatalogProductCode } from "../product-management/save-product";
import {
  CreateMetadataStep,
  CreatePhotosStep,
  CreateReviewStep,
} from "./list-products-create-steps";
import { CREATE_STEPS, EMPTY_DRAFT } from "./list-products.data";
import {
  SheetEyebrow,
  SheetPanel,
  SheetPanelBody,
  SheetPanelFooter,
  SheetPanelHeader,
} from "./list-products-sheet-parts";
import { ListProductsStepper } from "./list-products-stepper";
import type { CatalogDraft, CatalogDraftErrors, CreateCatalogProduct } from "./list-products.types";
import { useReferencePhotos } from "./use-reference-photos";

type ListProductsCreateWizardProps = {
  canManageReferenceImages: boolean;
  onCreate: CreateCatalogProduct;
  pending?: boolean;
};

/**
 * Onboarding wizard for a new SKU: metadata, optional reference photos (for managers),
 * and a review step.
 */
export function ListProductsCreateWizard({
  canManageReferenceImages,
  onCreate,
  pending,
}: ListProductsCreateWizardProps) {
  const steps = canManageReferenceImages
    ? CREATE_STEPS
    : CREATE_STEPS.filter((item) => item.key !== "photos");
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<CatalogDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<CatalogDraftErrors>({});
  const [codeRequest, setCodeRequest] = useState(0);
  const [codeResult, setCodeResult] = useState<Awaited<
    ReturnType<typeof previewCatalogProductCode>
  > | null>(null);
  const { photos, rejections, addFiles, removePhoto, isFull } = useReferencePhotos();

  const step = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;
  const preview = codeResult?.preview;

  useEffect(() => {
    let active = true;
    async function loadCode() {
      const result = await previewCatalogProductCode().catch(() => ({
        error: "We could not load a product code.",
      }));
      if (active) setCodeResult(result);
    }
    void loadCode();
    return () => {
      active = false;
    };
  }, [codeRequest]);

  function reloadCode() {
    setCodeResult(null);
    setCodeRequest((current) => current + 1);
  }

  function update<K extends keyof CatalogDraft>(key: K, value: CatalogDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function validate() {
    const next: CatalogDraftErrors = {};

    if (!draft.name.trim()) next.name = "A product name is required.";
    if (!draft.brand.trim()) next.brand = "A brand is required.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function advance() {
    if (stepIndex === 0 && !validate()) return;
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || pending) return;

    if (!isLastStep) {
      advance();
      return;
    }

    if (!validate()) {
      setStepIndex(0);
      return;
    }

    onCreate(draft, canManageReferenceImages ? photos : [], preview.token, reloadCode);
  }

  return (
    <SheetPanel onSubmit={handleSubmit} noValidate>
      <SheetPanelHeader
        eyebrow={<SheetEyebrow>New product</SheetEyebrow>}

        title="Add product"
        description={
          canManageReferenceImages
            ? "Add product details, choose photos, and check before saving."
            : "Add product details and check before saving."
        }
      >
        <ListProductsStepper steps={steps} current={stepIndex} onSelect={setStepIndex} />
      </SheetPanelHeader>

      <SheetPanelBody resetKey={step.key}>
        {codeResult === null ? (
          <p role="status" className="mb-4 text-sm text-ink-muted">
            Generating product code…
          </p>
        ) : codeResult.error ? (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <FieldError>{codeResult.error}</FieldError>
            <Button type="button" variant="outline" size="sm" onClick={reloadCode}>
              Retry
            </Button>
          </div>
        ) : codeRequest > 0 && isLastStep ? (
          <p role="status" className="mb-4 text-sm text-ink-muted">
            Review the new product code before saving.
          </p>
        ) : null}
        {step.key === "metadata" ? (
          <CreateMetadataStep
            draft={draft}
            productCode={preview?.code ?? ""}
            errors={errors}
            onChange={update}
          />
        ) : null}

        {step.key === "photos" && canManageReferenceImages ? (
          <CreatePhotosStep
            photos={photos}
            rejections={rejections}
            isFull={isFull}
            onAddFiles={addFiles}
            onRemovePhoto={removePhoto}
          />
        ) : null}

        {step.key === "review" ? (
          <CreateReviewStep
            draft={draft}
            productCode={preview?.code ?? ""}
            stepNumber={steps.length}
            canManageReferenceImages={canManageReferenceImages}
            photoCount={photos.length}
            onEdit={() => setStepIndex(0)}
          />
        ) : null}
      </SheetPanelBody>

      <SheetPanelFooter note="Your product will be saved to the store">
        <SheetClose asChild>
          <Button type="button" variant="secondary" size="xl">
            Cancel
          </Button>
        </SheetClose>

        {stepIndex > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="xl"
            onClick={() => setStepIndex((current) => Math.max(current - 1, 0))}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Back
          </Button>
        ) : null}

        <Button type="submit" variant="brand" size="xl" disabled={pending || !preview}>
          {isLastStep ? (
            <>
              <CheckIcon data-icon="inline-start" />
              Create product
            </>
          ) : (
            <>
              Continue
              <ArrowRightIcon data-icon="inline-end" />
            </>
          )}
        </Button>
      </SheetPanelFooter>
    </SheetPanel>
  );
}
