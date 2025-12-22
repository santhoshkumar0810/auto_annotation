"""
Utility functions for image processing and YOLO format conversion
"""

import os
import cv2
import numpy as np
from typing import List, Tuple, Dict

def get_image_files(directory: str, extensions: List[str]) -> List[str]:
    """Get all image files from a directory"""
    image_files = []
    for root, dirs, files in os.walk(directory):
        for file in files:
            if any(file.lower().endswith(ext) for ext in extensions):
                image_files.append(os.path.join(root, file))
    return sorted(image_files)

def mask_to_bbox(mask: np.ndarray) -> Tuple[int, int, int, int]:
    """Convert binary mask to bounding box (x_min, y_min, x_max, y_max)"""
    rows = np.any(mask, axis=1)
    cols = np.any(mask, axis=0)
    
    if not rows.any() or not cols.any():
        return None
    
    rmin, rmax = np.where(rows)[0][[0, -1]]
    cmin, cmax = np.where(cols)[0][[0, -1]]
    
    return int(cmin), int(rmin), int(cmax), int(rmax)

def bbox_to_yolo(bbox: Tuple[int, int, int, int], img_width: int, img_height: int) -> Tuple[float, float, float, float]:
    """Convert bounding box to YOLO format (normalized x_center, y_center, width, height)"""
    x_min, y_min, x_max, y_max = bbox
    
    # Calculate center and dimensions
    x_center = (x_min + x_max) / 2.0
    y_center = (y_min + y_max) / 2.0
    width = x_max - x_min
    height = y_max - y_min
    
    # Normalize to 0-1 range
    x_center /= img_width
    y_center /= img_height
    width /= img_width
    height /= img_height
    
    return x_center, y_center, width, height

def yolo_to_bbox(yolo_coords: Tuple[float, float, float, float], img_width: int, img_height: int) -> Tuple[int, int, int, int]:
    """Convert YOLO format to bounding box (x_min, y_min, x_max, y_max)"""
    x_center, y_center, width, height = yolo_coords
    
    # Denormalize
    x_center *= img_width
    y_center *= img_height
    width *= img_width
    height *= img_height
    
    # Calculate corners
    x_min = int(x_center - width / 2)
    y_min = int(y_center - height / 2)
    x_max = int(x_center + width / 2)
    y_max = int(y_center + height / 2)
    
    return x_min, y_min, x_max, y_max

def save_yolo_annotation(filepath: str, annotations: List[Dict], img_width: int, img_height: int):
    """Save annotations in YOLO format (with optional confidence as 6th field)"""
    with open(filepath, 'w') as f:
        for ann in annotations:
            class_id = ann['class_id']
            bbox = ann['bbox']  # (x_min, y_min, x_max, y_max)
            yolo_coords = bbox_to_yolo(bbox, img_width, img_height)
            # Include confidence if available (non-standard YOLO extension)
            confidence = ann.get('confidence', 1.0)
            f.write(f"{class_id} {yolo_coords[0]:.6f} {yolo_coords[1]:.6f} {yolo_coords[2]:.6f} {yolo_coords[3]:.6f} {confidence:.6f}\n")

def load_yolo_annotation(filepath: str, img_width: int, img_height: int) -> List[Dict]:
    """Load annotations from YOLO format file (supports optional confidence as 6th field)"""
    annotations = []
    if not os.path.exists(filepath):
        return annotations
    
    with open(filepath, 'r') as f:
        for line in f:
            parts = line.strip().split()
            if len(parts) >= 5:
                class_id = int(parts[0])
                yolo_coords = tuple(map(float, parts[1:5]))
                bbox = yolo_to_bbox(yolo_coords, img_width, img_height)
                # Load confidence if available (6th field), otherwise default to 1.0
                confidence = float(parts[5]) if len(parts) >= 6 else 1.0
                annotations.append({
                    'class_id': class_id,
                    'bbox': bbox,
                    'confidence': confidence
                })
    
    return annotations

def validate_bbox(bbox: Tuple[int, int, int, int], img_width: int, img_height: int) -> bool:
    """Validate bounding box coordinates"""
    x_min, y_min, x_max, y_max = bbox
    
    if x_min < 0 or y_min < 0 or x_max > img_width or y_max > img_height:
        return False
    
    if x_max <= x_min or y_max <= y_min:
        return False
    
    return True

def resize_image_if_needed(image: np.ndarray, max_size: int) -> Tuple[np.ndarray, float]:
    """Resize image if it's too large, return resized image and scale factor"""
    height, width = image.shape[:2]
    max_dim = max(height, width)
    
    if max_dim <= max_size:
        return image, 1.0
    
    scale = max_size / max_dim
    new_width = int(width * scale)
    new_height = int(height * scale)
    
    resized = cv2.resize(image, (new_width, new_height), interpolation=cv2.INTER_AREA)
    return resized, scale
