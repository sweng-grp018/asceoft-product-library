# Lensistry ONNX inference

This standalone FastAPI project uses CPU ONNX Runtime for the team's YOLO26n detector and the OpenCLIP ViT-B/32 image encoder. The existing Next.js and Express Vercel project stays independent. Express keeps its user authentication, role checks, SKU matching and history.

## 1. Export the models

Use the locked Python tooling in `services` and run the export from that directory. Only run the exporter on a trusted checkpoint. It exports FP32 inference graphs and leaves `model/best.pt` intact. The detector is exported with dynamic spatial dimensions because the existing PyTorch predictor uses stride-aligned rectangular letterboxing.

```sh
cd services
uv sync --locked --extra dev --python 3.12
uv run --with onnx==1.23.2 python tools/export_onnx.py
```

The first full export fetches the OpenCLIP `openai` weights using the same OpenCLIP configuration as the fallback. Use `--clip-checkpoint` to supply an equivalent local OpenCLIP state dict or safetensors file. Use `--detector-only` to regenerate `best.onnx` independently. The output directory defaults to `services/onnx_service/model`. Export both files for a release and record their SHA-256 hashes. The original `best.pt` used for validation has SHA-256 `c875edcc50427a561e5b65fa5875a73c4fff441fe8c19f60d879f07cf81e0eb1`.

The runtime uses the checkpoint's `0 → object` class, 640 px inference size, confidence strictly above 0.25, IoU 0.50 NMS and up to 100 detections. It crops in original-image coordinates and returns the unchanged 512-dimensional, normalized `openclip-ViT-B-32-openai` embedding. Existing stored vectors can be used with the migrated service. The SKU similarity threshold remains 0.78 in Express.

## 2. Run locally

Use a separate Python 3.12 environment for the inference runtime. From the repository root, install the runtime and local server, then start the service. The command uses the local files by default. Set `AI_MODEL_DIR` to load local files from another directory.

```sh
python -m pip install -r services/onnx_service/requirements.txt uvicorn
python -m uvicorn server:app --app-dir services/onnx_service --host 127.0.0.1 --port 8000
```

Export the `S3_*` settings for the Python server using the same bucket as Express. The filesystem-backed store from `bun run dev:storage` works on loopback. Set an independent random `AI_SERVICE_SECRET` of at least 32 characters in both Express and the inference process. Set `AI_SERVICE_URL=http://127.0.0.1:8000` in Express and restart it. The standalone service reads environment variables from its process. Uvicorn also supports `--env-file` with `python-dotenv` installed.

`GET /health` checks that the process is serving. A successful authenticated `POST /embed` or `POST /detect` confirms that the corresponding model and storage path work. These routes take a JSON object containing `objectKey` and `contentType` with a 60-second Bearer JWT from Express scoped to that key, type and route. The inference service accepts keys under `shelf/`, `reference/` or `search/` according to the operation. It reads from the configured S3 endpoint and bucket. Limits are 10 MiB for saved photos, 3 MiB for search uploads and 20 megapixels decoded.

Browser search uploads use a five-minute S3 PUT with signed length, type and `If-None-Match: *`. Express reconstructs the key from the authenticated user and upload ID. Older callers can still use `POST /products/image-search` with `imageBase64`; Express stages the validated bytes before hosted inference. Shelf and reference uploads keep the existing presign and registration flow.

## 3. Validate parity and integration

From the repository root, run the detector and embedding comparison on representative photos and the team's validation images. Pass the parallel YOLO labels directory to compare production-threshold precision and recall at IoU 0.50. The comparison script exits nonzero if prediction parity falls outside its tolerances.

```sh
PYTHONPATH=services/onnx_service uv run --project services \
  --with-requirements services/onnx_service/requirements.txt \
  python services/tools/validate_onnx.py /path/to/validation/images --labels /path/to/validation/labels
```

For automated checks, install `pytest` and `httpx` alongside the runtime, run `python -m pytest -q tests` from `services/onnx_service`, and run `bun run test:api` from the repository root. The tests cover request authentication and scope, bounded storage reads, response shapes, warm session reuse, busy responses and the Express client.

## 4. Deploy a Vercel preview

1. Upload both ONNX files to an immutable release prefix in the existing private S3 bucket, such as `models/onnx/yolo26n-v1/best.onnx` and `models/onnx/yolo26n-v1/clip-image.onnx`. Use the release publisher's credentials for these writes. Keep the files out of Git and the Vercel upload.
2. Create or link a separate FastAPI project rooted at `services/onnx_service`. Configure the region near the bucket and API. The root Next.js/Express project keeps its existing settings.
3. Set the environment variables in the inference project and deploy a preview from the inference project root with `vercel deploy`.
4. Verify authenticated `/embed` and `/detect` with representative private objects, then point a preview Express deployment at the preview service. Exercise browser search, shelf analysis, reference indexing and the existing stored embeddings. Record latency, memory, bundle size, timeouts and concurrent status counts before production cutover.

From the repository root, the release publisher can stage the files with the AWS CLI configured for the existing bucket.

```sh
sha256sum services/onnx_service/model/best.onnx services/onnx_service/model/clip-image.onnx
for model in best.onnx clip-image.onnx; do
  AWS_REQUEST_CHECKSUM_CALCULATION=when_required aws s3api put-object \
    --endpoint-url "$S3_ENDPOINT" --bucket "$S3_BUCKET" \
    --key "models/onnx/$AI_MODEL_RELEASE/$model" \
    --body "services/onnx_service/model/$model" \
    --content-type application/octet-stream --if-none-match '*'
done
```

| Inference project environment              | Value                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`    | Existing bucket and HTTPS endpoint                                               |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Read-only credential restricted to the photo prefixes and selected model release |
| `S3_SESSION_TOKEN`                         | Session token if the configured credential uses temporary AWS credentials        |
| `AI_MODEL_RELEASE`                         | The release directory name under `models/onnx/`                                  |
| `AI_DETECTOR_SHA256`, `AI_ENCODER_SHA256`  | SHA-256 hashes of the two released ONNX files                                    |
| `AI_SERVICE_SECRET`                        | Independent secret shared with preview Express                                   |
| `AI_CPU_THREADS`                           | Optional ONNX intra-op threads, defaults to one                                  |

Use separate preview and production service secrets. Grant the inference principal `s3:GetObject` on `shelf/*`, `reference/*`, `search/*` and the exact model release objects. Express needs its existing write access plus access to `search/*` to stage and delete temporary photos. Set a short expiration lifecycle rule on `search/` to cover interrupted uploads and expired presigns. Include noncurrent versions if the bucket has versioning. Allow the web origin to PUT with `Content-Type` and `If-None-Match` in S3 CORS. [AWS S3 conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html)

The standard Python bundle allowance is 500 MB uncompressed. The FP32 image encoder is about 352 MB by itself, so the function keeps both models in S3. The worker downloads and verifies each model in memory when its session is first needed, then retains the CPU session across warm requests. In-memory loading leaves room for Vercel's runtime dependencies on the temporary disk. The trade-off is additional cold-start latency, transient memory use and S3 reads. The 120-second Vercel duration covers a 105-second processing budget. Each worker serves one inference at a time and responds with `429` and `Retry-After` when busy. This bounds per-worker memory. Hosted scaling and memory headroom must be measured before switching traffic. [Vercel FastAPI deployment](https://vercel.com/docs/frameworks/backend/fastapi) · [Vercel Functions limits](https://vercel.com/docs/functions/limitations)

When Vercel Authentication protects inference, configure an automation bypass in that project and set its value as `AI_SERVICE_PROTECTION_BYPASS` in Express. Express includes the server-only `x-vercel-protection-bypass` header alongside the object-scoped JWT. Configure branch-specific preview variables before deploying the web preview. The JWT verifier accepts five seconds of clock skew.

## 5. Benchmark

Run the benchmark against a fresh worker using a private shelf object and a matching service secret. The endpoint needs to be reachable from the benchmark machine. Set `VERCEL_AUTOMATION_BYPASS_SECRET` for a protected preview if configured. `Server-Timing` records photo S3 reads, inference, and whether a session was initialized. The external HTTP timer includes the round trip and full response body. Sample the process with `--pid` and `psutil` locally. On Vercel, record platform cold-start and memory metrics separately. Use `--bundle` to report the actual uncompressed `.func` directory size when a build output is available.

```sh
python services/tools/benchmark_onnx.py https://INFERENCE_HOST shelf/PHOTO_UUID \
  --content-type image/jpeg --warm 10 --concurrency 2 4 8
```

Repeat with `--route /embed` and a `reference/PRODUCT_UUID/PHOTO_UUID` object to measure indexing inference. Capture browser submit-to-result times on the preview app as well. This includes the presigned upload, Express, inference and database matching. Compare dense shelf images, sparse shelf images and no-detection inputs. Review both successful latency and rejection rates when choosing capacity.

### Local results

On the 588 labeled SKU-110K validation images, both runtimes produced 58,373 detections and 55,332 true positives. At IoU 0.50 with the production confidence threshold and 100-box cap, both had 94.79% precision and 60.83% recall. All boxes paired within one pixel per coordinate. The maximum detection score difference was 0.00000674. The sampled embeddings from 12 shelf images and four Philippine grocery pack photos all had cosine similarity above 0.9999999. The grocery pack set produced one detection in each runtime. These checks measure detector and embedding parity. SKU accuracy and production capacity require separate evaluation. [SKU-110K dataset](https://github.com/eg4000/SKU110K_CVPR19) · [Validation split mirror](https://huggingface.co/datasets/benjamintli/sku110k)

The local benchmark used Windows, an Intel Core i5-8400, one ONNX intra-op thread, a 1.0 MiB JPEG producing 100 detections, and Lensistry's S3-compatible development server for both the photo and model downloads.

| Metric                                                      | Local result                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| First HTTP request with model downloads                     | 13.47 s                                                                                       |
| Warm inference                                              | 9.68 s p50, 9.77 s p95 over 10 requests                                                       |
| Warm HTTP request including the S3 photo fetch and response | 9.70 s p50, 9.78 s p95                                                                        |
| Warm HTTP request for a single reference embedding          | 0.24 s p50 over 10 requests                                                                   |
| Peak worker process memory                                  | 564.8 MiB working set                                                                         |
| Concurrent requests on one worker                           | One success at each of 2, 4 and 8 simultaneous requests. The remaining requests returned 429. |
| Linux deployment dependency size estimate                   | 357.0 MB uncompressed for Python 3.12 x64 wheels, before Vercel runtime files                 |
| Model artifacts, staged separately                          | 9.7 MB detector and 351.8 MB encoder                                                          |

The dense shelf latency is dominated by embedding up to 100 crops, which preserves the existing matching contract.

### Hosted preview checks on December 3, 2026

The `lensistry-inference` project deployed the migration branch successfully with Python 3.12. Vercel reported a 28.79 MB function artifact and installed the larger dependencies at runtime. Both ONNX artifacts in the private R2 release `models/onnx/yolo26n-07dba91/` were downloaded and verified against their local SHA-256 hashes.

Authenticated requests to the deployed preview returned 512-dimensional reference embeddings and 100 detections for a dense validation shelf photo. The reference request took 7.20 seconds cold and 0.69 seconds warm. The shelf requests took 12.88 seconds with detector initialization and 11.38 seconds warm. These are client HTTP round trips from the development machine. Hosted peak memory and scaling still require measurement.

The web preview is deployed with branch-specific inference configuration. After the bucket administrator added the preview origins and conditional PUT headers to R2 CORS, browser QA passed the direct upload, reference indexing, exact-photo SKU match and a dense 100-detection shelf scan with saved PostgreSQL history. Reference indexing took 13.88 seconds, the browser photo search took 5.43 seconds and shelf analysis took 19.68 seconds in this smoke test. Temporary catalog and shelf fixtures were removed after the checks. The existing R2 credential has object access and returns AccessDenied for bucket CORS configuration. CI is green. Reviewer approval and production cutover remain pending.

A separate local API smoke test exercised Express authentication, presigned S3 upload, reference indexing, SKU matching with both request formats, and analysis history for a one-detection image. A pack-photo search took 276 ms from requesting the presign through the completed match. The local PostgreSQL-compatible fixture disconnected during dense 100-box database matching. The dense benchmark above measures the inference endpoint through S3, with browser and hosted database timings pending.

## 6. Cut over or roll back

After the preview checks pass, deploy the inference release, configure production Express with its stable HTTPS URL and matching secret, and redeploy Express. Recheck real user flows and compare hosted metrics with the preview results.

To return to the previous ONNX model release, restore the previous release name and both hashes together, then redeploy inference. To return to the temporary PyTorch service, restore its URL in Express, remove `AI_SERVICE_SECRET` and redeploy Express. To turn inference off, remove both settings. Existing data and embeddings stay in PostgreSQL and S3 throughout. Retire Cloudflare Tunnel and its settings only after the validated ONNX deployment has handled production traffic successfully. The [fallback instructions](../README.md#connecting-a-deployed-api-via-cloudflare-tunnel) remain available during rollout.
