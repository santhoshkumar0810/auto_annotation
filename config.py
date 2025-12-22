
import os
import torch

# Model Configuration
MODEL_NAME = "FastSAM-x.pt"  # FastSAM model
CONFIDENCE_THRESHOLD = 0.7  # Default confidence threshold (Overridden by UI settings)
IOU_THRESHOLD = 0.95  # IoU threshold for NMS

# Auto-detect GPU
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f"Config: Using device {DEVICE}")

# Image Settings
SUPPORTED_IMAGE_FORMATS = ['.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.webp']
MAX_IMAGE_SIZE = 1024  # Resize large images for faster processing

# Annotation Settings
YOLO_FORMAT = True  # Output in YOLO format (class x_center y_center width height)
NORMALIZE_COORDS = True  # Normalize coordinates to 0-1 range

FLASK_HOST = '0.0.0.0'
FLASK_PORT = int(os.environ.get('PORT', 5000))  # Default to 5000
DEBUG_MODE = True

# Paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# Note: Models are loaded relative to CWD or specific paths in sam_annotator.py
