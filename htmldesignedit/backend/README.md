# Backend AI Models

Python backend for professional-grade image segmentation using U²-Net, Meta SAM 2 Tiny, and SAM3 Tracker.

## Setup

### 1. Install Python 3.10+

```bash
python3 --version  # Should be 3.10 or higher
```

### 2. Create Virtual Environment

```bash
cd backend
python3 -m venv venv
source venv/bin/activate  # On Mac/Linux
```

### 3. Install Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

This will install:

- Flask server framework
- PyTorch (for AI models)
- U²-Net dependencies
- Meta SAM 2 Tiny
- SAM3 Tracker dependencies (Transformers + Accelerate)

**Note**: On Mac, PyTorch will automatically use Apple Silicon GPU (MPS) if available.

### 4. Start Server

```bash
python server.py
```

Server will start on `http://localhost:5002`

## API Endpoints

### Health Check

```http
GET /health
```

### Model Status

```http
GET /api/model-status
```

Returns model readiness (`u2net`, `sam2_tiny`, `sam3_tracker`, `sam3_concept`) so UI can pick best fallback.

### U²-Net (Cloud Mode)

```http
POST /api/u2net
Content-Type: application/json

{
  "image": "data:image/png;base64,..."
}
```

### BG Remove Pro (Direct Python, No ComfyUI)

```http
POST /api/bg-remove-pro
Content-Type: application/json

{
  "image": "data:image/png;base64,...",
  "mode": "fast|portrait|fashion",
  "quality": "fast|auto|high",
  "force_refine": false,
  "include_overlay": false
}
```

Response:

```json
{
  "success": true,
  "mask": "data:image/png;base64,...",
  "cutout": "data:image/png;base64,...",
  "meta": {
    "model": "briaai/RMBG-2.0|u2net",
    "base_model": "briaai/RMBG-2.0|u2net",
    "refined": true,
    "refiner_model": "ZhengPeng7/BiRefNet",
    "device": "cuda|mps|cpu",
    "time_ms": 180
  }
}
```

Multipart upload is also supported using `file` form field.

Fail-fast startup behavior:

- `BG_REMOVE_STRICT_STARTUP=true` (default): server exits if BG model fails to load/warm up.
- `BG_REMOVE_STRICT_STARTUP=false`: server continues, but `/api/bg-remove-pro` returns explicit errors until fixed.

Hybrid model pipeline (no ComfyUI):

- Base segmentation order via `BG_REMOVE_BASE_MODEL_IDS` (default: `bria-rmbg,u2net`)
- Optional refiner via `BG_REMOVE_REFINE_MODEL_ID` (default: `ZhengPeng7/BiRefNet`)
- Refiner runs only when needed (edge/hole heuristics) or `quality=high`/`force_refine=true`

Important: `briaai/RMBG-2.0` is a gated Hugging Face model.  
If token/access is missing, backend automatically falls back to `u2net`.

Response:

```json
{
  "success": true,
  "mask": "data:image/png;base64,..."
}
```

### SAM2 Tiny (SAM2 Mode)

```http
POST /api/sam2-tiny
Content-Type: application/json

{
  "image": "data:image/png;base64,..."
  "mode": "subject"
}
```

### SAM3 Tracker (Backend Mode)

```http
POST /api/sam3-tracker
Content-Type: application/json

{
  "image": "data:image/png;base64,...",
  "hintPoint": [420, 315],
  "box": [120, 90, 720, 610],
  "text": "person",
  "detectFirst": true,
  "detectQuery": "person . watch . product . object . logo",
  "conceptAll": true,
  "conceptText": "person",
  "conceptScoreThreshold": 0.28,
  "conceptMaskThreshold": 0.5,
  "conceptMaxInstances": 12,
  "conceptMinWidthPixels": 18,
  "conceptMinHeightPixels": 18
}
```

When `detectFirst=true`, backend runs GroundingDINO to get a stronger prompt box first,
then refines mask with SAM3.
When `conceptAll=true`, backend first tries SAM3 concept segmentation (multi-instance text prompt),
then falls back to detector+tracker path if needed.

### Environment Variables

You can provide tokens in `backend/.env` (auto-loaded on server start):

```bash
HF_TOKEN=hf_xxx
# Optional: local SAM3 files dir (ModelScope mirror or manual download)
SAM3_MODEL_DIR=backend/model_cache/sam3
# Optional: detector model used before SAM for Select Subject
GROUNDING_DINO_MODEL_ID=IDEA-Research/grounding-dino-base
```

Template: `backend/.env.example`

## Models

### U²-Net (~176MB)

- Best for portraits and salient objects
- Speed: 0.5-1 second
- Auto-downloads on first use

### SAM2 Tiny (~150MB)

- Versatile general-purpose segmentation
- Speed: 1-2 seconds
- Loads from Hugging Face

### SAM3 Tracker (~3-4GB, gated)

- Better promptable segmentation quality for difficult subjects
- Supports point/box/text prompts
- Supports detector+segmenter flow (`GroundingDINO -> SAM3`) for stronger "Select Subject"
- Requires Hugging Face access approval for `facebook/sam3`
- Requires auth token in env:

```bash
export HF_TOKEN=hf_xxx
```

#### SAM3 without HF gate (ModelScope local mirror)

You can also run SAM3 from local files (no HF token needed) by placing SAM3 files in:

`backend/model_cache/sam3` (or set `SAM3_MODEL_DIR`)

Minimum expected files:

- `config.json`
- `processor_config.json`
- `model.safetensors`
- tokenizer files (`tokenizer.json`, `tokenizer_config.json`, `special_tokens_map.json`, `merges.txt`, `vocab.json`)

The provided downloader now falls back to ModelScope mirror if HF download fails:

```bash
./venv/bin/python download_models.py
```

Or use official ModelScope CLI directly:

```bash
./venv/bin/python -m pip install modelscope
./venv/bin/python -m modelscope.cli.cli download --model facebook/sam3 model.safetensors --local_dir ./model_cache/sam3
./venv/bin/python -m modelscope.cli.cli download --model facebook/sam3 README.md --local_dir ./model_cache/sam3
```

Python API equivalent:

```python
from modelscope import snapshot_download
model_dir = snapshot_download('facebook/sam3')
```

Git/LFS option:

```bash
git lfs install
git clone https://www.modelscope.cn/facebook/sam3.git
# Skip LFS large blobs:
GIT_LFS_SKIP_SMUDGE=1 git clone https://www.modelscope.cn/facebook/sam3.git
```

## Troubleshooting

### Models not downloading

- Check internet connection
- For SAM3, make sure your HF account is approved and `HF_TOKEN` is set
- Models cache in Hugging Face cache (`~/.cache/huggingface`)

### Slow inference

- CPU mode: 5-10 seconds is normal
- Detector+SAM3 first run can be slower due to model lazy load/download
- Try reducing image size before sending

### Port already in use

Change port in `server.py`:

```python
app.run(host='0.0.0.0', port=5003)  # Use different port
```
