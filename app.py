"""
Flask Application for Auto Annotation Tool
"""

import base64
import os

import cv2
from flask import Flask, jsonify, render_template, request
from flask_cors import CORS

import config
import utils
from sam_annotator import FastSAMAnnotator

app = Flask(__name__)
CORS(app)

# Initialize annotator
annotator = FastSAMAnnotator()

# Global state
current_session = {
    "images_dir": None,
    "annotations_dir": None,
    "class_names": [],
    "image_files": [],
    "current_index": 0,
}


@app.route("/")
def index():
    """Serve the main application page"""
    return render_template("index.html")


@app.route("/api/browse-folder", methods=["POST"])
def browse_folder():
    """Open folder browser dialog and return selected path"""
    # Check if running in Docker (no GUI available)
    is_docker = (
        os.path.exists("/.dockerenv") or os.environ.get("DOCKER_CONTAINER") == "true"
    )

    if is_docker:
        return jsonify(
            {
                "success": False,
                "error": "Folder browser not available in server mode",
                "docker_mode": True,
            }
        ), 400

    try:
        # Import tkinter for folder dialog
        import tkinter as tk
        from tkinter import filedialog

        # Create hidden root window
        root = tk.Tk()
        root.withdraw()  # Hide the main window
        root.attributes("-topmost", True)  # Bring dialog to front

        # Get initial directory from request if provided
        data = request.json or {}
        initial_dir = data.get("initial_dir", os.path.expanduser("~"))

        # Open folder selection dialog
        folder_path = filedialog.askdirectory(
            title="Select Folder", initialdir=initial_dir
        )

        # Destroy the root window
        root.destroy()

        if folder_path:
            # Convert to absolute path and normalize
            abs_path = os.path.abspath(folder_path)
            return jsonify({"success": True, "path": abs_path})
        else:
            return jsonify({"success": False, "message": "No folder selected"}), 400

    except Exception as e:
        print(f"Error in folder browser: {str(e)}")
        import traceback

        traceback.print_exc()
        return jsonify({"success": False, "error": str(e)}), 500





@app.route("/api/set-config", methods=["POST"])
def set_config():
    """Set configuration for annotation session"""
    try:
        data = request.json
        images_dir = data.get("images_dir")
        annotations_dir = data.get("annotations_dir")
        class_names = data.get("class_names", [])
        confidence_threshold = data.get("confidence_threshold", 0.7)

        # Validate inputs
        if not images_dir or not annotations_dir:
            return jsonify(
                {"error": "Please provide both images and annotations directory paths"}
            ), 400

        if not class_names or len(class_names) == 0:
            return jsonify({"error": "Please provide at least one class name"}), 400

        # Validate confidence threshold
        if (
            not isinstance(confidence_threshold, (int, float))
            or confidence_threshold < 0
            or confidence_threshold > 1
        ):
            return jsonify(
                {"error": "Confidence threshold must be between 0.0 and 1.0"}
            ), 400

        # Update config
        config.CONFIDENCE_THRESHOLD = float(confidence_threshold)
        print(f"Set Config: Using Confidence Threshold: {config.CONFIDENCE_THRESHOLD}")

        # Check if images directory exists
        if not os.path.exists(images_dir):
            return jsonify(
                {
                    "error": f"Images directory does not exist: {images_dir}\n\nPlease create the folder and add images first."
                }
            ), 400

        # Create annotations directory if it doesn't exist
        try:
            os.makedirs(annotations_dir, exist_ok=True)
            print(f"✓ Annotations directory ready: {annotations_dir}")
        except Exception as e:
            return jsonify(
                {"error": f"Cannot create annotations directory: {str(e)}"}
            ), 400

        # Set global state
        current_session["images_dir"] = images_dir
        current_session["annotations_dir"] = annotations_dir
        current_session["class_names"] = class_names

        # Set classes in annotator
        annotator.set_classes(class_names)

        # Get image files
        image_files = utils.get_image_files(images_dir, config.SUPPORTED_IMAGE_FORMATS)
        current_session["image_files"] = image_files
        current_session["current_index"] = 0

        if len(image_files) == 0:
            return jsonify(
                {
                    "error": f"No images found in {images_dir}\n\nSupported formats: {', '.join(config.SUPPORTED_IMAGE_FORMATS)}"
                }
            ), 400

        print(
            f"✓ Configuration loaded: {len(image_files)} images, {len(class_names)} classes"
        )

        return jsonify(
            {
                "success": True,
                "total_images": len(image_files),
                "class_names": class_names,
            }
        )

    except Exception as e:
        print(f"✗ Error in set-config: {str(e)}")
        import traceback

        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/api/process", methods=["POST"])
def process_images():
    """Process images with FastSAM auto-annotation"""
    try:
        data = request.json
        default_class_id = data.get("default_class_id", 0)
        confidence_threshold = data.get("confidence_threshold", 0.7)

        if not current_session["image_files"]:
            return jsonify({"error": "No images to process"}), 400

        # Validate confidence threshold
        if (
            not isinstance(confidence_threshold, (int, float))
            or confidence_threshold < 0
            or confidence_threshold > 1
        ):
            return jsonify(
                {"error": "Confidence threshold must be between 0.0 and 1.0"}
            ), 400

        # Update config
        config.CONFIDENCE_THRESHOLD = float(confidence_threshold)
        print(f"Process API: Using Confidence Threshold: {config.CONFIDENCE_THRESHOLD}")

        # Process batch
        stats = annotator.process_batch(
            current_session["image_files"],
            current_session["annotations_dir"],
            default_class_id,
        )

        return jsonify({"success": True, "stats": stats})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/images", methods=["GET"])
def get_images():
    """Get list of images and their annotation status"""
    try:
        images_info = []

        for img_path in current_session["image_files"]:
            img_name = os.path.basename(img_path)
            base_name = os.path.splitext(img_name)[0]
            ann_path = os.path.join(
                current_session["annotations_dir"], f"{base_name}.txt"
            )

            has_annotation = os.path.exists(ann_path)
            num_annotations = 0

            if has_annotation:
                with open(ann_path, "r") as f:
                    num_annotations = len(f.readlines())

            images_info.append(
                {
                    "name": img_name,
                    "path": img_path,
                    "has_annotation": has_annotation,
                    "num_annotations": num_annotations,
                }
            )

        return jsonify({"images": images_info, "total": len(images_info)})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/image/<int:index>", methods=["GET"])
def get_image(index):
    """Get specific image with annotations"""
    try:
        if index < 0 or index >= len(current_session["image_files"]):
            return jsonify({"error": "Invalid image index"}), 400

        img_path = current_session["image_files"][index]
        img_name = os.path.basename(img_path)
        base_name = os.path.splitext(img_name)[0]
        ann_path = os.path.join(current_session["annotations_dir"], f"{base_name}.txt")

        # Read image
        image = cv2.imread(img_path)
        height, width = image.shape[:2]

        # Convert image to base64
        _, buffer = cv2.imencode(".jpg", image)
        img_base64 = base64.b64encode(buffer).decode("utf-8")

        # Load annotations
        annotations = utils.load_yolo_annotation(ann_path, width, height)

        return jsonify(
            {
                "name": img_name,
                "width": width,
                "height": height,
                "image_data": f"data:image/jpeg;base64,{img_base64}",
                "annotations": annotations,
                "index": index,
                "total": len(current_session["image_files"]),
            }
        )

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/annotations/<int:index>", methods=["POST"])
def save_annotations(index):
    """Save modified annotations for an image"""
    try:
        if index < 0 or index >= len(current_session["image_files"]):
            return jsonify({"error": "Invalid image index"}), 400

        data = request.json
        annotations = data.get("annotations", [])

        img_path = current_session["image_files"][index]
        img_name = os.path.basename(img_path)
        base_name = os.path.splitext(img_name)[0]
        ann_path = os.path.join(current_session["annotations_dir"], f"{base_name}.txt")

        # Get image dimensions
        image = cv2.imread(img_path)
        height, width = image.shape[:2]

        # Save annotations
        utils.save_yolo_annotation(ann_path, annotations, width, height)

        return jsonify({"success": True, "saved": len(annotations)})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/stats", methods=["GET"])
def get_stats():
    """Get annotation statistics including class distribution"""
    try:
        total_images = len(current_session["image_files"])
        annotated = 0
        total_annotations = 0
        class_distribution = {}  # class_id -> count

        # Initialize class distribution
        for i in range(len(current_session["class_names"])):
            class_distribution[i] = 0

        for img_path in current_session["image_files"]:
            base_name = os.path.splitext(os.path.basename(img_path))[0]
            ann_path = os.path.join(
                current_session["annotations_dir"], f"{base_name}.txt"
            )

            if os.path.exists(ann_path):
                annotated += 1
                # Load annotations to get class distribution
                image = cv2.imread(img_path)
                if image is not None:
                    height, width = image.shape[:2]
                    annotations = utils.load_yolo_annotation(ann_path, width, height)
                    total_annotations += len(annotations)

                    # Count by class
                    for ann in annotations:
                        class_id = ann["class_id"]
                        if class_id in class_distribution:
                            class_distribution[class_id] += 1

        return jsonify(
            {
                "total_images": total_images,
                "annotated_images": annotated,
                "total_annotations": total_annotations,
                "avg_annotations": round(total_annotations / max(annotated, 1), 2),
                "class_distribution": class_distribution,
            }
        )

    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    print("=" * 60)
    print("Auto Annotation Tool - Starting Server")
    print("=" * 60)
    print(f"Server: http://{config.FLASK_HOST}:{config.FLASK_PORT}")
    print(f"Device: {config.DEVICE}")
    print("=" * 60)

    app.run(host=config.FLASK_HOST, port=config.FLASK_PORT, debug=config.DEBUG_MODE)
