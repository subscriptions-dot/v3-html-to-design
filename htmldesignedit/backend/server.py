from flask import Flask, request, jsonify
from flask_cors import CORS
import base64
import io
import os
import sys
import time
from PIL import Image
import numpy as np
import traceback

from config import build_bg_remove_settings
from bg_remove import BgRemoveService
from bg_remove.utils import pil_to_data_url_png


def load_env_file():
    """
    Lightweight .env loader (no external dependency).
    Loads backend/.env first, then project .env for missing keys.
    """
    env_paths = [
        os.path.join(os.path.dirname(__file__), ".env"),
        os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"),
    ]
    loaded = []
    for env_path in env_paths:
        if not os.path.exists(env_path):
            continue
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for raw in f:
                    line = raw.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    key, value = line.split("=", 1)
                    key = key.strip()
                    value = value.strip().strip('"').strip("'")
                    if key and key not in os.environ:
                        os.environ[key] = value
            loaded.append(env_path)
        except Exception as e:
            print(f"Warning: failed to load env file {env_path}: {e}")
    if loaded:
        print("Loaded env files:", ", ".join(loaded))


load_env_file()

app = Flask(__name__)


def parse_csv_env(name, default):
    raw = os.environ.get(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def env_int(name, default, min_value, max_value):
    try:
        value = int(os.environ.get(name, default))
    except (TypeError, ValueError):
        value = default
    return max(min_value, min(max_value, value))


BG_REMOVE_MODEL_PRESETS = {
    "auto": None,
    "default": None,
    "isnet": "isnet-general-use",
    "isnet-general-use": "isnet-general-use",
    "isnet_fp16": "isnet-general-use",
    "isnet_quint8": "isnet-general-use",
    "isnet-anime": "isnet-anime",
    "rmbg-2.0": "bria-rmbg",
    "bria-rmbg": "bria-rmbg",
    "briaai/rmbg-2.0": "bria-rmbg",
    "rmbg-1.4": "briaai/RMBG-1.4",
    "briaai/rmbg-1.4": "briaai/RMBG-1.4",
    "birefnet": "ZhengPeng7/BiRefNet",
    "zhengpeng7/birefnet": "ZhengPeng7/BiRefNet",
    "birefnet-general": "birefnet-general",
    "birefnet-general-lite": "birefnet-general-lite",
    "birefnet-portrait": "birefnet-portrait",
    "birefnet-dis": "birefnet-dis",
    "birefnet-cod": "birefnet-cod",
    "birefnet-hrsod": "birefnet-hrsod",
    "birefnet-massive": "birefnet-massive",
    "inspyrenet": "inspyrenet-base",
    "u2net": "u2net",
    "u2netp": "u2netp",
    "u2net-human": "u2net_human_seg",
    "u2net_human_seg": "u2net_human_seg",
    "silueta": "silueta",
    "sam": "sam",
}


BG_REMOVE_ENGINE_CATALOG = [
    {
        "key": "auto",
        "label": "Auto / Recommended",
        "model_id": None,
        "family": "auto",
        "quality": "balanced",
        "best_for": ["general", "portrait", "product"],
    },
    {
        "key": "rmbg-2.0",
        "label": "RMBG-2.0 Pro",
        "model_id": "bria-rmbg",
        "family": "bria",
        "quality": "high",
        "best_for": ["hair", "product", "details"],
    },
    {
        "key": "rmbg-1.4",
        "label": "BRIA RMBG 1.4",
        "model_id": "briaai/RMBG-1.4",
        "family": "bria",
        "quality": "fast",
        "best_for": ["portrait", "product", "fast-preview"],
    },
    {
        "key": "birefnet",
        "label": "BiRefNet Detail",
        "model_id": "ZhengPeng7/BiRefNet",
        "family": "birefnet",
        "quality": "high",
        "best_for": ["hair", "fashion", "logo", "fine-edges"],
    },
    {
        "key": "u2net",
        "label": "U2Net Classic",
        "model_id": "u2net",
        "family": "u2net",
        "quality": "balanced",
        "best_for": ["compatibility", "general"],
    },
    {
        "key": "birefnet-general-lite",
        "label": "BiRefNet Lite",
        "model_id": "birefnet-general-lite",
        "family": "birefnet",
        "quality": "fast",
        "best_for": ["fast-preview", "general"],
    },
    {
        "key": "birefnet-general",
        "label": "BiRefNet General",
        "model_id": "birefnet-general",
        "family": "birefnet",
        "quality": "high",
        "best_for": ["general", "hair", "details"],
    },
    {
        "key": "birefnet-portrait",
        "label": "BiRefNet Portrait",
        "model_id": "birefnet-portrait",
        "family": "birefnet",
        "quality": "high",
        "best_for": ["portrait", "hair", "people"],
    },
    {
        "key": "birefnet-dis",
        "label": "BiRefNet DIS",
        "model_id": "birefnet-dis",
        "family": "birefnet",
        "quality": "high",
        "best_for": ["product", "object", "details"],
    },
    {
        "key": "birefnet-cod",
        "label": "BiRefNet COD",
        "model_id": "birefnet-cod",
        "family": "birefnet",
        "quality": "specialized",
        "best_for": ["camouflage", "low-contrast"],
    },
    {
        "key": "birefnet-hrsod",
        "label": "BiRefNet HRSOD",
        "model_id": "birefnet-hrsod",
        "family": "birefnet",
        "quality": "high",
        "best_for": ["high-resolution", "editorial"],
    },
    {
        "key": "birefnet-massive",
        "label": "BiRefNet Massive",
        "model_id": "birefnet-massive",
        "family": "birefnet",
        "quality": "ultra",
        "best_for": ["complex-scene", "details"],
    },
    {
        "key": "isnet",
        "label": "ISNet General",
        "model_id": "isnet-general-use",
        "family": "isnet",
        "quality": "balanced",
        "best_for": ["general", "object"],
    },
    {
        "key": "isnet-anime",
        "label": "ISNet Anime",
        "model_id": "isnet-anime",
        "family": "isnet",
        "quality": "specialized",
        "best_for": ["anime", "illustration"],
    },
    {
        "key": "u2netp",
        "label": "U2NetP Fast",
        "model_id": "u2netp",
        "family": "u2net",
        "quality": "fast",
        "best_for": ["fast-preview", "low-memory"],
    },
    {
        "key": "u2net-human",
        "label": "U2Net Human",
        "model_id": "u2net_human_seg",
        "family": "u2net",
        "quality": "balanced",
        "best_for": ["portrait", "people", "human"],
    },
    {
        "key": "silueta",
        "label": "Silueta Lite",
        "model_id": "silueta",
        "family": "lightweight",
        "quality": "fast",
        "best_for": ["fast-preview", "portrait"],
    },
    {
        "key": "inspyrenet",
        "label": "InSPyReNet",
        "model_id": "inspyrenet-base",
        "family": "inspyrenet",
        "quality": "high",
        "best_for": ["soft-edges", "high-resolution"],
    },
    {
        "key": "sam",
        "label": "SAM Center Prompt",
        "model_id": "sam",
        "family": "sam",
        "quality": "specialized",
        "best_for": ["interactive", "object"],
    },
]


def normalize_bg_remove_model(model):
    value = str(model or "auto").strip()
    if not value:
        return None
    key = value.lower()
    if key in BG_REMOVE_MODEL_PRESETS:
        return BG_REMOVE_MODEL_PRESETS[key]
    if "/" in value or key in {"u2net", "sam"}:
        return value
    return None


frontend_origins = parse_csv_env(
    "FRONTEND_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5001,http://127.0.0.1:5001,http://localhost:5000,http://127.0.0.1:5000",
)
app.config["MAX_CONTENT_LENGTH"] = env_int("BACKEND_MAX_UPLOAD_MB", 25, 1, 100) * 1024 * 1024
CORS(app, resources={r"/api/*": {"origins": frontend_origins}, r"/health": {"origins": frontend_origins}})

# Model instances (will be loaded on first use)
u2net_model = None
sam2_model = None
sam3_tracker_model = None
sam3_concept_model = None
grounding_dino_model = None
pro_refiner_model = None
bg_remove_settings = build_bg_remove_settings(os.path.dirname(__file__))
bg_remove_service = None
sam3_error_cooldown_until = 0.0
sam3_error_cooldown_code = None


def get_sam3_local_dir():
    return (
        os.environ.get("SAM3_MODEL_DIR")
        or os.environ.get("MODELSCOPE_SAM3_DIR")
        or os.path.join(os.path.dirname(__file__), "model_cache", "sam3")
    )


def is_sam3_local_ready():
    model_dir = get_sam3_local_dir()
    if not model_dir or not os.path.isdir(model_dir):
        return False
    config_path = os.path.join(model_dir, "config.json")
    safetensors_path = os.path.join(model_dir, "model.safetensors")
    pt_path = os.path.join(model_dir, "sam3.pt")
    processor_config_path = os.path.join(model_dir, "processor_config.json")
    return (
        os.path.isfile(config_path)
        and os.path.isfile(processor_config_path)
        and (
        os.path.isfile(safetensors_path) or os.path.isfile(pt_path)
        )
    )


def get_sam3_required_files():
    return [
        "config.json",
        "processor_config.json",
        "tokenizer.json",
        "tokenizer_config.json",
        "special_tokens_map.json",
        "merges.txt",
        "vocab.json",
        "model.safetensors",
    ]


def get_sam3_local_missing_files():
    model_dir = get_sam3_local_dir()
    if not model_dir or not os.path.isdir(model_dir):
        return get_sam3_required_files()
    missing = []
    for name in get_sam3_required_files():
        path = os.path.join(model_dir, name)
        if not os.path.isfile(path) or os.path.getsize(path) <= 0:
            missing.append(name)
    return missing


def get_bg_remove_service(force_reload: bool = False):
    global bg_remove_service
    if force_reload:
        bg_remove_service = None
    if bg_remove_service is None:
        service = BgRemoveService(bg_remove_settings)
        service.load()
        bg_remove_service = service
    return bg_remove_service


def get_model_status_payload():
    sam3_token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or os.environ.get("HUGGINGFACE_TOKEN")
    )
    sam3_loaded = (
        sam3_tracker_model is not None
        and getattr(sam3_tracker_model, "model", None) is not None
    )
    sam3_concept_loaded = (
        sam3_concept_model is not None
        and getattr(sam3_concept_model, "model", None) is not None
    )
    sam3_local_ready = is_sam3_local_ready()
    sam3_local_missing = get_sam3_local_missing_files()
    grounding_loaded = (
        grounding_dino_model is not None
        and getattr(grounding_dino_model, "model", None) is not None
    )
    pro_refiner_loaded = (
        pro_refiner_model is not None
        and getattr(pro_refiner_model, "model", None) is not None
    )
    pro_refiner_model_id = getattr(pro_refiner_model, "model_id", None)
    pro_refiner_last_error = getattr(pro_refiner_model, "last_error", None)
    pro_refiner_candidates = (
        getattr(pro_refiner_model, "candidate_model_ids", None)
        or [
            model_id.strip()
            for model_id in os.environ.get(
                "PRO_REFINER_MODEL_IDS",
                "briaai/RMBG-1.4,ZhengPeng7/BiRefNet",
            ).split(",")
            if model_id.strip()
        ]
    )
    bg_loaded = bg_remove_service is not None and getattr(bg_remove_service, "started", False)
    bg_model = (
        getattr(getattr(bg_remove_service, "model", None), "model_id", None)
        if bg_remove_service is not None
        else None
    )
    bg_device = (
        getattr(getattr(bg_remove_service, "model", None), "device", None)
        if bg_remove_service is not None
        else None
    )
    bg_last_error = (
        getattr(getattr(bg_remove_service, "model", None), "last_error", None)
        if bg_remove_service is not None
        else None
    )

    return {
        "u2net": {
            "enabled": True,
            "loaded": u2net_model is not None,
            "available": True,
        },
        "sam2_tiny": {
            "enabled": True,
            "loaded": sam2_model is not None,
            "device": getattr(sam2_model, "device", None),
            "available": True,
        },
        "sam3_tracker": {
            "enabled": True,
            "loaded": sam3_loaded,
            "requires_gated_access": True,
            "token_present": bool(sam3_token),
            "local_dir": get_sam3_local_dir(),
            "local_ready": sam3_local_ready,
            "local_missing_files": sam3_local_missing,
            "available": sam3_local_ready or bool(sam3_token) or sam3_loaded,
            # Backward-compat: keep "ready" as legacy field.
            "ready": sam3_local_ready or bool(sam3_token) or sam3_loaded,
        },
        "sam3_concept": {
            "enabled": True,
            "loaded": sam3_concept_loaded,
            "available": sam3_local_ready or bool(sam3_token) or sam3_concept_loaded,
        },
        "grounding_dino": {
            "enabled": True,
            "loaded": grounding_loaded,
            "available": True,
            "model_id": os.environ.get(
                "GROUNDING_DINO_MODEL_ID",
                "IDEA-Research/grounding-dino-base",
            ),
        },
        "pro_refiner": {
            "enabled": True,
            "loaded": pro_refiner_loaded,
            "available": True,
            "model_id": pro_refiner_model_id,
            "candidate_models": pro_refiner_candidates,
            "last_error": pro_refiner_last_error,
        },
            "bg_remove_pro": {
                "enabled": True,
                "loaded": bg_loaded,
                "available": True,
                "model_id": bg_model,
            "device": bg_device,
            "modes": ["fast", "portrait", "fashion"],
                "quality_modes": ["fast", "auto", "high"],
                "engines": BG_REMOVE_ENGINE_CATALOG,
                "base_candidates": list(bg_remove_settings.base_model_ids),
                "refine_model": bg_remove_settings.refine_model_id,
            "refine_enabled": bg_remove_settings.refine_enabled,
            "strict_startup": bg_remove_settings.strict_startup,
            "last_error": bg_last_error,
        },
    }

def decode_base64_image(base64_string):
    """Convert base64 string to PIL Image"""
    try:
        # Remove data URL prefix if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        image_data = base64.b64decode(base64_string)
        image = Image.open(io.BytesIO(image_data))
        return image
    except Exception as e:
        print(f"Error decoding image: {e}")
        return None


def clamp_float(value, min_value, max_value, default):
    try:
        val = float(value)
    except (TypeError, ValueError):
        return float(default)
    if val < min_value:
        return float(min_value)
    if val > max_value:
        return float(max_value)
    return float(val)

def encode_image_to_base64(image):
    """Convert PIL Image to base64 string"""
    try:
        buffered = io.BytesIO()
        image.save(buffered, format="PNG")
        img_str = base64.b64encode(buffered.getvalue()).decode()
        return f"data:image/png;base64,{img_str}"
    except Exception as e:
        print(f"Error encoding image: {e}")
        return None


@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'ok',
        'message': 'Backend server is running',
        'models': get_model_status_payload(),
    })


@app.route('/api/log-error', methods=['POST'])
def log_error():
    """Log frontend errors to a file for debugging."""
    try:
        data = request.json
        if not data:
            return jsonify({'success': False, 'error': 'No data provided'}), 400
        
        error_msg = data.get('error', 'Unknown Error')
        stack = data.get('stack', '')
        userAgent = data.get('userAgent', '')
        timestamp = time.strftime('%Y-%m-%d %H:%M:%S', time.localtime())
        
        log_entry = f"[{timestamp}]\nERROR: {error_msg}\nAGENT: {userAgent}\nSTACK:\n{stack}\n{'-'*50}\n"
        
        log_file_path = os.path.join(os.path.dirname(__file__), "error_logs.txt")
        with open(log_file_path, "a", encoding="utf-8") as f:
            f.write(log_entry)
            
        return jsonify({'success': True})
    except Exception as e:
        print(f"Failed to log error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/model-status', methods=['GET'])
def model_status():
    """Expose backend model readiness for frontend UI/fallback decisions."""
    return jsonify({
        'success': True,
        'models': get_model_status_payload(),
    })

@app.route('/api/u2net', methods=['POST'])
def process_u2net():
    """
    U²-Net inference endpoint (Cloud mode)
    Input: { image: base64_string }
    Output: { mask: base64_string, success: bool }
    """
    global u2net_model
    
    try:
        data = request.json
        if not data or 'image' not in data:
            return jsonify({'success': False, 'error': 'No image provided'}), 400
        
        # Decode input image
        input_image = decode_base64_image(data['image'])
        if input_image is None:
            return jsonify({'success': False, 'error': 'Invalid image data'}), 400
        
        # Load model on first use
        if u2net_model is None:
            from models.u2net import U2NetModel
            print("Loading U²-Net model...")
            u2net_model = U2NetModel()
            print("U²-Net model loaded!")
        
        # Run inference
        mask = u2net_model.predict(input_image)
        
        # Encode mask to base64
        mask_base64 = encode_image_to_base64(mask)
        
        return jsonify({
            'success': True,
            'mask': mask_base64
        })
    
    except Exception as e:
        print(f"Error in U²-Net processing: {e}")
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/bg-remove-pro', methods=['POST'])
def process_bg_remove_pro():
    """
    Production background removal without ComfyUI.
    Supports JSON base64 and multipart uploads.

    Request JSON:
      {
        image: "data:image/png;base64,...",
        mode?: "fast"|"portrait"|"fashion",
        quality?: "fast"|"auto"|"high",
        force_refine?: bool,
        include_overlay?: bool
      }

    Request multipart:
      file=<image>
      mode=<fast|portrait|fashion>
      quality=<fast|auto|high>
      force_refine=<true|false>
      include_overlay=<true|false>
    """
    try:
        payload = request.get_json(silent=True) or {}
        include_overlay = str(payload.get("include_overlay", "false")).lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        force_refine = str(payload.get("force_refine", "false")).lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        quality = str(payload.get("quality", "auto")).strip().lower() or "auto"
        requested_model = normalize_bg_remove_model(payload.get("model"))

        # multipart/form-data support
        if request.files and "file" in request.files:
            file_obj = request.files["file"]
            input_image = Image.open(file_obj.stream).convert("RGB")
            mode = request.form.get("mode") or payload.get("mode")
            quality = str(request.form.get("quality") or quality).strip().lower() or "auto"
            requested_model = normalize_bg_remove_model(
                request.form.get("model") or payload.get("model")
            )
            if "force_refine" in request.form:
                force_refine = str(request.form.get("force_refine")).lower() in {
                    "1",
                    "true",
                    "yes",
                    "on",
                }
            if "include_overlay" in request.form:
                include_overlay = str(request.form.get("include_overlay")).lower() in {
                    "1",
                    "true",
                    "yes",
                    "on",
                }
            for option_name in (
                "sensitivity",
                "resolution",
                "refine_radius",
                "mask_blur",
                "mask_contrast",
                "mask_feather",
                "mask_offset",
                "refine_foreground",
                "invert_output",
            ):
                if option_name in request.form:
                    payload[option_name] = request.form.get(option_name)
        else:
            base64_image = payload.get("image")
            if not base64_image:
                return jsonify({'success': False, 'error': 'No image provided'}), 400
            input_image = decode_base64_image(base64_image)
            if input_image is None:
                return jsonify({'success': False, 'error': 'Invalid image data'}), 400
            input_image = input_image.convert("RGB")
            mode = payload.get("mode") or payload.get("preset")

        service = get_bg_remove_service()
        print(f"[BG Remove Pro] Request: model={requested_model}, quality={quality}, mode={mode}")
        result = service.process(
            input_image,
            mode=mode,
            quality=quality,
            model_id=requested_model,
            force_refine=force_refine,
            return_overlay=include_overlay,
            sensitivity=clamp_float(payload.get("sensitivity"), 0.0, 1.0, 0.45),
            resolution=int(payload.get("resolution", 1024)),
            refine_radius=int(payload.get("refine_radius", 5)),
            mask_blur=int(payload.get("mask_blur", 0)),
            mask_contrast=clamp_float(payload.get("mask_contrast"), -1.0, 1.0, 0.0),
            mask_feather=int(payload.get("mask_feather", 0)),
            mask_offset=int(payload.get("mask_offset", 0)),
            refine_foreground=str(payload.get("refine_foreground", "false")).lower() == "true",
            invert_output=str(payload.get("invert_output", "false")).lower() == "true",
        )

        response = {
            'success': True,
            'mask': pil_to_data_url_png(result['mask_image']),
            'cutout': pil_to_data_url_png(result['cutout_image']),
            'edge': pil_to_data_url_png(result['edge_image']),
            'meta': result.get('meta', {}),
        }
        if result.get('overlay_image') is not None:
            response['overlay'] = pil_to_data_url_png(result['overlay_image'])
        return jsonify(response)

    except ValueError as ve:
        return jsonify({'success': False, 'error': str(ve), 'code': 'INPUT_INVALID'}), 400
    except RuntimeError as re:
        # Model/service errors are surfaced explicitly, no silent fallback.
        print(f"BG Remove runtime error: {re}")
        return jsonify({'success': False, 'error': str(re), 'code': 'BG_REMOVE_MODEL_ERROR'}), 503
    except Exception as e:
        print(f"Error in BG Remove Pro processing: {e}")
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e), 'code': 'BG_REMOVE_PRO_ERROR'}), 500

@app.route('/api/sam2-tiny', methods=['POST'])
def process_sam2_tiny():
    """
    Meta SAM2 Tiny inference endpoint (SAM2 mode)
    Input: { image: base64_string, mode: "subject"|"people" }
    Output: { mask: base64_string, success: bool }
    """
    global sam2_model
    
    try:
        data = request.json
        if not data or 'image' not in data:
            return jsonify({'success': False, 'error': 'No image provided'}), 400
        
        # Decode input image
        input_image = decode_base64_image(data['image'])
        if input_image is None:
            return jsonify({'success': False, 'error': 'Invalid image data'}), 400
        
        mode = data.get('mode', 'subject')
        hint_point = data.get('hintPoint', None)
        box = data.get('box', None)
        
        # Load model on first use
        if sam2_model is None:
            try:
                from models.sam2_tiny import SAM2TinyModel
                print("Loading SAM2 Tiny model...")
                sam2_model = SAM2TinyModel()
                print("SAM2 Tiny model loaded!")
            except ImportError:
                print("SAM2 library not found. Ignoring.")
                return jsonify({'success': False, 'error': 'SAM2 library not installed on server'}), 503
            except Exception as e:
                print(f"Error loading SAM2 model: {e}")
                return jsonify({'success': False, 'error': f'Failed to load SAM2 model: {str(e)}'}), 500
        
        # Run inference
        mask = sam2_model.predict(
            input_image,
            mode=mode,
            hint_point=hint_point,
            box=box,
        )
        
        # Encode mask to base64
        mask_base64 = encode_image_to_base64(mask)
        
        return jsonify({
            'success': True,
            'mask': mask_base64
        })
    
    except Exception as e:
        print(f"Error in SAM2 processing: {e}")
        traceback.print_exc()
        msg = str(e)
        code = 'SAM2_RUNTIME_ERROR'
        status = 500
        if 'Torch not compiled with CUDA enabled' in msg:
            code = 'SAM2_DEVICE_CONFIG_ERROR'
            status = 503
        return jsonify({'success': False, 'error': msg, 'code': code}), status

@app.route('/api/sam3-tracker', methods=['POST'])
def process_sam3_tracker():
    """
    SAM3 Tracker image segmentation endpoint.
    Input: { image: base64_string, hintPoint?: [x,y], box?: [x1,y1,x2,y2], text?: string }
    Output: { mask: base64_string, success: bool }
    """
    global sam3_tracker_model
    global sam3_concept_model
    global grounding_dino_model
    global pro_refiner_model
    global sam3_error_cooldown_until
    global sam3_error_cooldown_code

    try:
        data = request.json
        if not data or 'image' not in data:
            return jsonify({'success': False, 'error': 'No image provided'}), 400

        input_image = decode_base64_image(data['image'])
        if input_image is None:
            return jsonify({'success': False, 'error': 'Invalid image data'}), 400

        hint_point = data.get('hintPoint', None)
        box = data.get('box', None)
        text = data.get('text', None)
        detect_first = bool(data.get('detectFirst', False))
        detect_query = data.get('detectQuery', None)
        detect_roi_box = data.get('detectRoiBox', box)
        concept_all = bool(data.get('conceptAll', False))
        concept_text = data.get('conceptText', detect_query)
        pro_refine = bool(data.get('proRefine', False))
        pro_preset = str(data.get('proPreset', 'portrait')).lower()
        if pro_preset not in ('portrait', 'product'):
            pro_preset = 'portrait'
        edge_decontam_strength = clamp_float(
            data.get('edgeDecontamStrength'),
            0.0,
            1.0,
            0.55 if pro_preset == 'portrait' else 0.75,
        )
        concept_score_threshold = clamp_float(
            data.get('conceptScoreThreshold'),
            0.05,
            0.95,
            0.26,
        )
        concept_mask_threshold = clamp_float(
            data.get('conceptMaskThreshold'),
            0.05,
            0.95,
            0.5,
        )
        try:
            concept_min_width_pixels = int(data.get('conceptMinWidthPixels', 0))
        except (TypeError, ValueError):
            concept_min_width_pixels = 0
        try:
            concept_min_height_pixels = int(data.get('conceptMinHeightPixels', 0))
        except (TypeError, ValueError):
            concept_min_height_pixels = 0
        concept_min_width_pixels = max(0, min(2048, concept_min_width_pixels))
        concept_min_height_pixels = max(0, min(2048, concept_min_height_pixels))
        try:
            concept_max_instances = int(data.get('conceptMaxInstances', 10))
        except (TypeError, ValueError):
            concept_max_instances = 10
        concept_max_instances = max(1, min(24, concept_max_instances))
        detect_box_threshold = clamp_float(
            data.get('detectBoxThreshold'),
            0.05,
            0.9,
            0.22,
        )
        detect_text_threshold = clamp_float(
            data.get('detectTextThreshold'),
            0.05,
            0.9,
            0.20,
        )
        mask_threshold = clamp_float(
            data.get('maskThreshold'),
            -0.5,
            0.8,
            0.0,
        )
        detection = None
        concept_meta = None
        pro_meta = None

        def maybe_apply_pro_refine(mask_image):
            nonlocal pro_meta
            global pro_refiner_model
            if not pro_refine:
                return mask_image
            try:
                if pro_refiner_model is None:
                    from models.pro_mask_refiner import ProMaskRefiner
                    print("Loading Pro mask refiner (BRIA/BiRefNet candidates)...")
                    # Keep lazy init: heavy model should load only when requested.
                    pro_refiner_model = ProMaskRefiner()
                refined_mask, ref_meta = pro_refiner_model.refine(
                    input_image,
                    mask_image,
                    preset=pro_preset,
                    hint_point=hint_point,
                    roi_box=box or detect_roi_box,
                    edge_decontam_strength=edge_decontam_strength,
                )
                pro_meta = ref_meta
                return refined_mask
            except Exception as pe:
                print(f"Pro refine skipped: {pe}")
                pro_meta = {'preset': pro_preset, 'used_refiner': False, 'error': str(pe)}
                return mask_image

        if (
            sam3_error_cooldown_code == 'SAM3_GATED'
            and time.time() < sam3_error_cooldown_until
        ):
            return jsonify({
                'success': False,
                'error': 'SAM3 is gated. Approve access on Hugging Face and set HF_TOKEN.',
                'code': 'SAM3_GATED',
            }), 503

        if sam3_tracker_model is None:
            try:
                from models.sam3_tracker import SAM3TrackerSegmenter
                print("Loading SAM3 Tracker model...")
                sam3_tracker_model = SAM3TrackerSegmenter()
                print("SAM3 Tracker loader initialized!")
            except ImportError as ie:
                print(f"SAM3 dependencies missing: {ie}")
                return jsonify({
                    'success': False,
                    'error': 'SAM3 dependencies not installed on server',
                    'code': 'SAM3_DEPS_MISSING',
                }), 503
            except Exception as e:
                print(f"Error loading SAM3 model: {e}")
                msg = str(e)
                code = 'SAM3_LOAD_ERROR'
                status = 500
                if 'gated' in msg.lower() or 'HF_TOKEN' in msg or '401' in msg or '403' in msg:
                    code = 'SAM3_GATED'
                    status = 503
                    sam3_error_cooldown_code = 'SAM3_GATED'
                    sam3_error_cooldown_until = time.time() + 60.0
                return jsonify({
                    'success': False,
                    'error': f'Failed to load SAM3 model: {msg}',
                    'code': code,
                }), status

        if concept_all and concept_text:
            try:
                if sam3_concept_model is None:
                    from models.sam3_concept import SAM3ConceptSegmenter
                    print("Loading SAM3 Concept model...")
                    sam3_concept_model = SAM3ConceptSegmenter()
                    print("SAM3 Concept model initialized!")

                concept_mask, concept_meta = sam3_concept_model.predict_union(
                    input_image,
                    text=concept_text,
                    hint_point=hint_point,
                    roi_box=detect_roi_box,
                    score_threshold=concept_score_threshold,
                    mask_threshold=concept_mask_threshold,
                    max_instances=concept_max_instances,
                    min_width_pixels=concept_min_width_pixels,
                    min_height_pixels=concept_min_height_pixels,
                )
                if concept_mask is not None:
                    concept_mask = maybe_apply_pro_refine(concept_mask)
                    mask_base64 = encode_image_to_base64(concept_mask)
                    return jsonify({
                        'success': True,
                        'mask': mask_base64,
                        'meta': {
                            'pipeline': 'sam3_concept',
                            'concept': concept_meta,
                            'detector_used': False,
                            'detected': None,
                            'pro': pro_meta,
                            'hintPoint': hint_point,
                            'box': detect_roi_box,
                            'thresholds': {
                                'concept_score': concept_score_threshold,
                                'concept_mask': concept_mask_threshold,
                                'concept_min_width_pixels': concept_min_width_pixels,
                                'concept_min_height_pixels': concept_min_height_pixels,
                                'edge_decontam_strength': edge_decontam_strength,
                            },
                        }
                    })
            except ImportError as ie:
                print(f"SAM3 Concept deps missing, fallback to tracker: {ie}")
            except Exception as ce:
                print(f"SAM3 Concept failed, fallback to tracker: {ce}")

        if detect_first:
            try:
                if grounding_dino_model is None:
                    from models.grounding_dino_detector import GroundingDinoDetector
                    print("Loading GroundingDINO detector...")
                    grounding_dino_model = GroundingDinoDetector()
                    print("GroundingDINO detector initialized!")

                detection = grounding_dino_model.detect_best_box(
                    input_image,
                    text_query=detect_query,
                    hint_point=hint_point,
                    roi_box=detect_roi_box,
                    box_threshold=detect_box_threshold,
                    text_threshold=detect_text_threshold,
                )
                if detection and detection.get("box"):
                    box = detection["box"]
                    if not hint_point:
                        x1, y1, x2, y2 = box
                        hint_point = [int((x1 + x2) / 2), int((y1 + y2) / 2)]
            except ImportError as ie:
                print(f"GroundingDINO deps missing, continuing without detector: {ie}")
            except Exception as de:
                print(f"GroundingDINO detect failed, continuing without detector: {de}")

        mask = sam3_tracker_model.predict(
            input_image,
            hint_point=hint_point,
            box=box,
            text=text,
            mask_threshold=mask_threshold,
        )
        mask = maybe_apply_pro_refine(mask)
        mask_base64 = encode_image_to_base64(mask)

        return jsonify({
            'success': True,
            'mask': mask_base64,
            'meta': {
                'pipeline': 'sam3_tracker',
                'detector_used': detect_first,
                'detected': detection,
                'concept': concept_meta,
                'pro': pro_meta,
                'hintPoint': hint_point,
                'box': box,
                'thresholds': {
                    'box': detect_box_threshold,
                    'text': detect_text_threshold,
                    'mask': mask_threshold,
                    'concept_score': concept_score_threshold,
                    'concept_mask': concept_mask_threshold,
                    'concept_min_width_pixels': concept_min_width_pixels,
                    'concept_min_height_pixels': concept_min_height_pixels,
                    'edge_decontam_strength': edge_decontam_strength,
                },
            }
        })

    except Exception as e:
        print(f"Error in SAM3 processing: {e}")
        msg = str(e)
        code = 'SAM3_RUNTIME_ERROR'
        status = 500
        if 'gated' in msg.lower() or 'HF_TOKEN' in msg or '401' in msg or '403' in msg:
            code = 'SAM3_GATED'
            status = 503
            sam3_error_cooldown_code = 'SAM3_GATED'
            sam3_error_cooldown_until = time.time() + 60.0
        elif 'Transformers with SAM3 classes not available' in msg:
            code = 'SAM3_DEPS_MISSING'
            status = 503
        if code != 'SAM3_GATED':
            traceback.print_exc()
        return jsonify({'success': False, 'error': msg, 'code': code}), status

if __name__ == '__main__':
    print("=" * 50)
    print("AI Backend Server Starting...")
    print("Python version:", sys.version.split()[0])
    print("U²-Net (Cloud mode) - ✓ ENABLED")
    print("SAM2 Tiny (Meta AI) - ✓ ENABLED")
    print("SAM3 Tracker (Meta AI, gated) - ✓ ENABLED IF ACCESS GRANTED")
    print("SAM3 Concept (text multi-instance) - ✓ ENABLED IF ACCESS GRANTED")
    print("GroundingDINO Detector - ✓ ENABLED (for Select Subject pipeline)")
    print("Pro Refiner (BRIA/BiRefNet optional) - ✓ ENABLED (lazy load)")
    print("BG Remove Pro (Direct Python) - ✓ ENABLED")
    print("BG Remove base candidates:", ", ".join(bg_remove_settings.base_model_ids))
    print("BG Remove refiner:", bg_remove_settings.refine_model_id)
    hf_token_present = bool(
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or os.environ.get("HUGGINGFACE_TOKEN")
    )
    print(f"HF token present: {'YES' if hf_token_present else 'NO'}")
    print(
        "BG Remove startup mode:",
        "STRICT" if bg_remove_settings.strict_startup else "SOFT",
    )
    print("Port: 5008")
    print("=" * 50)

    try:
        service = get_bg_remove_service()
        print(
            f"BG Remove ready: model={service.model.model_id} device={service.model.device}"
        )
    except Exception as e:
        print(f"BG Remove startup failed: {e}")
        if bg_remove_settings.strict_startup:
            raise
        print("Continuing because BG_REMOVE_STRICT_STARTUP is disabled.")

    debug_enabled = str(os.environ.get("BACKEND_DEBUG", "0")).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    app.run(host='0.0.0.0', port=5008, debug=debug_enabled, use_reloader=False)
