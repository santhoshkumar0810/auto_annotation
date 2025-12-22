"""
FastSAM + CLIP Auto-Annotation Module
FastSAM finds objects, CLIP classifies them into your custom classes
"""

from typing import Dict, List, Tuple

import cv2
import numpy as np
import torch
from ultralytics import FastSAM

import config
import utils


class FastSAMAnnotator:
    def __init__(self):
        """Initialize FastSAM model and CLIP for classification"""
        self.model = None
        self.clip_model = None
        self.clip_preprocess = None
        self.class_names = []
        self.load_model()

    def load_model(self):
        """Load FastSAM model"""
        print(f"Loading FastSAM model on {config.DEVICE}...")
        try:
            # Load FastSAM for object detection
            self.model = FastSAM(config.MODEL_NAME)
            print("✓ FastSAM model loaded successfully!")

            # Try to load CLIP for classification
            try:
                import clip

                print("Loading CLIP for multi-class classification...")
                self.clip_model, self.clip_preprocess = clip.load(
                    "ViT-B/32", device=config.DEVICE
                )
                print("✓ CLIP model loaded successfully!")
                print("✓ Ready for multi-class auto-annotation!")
            except ImportError:
                print("⚠️ CLIP not installed. Installing now...")
                import subprocess

                subprocess.check_call(
                    ["pip", "install", "git+https://github.com/openai/CLIP.git"]
                )
                import clip

                self.clip_model, self.clip_preprocess = clip.load(
                    "ViT-B/32", device=config.DEVICE
                )
                print("✓ CLIP installed and loaded!")
            except Exception as e:
                print(f"⚠️ Could not load CLIP: {e}")
                print(
                    "⚠️ Will use single-class mode (all objects assigned to default class)"
                )
                self.clip_model = None

        except Exception as e:
            print(f"Error loading model: {e}")
            raise

    def set_classes(self, class_names: List[str]):
        """Set class names for annotation"""
        self.class_names = class_names
        print(f"Classes set: {self.class_names}")

        if self.clip_model:
            print("✓ CLIP will classify detected objects into these custom classes")
        else:
            print("⚠️ CLIP not available - using default class for all objects")

    def _classify_object_with_clip(
        self, image: np.ndarray, bbox: Tuple[int, int, int, int], verbose: bool = False
    ) -> Tuple[int, float]:
        """
        Use CLIP to classify a cropped object into one of the user's custom classes
        Returns (class_id, confidence)

        NOTE: SAM/FastSAM only finds WHERE objects are (segmentation), not WHAT they are.
        CLIP is needed to classify WHAT each detected object is.
        """
        if self.clip_model is None or len(self.class_names) == 0:
            return 0, 0.0  # Default to first class if CLIP not available

        try:
            import clip
            from PIL import Image

            # Crop object from image
            x1, y1, x2, y2 = bbox
            cropped = image[y1:y2, x1:x2]

            # Skip if crop is too small
            if cropped.shape[0] < 10 or cropped.shape[1] < 10:
                return 0, 0.0

            # Convert BGR to RGB
            cropped_rgb = cv2.cvtColor(cropped, cv2.COLOR_BGR2RGB)
            pil_image = Image.fromarray(cropped_rgb)

            # Preprocess for CLIP
            image_input = self.clip_preprocess(pil_image).unsqueeze(0).to(config.DEVICE)

            # Create text prompts for each class - try multiple prompt styles for better accuracy
            text_prompts = []
            
            # If only one class is provided, add "background" and "other objects" as negative classes
            # This prevents the model from forcedly classifying everything as the single target class
            effective_class_names = list(self.class_names)
            is_single_class_mode = len(self.class_names) == 1
            
            if is_single_class_mode:
                effective_class_names.extend(["background", "noise", "other objects", "stuff"])

            for class_name in effective_class_names:
                # Try multiple prompt variations and use the best one
                prompts = [
                    f"a photo of a {class_name}",
                    f"a {class_name}",
                    f"an image of a {class_name}",
                    f"{class_name}",
                ]
                text_prompts.extend(prompts)

            text_tokens = clip.tokenize(text_prompts).to(config.DEVICE)

            # Get predictions
            with torch.no_grad():
                image_features = self.clip_model.encode_image(image_input)
                text_features = self.clip_model.encode_text(text_tokens)

                # Calculate similarity
                image_features /= image_features.norm(dim=-1, keepdim=True)
                text_features /= text_features.norm(dim=-1, keepdim=True)
                similarity = (100.0 * image_features @ text_features.T).softmax(dim=-1)

            # Sum similarities for each class (since we have 4 prompts per class)
            num_classes = len(effective_class_names)
            class_similarities = []
            for i in range(num_classes):
                # Sum the 4 prompt variations for this class to get total probability
                class_sim = similarity[0][i * 4 : (i + 1) * 4].sum().item()
                class_similarities.append(class_sim)

            # Get class with highest probability
            class_id = int(np.argmax(class_similarities))
            confidence = class_similarities[class_id]
            
            # If we are in single-class mode and a background class won, ignore it
            if is_single_class_mode and class_id >= len(self.class_names):
                if verbose:
                     print(f"      -> Filtered out as '{effective_class_names[class_id]}'")
                return -1, confidence

            # Debug output (only for first few objects to avoid spam)
            if verbose:
                print(f"    CLIP classification scores:")
                for idx, (name, score) in enumerate(
                    zip(effective_class_names, class_similarities)
                ):
                    marker = " ← SELECTED" if idx == class_id else ""
                    print(f"      {name}: {score:.3f}{marker}")

            # Only use CLIP classification if confidence is reasonable
            if confidence > 0.25:  # At least 25% confident
                return class_id, confidence
            else:
                return -1, confidence  # Return -1 if uncertain

        except Exception as e:
            print(f"  Warning: CLIP classification failed: {e}")
            import traceback

            traceback.print_exc()
            return -1, 0.0

    def annotate_image(self, image_path: str, default_class_id: int = 0) -> List[Dict]:
        """
        Annotate a single image using FastSAM + CLIP
        FastSAM finds objects, CLIP classifies them into your custom classes
        """
        # Read image
        image = cv2.imread(image_path)
        if image is None:
            raise ValueError(f"Could not read image: {image_path}")

        height, width = image.shape[:2]

        # Resize if needed for faster processing
        resized_image, scale = utils.resize_image_if_needed(
            image, config.MAX_IMAGE_SIZE
        )

        # Run FastSAM inference to find all objects
        # Wrap in try-except to handle FastSAM library edge case bugs
        results = None
        try:
            results = self.model(
                resized_image,
                device=config.DEVICE,
                retina_masks=True,
                imgsz=config.MAX_IMAGE_SIZE,
                conf=config.CONFIDENCE_THRESHOLD,
                iou=config.IOU_THRESHOLD,
            )
        except RuntimeError as e:
            # Handle FastSAM postprocess bug when there are very few detections
            if "expand" in str(e) or "size" in str(e).lower():
                print(
                    f"  ⚠️ FastSAM encountered an edge case error, trying with adjusted parameters..."
                )
                try:
                    # Try with slightly different parameters to avoid the bug
                    results = self.model(
                        resized_image,
                        device=config.DEVICE,
                        retina_masks=False,  # Disable retina masks as workaround
                        imgsz=config.MAX_IMAGE_SIZE,
                        conf=max(
                            0.1, config.CONFIDENCE_THRESHOLD - 0.1
                        ),  # Lower confidence slightly
                        iou=min(0.9, config.IOU_THRESHOLD - 0.05),  # Lower IOU slightly
                    )
                    print(f"  ✓ Retry successful with adjusted parameters")
                except Exception as retry_error:
                    print(f"  ⚠️ Retry also failed: {retry_error}")
                    print(f"  ⚠️ Skipping this image due to FastSAM library bug")
                    return []  # Return empty annotations for this image
            else:
                # Re-raise if it's a different RuntimeError
                raise

        annotations = []

        # Process results
        if results and len(results) > 0:
            result = results[0]

            # Check if masks are available
            if hasattr(result, "masks") and result.masks is not None:
                masks = result.masks.data.cpu().numpy()

                print(f"  FastSAM found {len(masks)} objects")

                # Process each mask
                for i, mask in enumerate(masks):
                    # Convert mask to bbox
                    bbox = utils.mask_to_bbox(mask)

                    if bbox is not None:
                        # Scale back to original image size
                        if scale != 1.0:
                            bbox = tuple(int(coord / scale) for coord in bbox)

                        # Validate bbox
                        if utils.validate_bbox(bbox, width, height):
                            # Use CLIP to classify this object
                            if self.clip_model and len(self.class_names) > 1:
                                # Show CLIP details for first 3 objects only
                                verbose = i < 3
                                assigned_class, clip_confidence = (
                                    self._classify_object_with_clip(
                                        image, bbox, verbose=verbose
                                    )
                                )

                                # Skip if CLIP is uncertain
                                if assigned_class == -1:
                                    print(
                                        f"  Skipping object {i + 1} due to low CLIP confidence ({clip_confidence:.2f})"
                                    )
                                    continue

                                class_name = self.class_names[assigned_class]
                                # Use CLIP confidence for the annotation
                                confidence = clip_confidence
                            else:
                                assigned_class = default_class_id
                                class_name = (
                                    self.class_names[assigned_class]
                                    if assigned_class < len(self.class_names)
                                    else "unknown"
                                )
                                # Safely get FastSAM confidence score
                                try:
                                    if (
                                        hasattr(result, "boxes")
                                        and result.boxes is not None
                                        and hasattr(result.boxes, "conf")
                                        and len(result.boxes.conf) > i
                                    ):
                                        confidence = float(
                                            result.boxes.conf[i].cpu().item()
                                        )
                                    else:
                                        confidence = 1.0
                                except Exception:
                                    confidence = 1.0

                            # SAFEGUARD: Filter by user-defined confidence threshold
                            # FastSAM might have found the object (detection), but CLIP might have
                            # low confidence in WHAT it is (classification).
                            if confidence < config.CONFIDENCE_THRESHOLD:
                                if verbose:
                                    print(
                                        f"      -> Skipping {class_name} ({confidence:.2f}) - below threshold {config.CONFIDENCE_THRESHOLD}"
                                    )
                                continue

                            # Create annotation dict
                            annotation = {
                                "bbox": list(bbox),
                                "class_id": assigned_class,
                                "class_name": class_name,
                                "confidence": confidence,
                            }
                            annotations.append(annotation)

        if len(annotations) > 0:
            class_summary = {}
            for a in annotations:
                cn = self.class_names[a["class_id"]]
                class_summary[cn] = class_summary.get(cn, 0) + 1
            print(f"  Classified: {class_summary}")

        return annotations

    def process_batch(
        self,
        image_paths: List[str],
        output_dir: str,
        default_class_id: int = 0,
        progress_callback=None,
    ) -> Dict:
        """
        Process a batch of images
        Returns statistics about processed images
        """
        import os

        stats = {
            "total": len(image_paths),
            "processed": 0,
            "failed": 0,
            "total_annotations": 0,
            "class_distribution": {},
        }

        # Initialize class distribution
        for i in range(len(self.class_names)):
            stats["class_distribution"][i] = 0

        for idx, image_path in enumerate(image_paths):
            print(
                f"Annotating with Confidence Threshold: {config.CONFIDENCE_THRESHOLD}"
            )
            try:
                print(
                    f"\nProcessing {idx + 1}/{len(image_paths)}: {os.path.basename(image_path)}"
                )

                # Annotate image
                annotations = self.annotate_image(image_path, default_class_id)

                # Count class distribution
                for ann in annotations:
                    class_id = ann["class_id"]
                    if class_id not in stats["class_distribution"]:
                        stats["class_distribution"][class_id] = 0
                    stats["class_distribution"][class_id] += 1

                # Save annotations
                image_name = os.path.splitext(os.path.basename(image_path))[0]
                annotation_path = os.path.join(output_dir, f"{image_name}.txt")

                # Get image dimensions
                image = cv2.imread(image_path)
                height, width = image.shape[:2]

                # Save in YOLO format
                utils.save_yolo_annotation(annotation_path, annotations, width, height)

                stats["processed"] += 1
                stats["total_annotations"] += len(annotations)

                # Progress callback
                if progress_callback:
                    progress_callback(
                        idx + 1, len(image_paths), image_name, len(annotations)
                    )

            except Exception as e:
                print(f"Error processing {image_path}: {e}")
                import traceback

                traceback.print_exc()
                stats["failed"] += 1

        # Print summary
        print(f"\n{'=' * 50}")
        print(f"Processing Summary")
        print(f"{'=' * 50}")
        print(f"Total images: {stats['total']}")
        print(f"Processed: {stats['processed']}")
        print(f"Failed: {stats['failed']}")
        print(f"Total annotations: {stats['total_annotations']}")
        print(f"\nClass Distribution:")
        for class_id, count in stats["class_distribution"].items():
            class_name = (
                self.class_names[class_id]
                if class_id < len(self.class_names)
                else f"Class {class_id}"
            )
            percentage = (
                (count / stats["total_annotations"] * 100)
                if stats["total_annotations"] > 0
                else 0
            )
            print(f"  {class_name}: {count} objects ({percentage:.1f}%)")
        print(f"{'=' * 50}\n")

        return stats
