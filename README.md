# Auto Annotation Tool

An AI-powered web application for automatically annotating images with bounding boxes in YOLO format. Uses FastSAM for object detection and CLIP for multi-class classification, supporting unlimited custom classes without any training.

![Python](https://img.shields.io/badge/python-3.10+-blue.svg)
![Flask](https://img.shields.io/badge/flask-3.0.0-green.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

## Features

- **AI-Powered Detection**: FastSAM automatically finds all objects in images
- **Custom Classes**: Define any classes you need - no training required
- **Interactive Editor**: Visual annotation editor with drag-and-drop bounding boxes
- **Statistics Dashboard**: Track annotation progress and class distribution
- **Confidence Scores**: View and adjust confidence thresholds for better detection
- **YOLO Format**: Outputs standard YOLO format annotations (.txt files)
- **CPU Optimized**: Works efficiently on machines without GPU

## Prerequisites

- Python 3.10 or higher
- pip package manager

## Installation

1. **Clone the repository:**

   ```bash
   git clone <repository-url>
   cd auto_annotation
   ```

2. **Create a virtual environment (recommended):**

   ```bash
   python -m venv .venv

   # On Windows
   .venv\Scripts\activate

   # On Linux/Mac
   source .venv/bin/activate
   ```

3. **Install dependencies:**

   ```bash
   pip install -r requirements.txt
   ```

4. **Download model files:**
   - `FastSAM-x.pt` - FastSAM model (will be downloaded automatically on first run)
   - `yolov8n.pt` - YOLOv8 model (optional, for additional features)

## Running the Application

1. **Start the Flask server:**

   ```bash
   python app.py
   ```

2. **Open your browser:**
   Navigate to `http://localhost:5000`

3. **Configure and annotate:**
   - Set up your image and annotation folders
   - Define your custom classes
   - Click "Start Auto-Annotation" to process images

## Usage

### Step 1: Setup Configuration

1. **Images Folder Path**: Select or type the path to your images folder

   - Example: `D:\dataset\images` or `/home/user/dataset/images`

2. **Annotations Output Folder**: Select or type where YOLO annotation files will be saved

   - Example: `D:\dataset\labels` or `/home/user/dataset/labels`
   - Folder will be created automatically if it doesn't exist

3. **Class Names**: Enter your custom classes, comma-separated

   - Example: `person, car, bicycle, dog, cat`
   - Order matters: First class = Class 0, Second = Class 1, etc.

4. **Confidence Threshold**: Set detection sensitivity (0.0 - 1.0)

   - Lower values (0.3-0.5): More detections, may include false positives
   - Higher values (0.7-0.9): Fewer but more confident detections
   - Default: 0.7

5. **Click "Load Configuration"** to initialize the session

### Step 2: Auto-Annotation

1. Click **"Start Auto-Annotation"** button
2. FastSAM will detect all objects in your images
3. CLIP will classify each object into your custom classes
4. Annotations are automatically saved in YOLO format

### Step 3: Review and Edit

1. **View Annotations**: Click on any image in the gallery to view annotations
2. **Edit Boxes**:
   - Click a box to select it
   - Drag to move, use handles to resize
   - Change class using the dropdown menu
   - Delete selected box with "Delete Selected" button
3. **Add New Boxes**: Click "Add Box" to manually add annotations
4. **Save Changes**: Click "Save" or press `Ctrl+S` to save modifications

### Keyboard Shortcuts

- `←` / `→` Arrow Keys: Navigate between images
- `Delete` / `Backspace`: Delete selected bounding box
- `Ctrl+S`: Save annotations

## Feature Details

### Class Count Display

The class count next to the dropdown shows the **total number of annotations** for that class across **all images** in your gallery, not just the current image.

### Confidence Scores

- Each bounding box displays its confidence score (e.g., "person 85%")
- Adjust the confidence threshold in setup to filter detections
- Lower thresholds detect more objects but may include false positives
- Higher thresholds are more conservative but may miss some objects

### Statistics Dashboard

View real-time statistics:

- **Total Images**: Number of images in your dataset
- **Annotated**: Number of images with annotations
- **Total Boxes**: Total bounding boxes across all images
- **Avg per Image**: Average annotations per image

## Configuration

### Environment Variables

You can customize the application using environment variables or by editing `config.py`:

- `FLASK_HOST`: Server host (default: `0.0.0.0`)
- `FLASK_PORT`: Server port (default: `5000`)
- `DEBUG_MODE`: Enable debug mode (default: `True`)
- `CONFIDENCE_THRESHOLD`: Default confidence threshold (default: `0.7`)
- `MAX_IMAGE_SIZE`: Maximum image size for processing (default: `1024`)

### Supported Image Formats

- `.jpg`, `.jpeg`
- `.png`
- `.bmp`
- `.tiff`
- `.webp`

## Project Structure

```
auto_annotation/
├── app.py                 # Flask application
├── config.py              # Configuration settings
├── sam_annotator.py       # FastSAM + CLIP annotation logic
├── utils.py               # Utility functions
├── requirements.txt       # Python dependencies
├── templates/
│   └── index.html         # Web interface
├── static/
│   ├── css/              # Stylesheets
│   └── js/               # JavaScript files
│       ├── app.js         # Main application logic
│       └── annotator.js   # Annotation editor
└── README.md              # This file
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

See [LICENSE](LICENSE) file for details.

## Support

For issues, questions, or feature requests, please open an issue on GitHub.
