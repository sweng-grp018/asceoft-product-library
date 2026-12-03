# Standalone AI tooling and fallback

This directory contains the inference and export tools. The regular web deployment and `bun run dev:all` run independently of Python. The local PyTorch fallback can run on its own, and the separate ONNX service uses S3.

The local PyTorch fallback loads the team's YOLO26n checkpoint from `model/best.pt` and uses OpenCLIP embeddings for SKU matching. The separate hosted service runs the same model family on CPU with an authenticated S3 reference protocol. See the [ONNX export and deployment runbook](onnx_service/README.md).

## Optional local prototype

Use Python 3.11–3.13 and uv. From this directory:

```bash
uv sync --extra dev
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

For editor diagnostics, open the repository root and select the Python interpreter in
`services/.venv` after syncing. The workspace defaults to this environment; if an
interpreter was previously selected, choose it again with **Python: Select Interpreter**.

`GET /health` checks the service. `POST /embed` and `POST /detect` accept a JSON `imageBase64` value. OpenCLIP caches its pretrained weights on first inference. SKU matching uses the OpenCLIP embeddings.

To exercise the legacy Express workflows locally, set `AI_SERVICE_URL=http://127.0.0.1:8000` in the root `.env`, unset `AI_SERVICE_SECRET`, and restart the API. The prototype has no service authentication and should stay bound to loopback for local experimentation.

## Connecting a deployed API via Cloudflare Tunnel

If the web app and Express API are deployed (for example on Vercel) and you want AI requests (`/embed` and `/detect`) forwarded to a local machine running this service, expose `http://127.0.0.1:8000` with **Cloudflare Tunnel (`cloudflared`)**.

- **Install `cloudflared` only on the machine that runs the AI service.** Do not add `cloudflared` to the GitHub repository, and never commit tunnel credentials.
- **No codebase changes are required.** The deployed Express API reads `AI_SERVICE_URL` and sends inference requests there.

1. Start the local AI service on that machine (Terminal 1, from `services/`):

   ```bash
   uv sync --extra dev
   uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

2. Start a Quick Tunnel on the same machine (Terminal 2):

   ```bash
   cloudflared tunnel --url http://127.0.0.1:8000
   ```

   Keep both terminals running. Copy the generated `https://<random-name>.trycloudflare.com` URL.

3. In your hosted environment (for example **Vercel → Project Settings → Environment Variables** for the `api` service), set `AI_SERVICE_URL` to that `https://...trycloudflare.com` URL (not `http://127.0.0.1:8000`) and **redeploy**.

Quick Tunnel URLs change every time `cloudflared` restarts, so update `AI_SERVICE_URL` and redeploy whenever you restart the tunnel (or use a Cloudflare Named Tunnel if you have a domain on Cloudflare for a stable URL). Because this prototype has no built-in authentication, only leave the tunnel running while needed or place access controls in front of it.

## Checks

```bash
uv run pytest -q
uv run ruff check .
uv run basedpyright app
```

These tests cover input decoding and bounds, not model accuracy. Training datasets, checkpoints and exported model artifacts belong in the independent training/artifact workflow and must not be committed to the web application.
