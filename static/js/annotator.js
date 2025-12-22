/**
 * Annotation Editor - Canvas-based Interactive Annotation Tool
 * Handles visualization and editing of bounding boxes
 */

class AnnotatorUI {
    constructor() {
        this.canvas = document.getElementById('annotationCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // State
        this.image = null;
        this.imageData = null;
        this.annotations = [];
        this.selectedBox = null;
        this.isDragging = false;
        this.isResizing = false;
        this.dragStart = null;
        this.resizeHandle = null;
        this.scale = 1;
        this.currentImageIndex = 0;
        
        // Colors
        this.classColors = [];
        
        // Setup event listeners
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        // Canvas events
        this.canvas.addEventListener('mousedown', this.onMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.onMouseMove.bind(this));
        this.canvas.addEventListener('mouseup', this.onMouseUp.bind(this));
        
        // Toolbar buttons
        document.getElementById('prevBtn').addEventListener('click', () => this.navigate(-1));
        document.getElementById('nextBtn').addEventListener('click', () => this.navigate(1));
        document.getElementById('addBoxBtn').addEventListener('click', () => this.addBox());
        document.getElementById('deleteBoxBtn').addEventListener('click', () => this.deleteSelected());
        document.getElementById('saveBtn').addEventListener('click', () => this.save());
        
        // Class select
        document.getElementById('boxClassSelect').addEventListener('change', (e) => {
            if (this.selectedBox !== null) {
                this.annotations[this.selectedBox].class_id = parseInt(e.target.value);
                this.render();
            }
            // Update class count display
            this.updateClassCount();
        });
        
        // Update class count on initial load
        if (document.getElementById('boxClassSelect').options.length > 0) {
            this.updateClassCount();
        }
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') this.navigate(-1);
            if (e.key === 'ArrowRight') this.navigate(1);
            if (e.key === 'Delete' || e.key === 'Backspace') this.deleteSelected();
            if (e.key === 's' && e.ctrlKey) {
                e.preventDefault();
                this.save();
            }
        });
    }
    
    /**
     * Load image and annotations
     */
    loadImage(data) {
        this.imageData = data;
        this.annotations = data.annotations || [];
        this.currentImageIndex = data.index;
        this.selectedBox = null;
        
        // Ensure all annotations have confidence (default to 1.0 if missing)
        this.annotations.forEach(ann => {
            if (ann.confidence === undefined) {
                ann.confidence = 1.0;
            }
        });
        
        // Load image
        this.image = new Image();
        this.image.onload = () => {
            this.fitCanvas();
            this.render();
            // Update class count (will use cached distribution or fetch if needed)
            this.updateClassCount();
            this.updateConfidenceDisplay();
        };
        this.image.src = data.image_data;
        
        // Generate colors for classes
        this.generateClassColors();
    }
    
    /**
     * Generate colors for each class
     */
    generateClassColors() {
        const numClasses = appState.classNames.length;
        this.classColors = [];
        for (let i = 0; i < numClasses; i++) {
            const hue = (i * 360) / numClasses;
            this.classColors.push(`hsl(${hue}, 70%, 60%)`);
        }
    }
    
    /**
     * Fit canvas to image while maintaining aspect ratio
     */
    fitCanvas() {
        if (!this.image) return;
        
        const maxWidth = this.canvas.parentElement.clientWidth - 40;
        const maxHeight = 600;
        
        const imgRatio = this.image.width / this.image.height;
        const maxRatio = maxWidth / maxHeight;
        
        if (imgRatio > maxRatio) {
            this.canvas.width = maxWidth;
            this.canvas.height = maxWidth / imgRatio;
        } else {
            this.canvas.height = maxHeight;
            this.canvas.width = maxHeight * imgRatio;
        }
        
        this.scale = this.canvas.width / this.image.width;
    }
    
    /**
     * Render canvas
     */
    render() {
        if (!this.image) return;
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw image
        this.ctx.drawImage(this.image, 0, 0, this.canvas.width, this.canvas.height);
        
        // Draw annotations
        this.annotations.forEach((ann, idx) => {
            const isSelected = idx === this.selectedBox;
            this.drawBoundingBox(ann, isSelected);
        });
    }
    
    /**
     * Draw a bounding box
     */
    drawBoundingBox(annotation, isSelected = false) {
        const [x1, y1, x2, y2] = annotation.bbox.map(coord => coord * this.scale);
        const width = x2 - x1;
        const height = y2 - y1;
        
        const color = this.classColors[annotation.class_id] || '#6366f1';
        
        // Draw box
        this.ctx.strokeStyle = isSelected ? '#10b981' : color;
        this.ctx.lineWidth = isSelected ? 3 : 2;
        this.ctx.strokeRect(x1, y1, width, height);
        
        // Draw background for label
        const className = appState.classNames[annotation.class_id] || `Class ${annotation.class_id}`;
        const confidence = annotation.confidence !== undefined ? annotation.confidence : 1.0;
        const labelText = `${className} ${(confidence * 100).toFixed(0)}%`;
        
        this.ctx.font = '14px Inter, sans-serif';
        const textMetrics = this.ctx.measureText(labelText);
        const labelWidth = textMetrics.width + 12;
        const labelHeight = 22;
        
        this.ctx.fillStyle = isSelected ? '#10b981' : color;
        this.ctx.fillRect(x1, y1 - labelHeight, labelWidth, labelHeight);
        
        // Draw label text
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillText(labelText, x1 + 6, y1 - 6);
        
        // Draw resize handles if selected
        if (isSelected) {
            this.drawResizeHandles(x1, y1, x2, y2);
        }
    }
    
    /**
     * Draw resize handles
     */
    drawResizeHandles(x1, y1, x2, y2) {
        const handleSize = 8;
        const handles = [
            [x1, y1], [x2, y1], [x1, y2], [x2, y2],  // corners
            [(x1 + x2) / 2, y1], [(x1 + x2) / 2, y2],  // top, bottom
            [x1, (y1 + y2) / 2], [x2, (y1 + y2) / 2]   // left, right
        ];
        
        handles.forEach(([x, y]) => {
            this.ctx.fillStyle = '#10b981';
            this.ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
        });
    }
    
    /**
     * Mouse down event
     */
    onMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Check if clicking on a resize handle
        if (this.selectedBox !== null) {
            const handle = this.getResizeHandle(x, y, this.annotations[this.selectedBox]);
            if (handle) {
                this.isResizing = true;
                this.resizeHandle = handle;
                this.dragStart = { x, y };
                return;
            }
        }
        
        // Check if clicking on a box
        const clickedBox = this.getBoxAtPoint(x, y);
        if (clickedBox !== null) {
            this.selectedBox = clickedBox;
            this.isDragging = true;
            this.dragStart = { x, y };
            
            // Update class select
            document.getElementById('boxClassSelect').value = this.annotations[this.selectedBox].class_id;
            
            // Update confidence display
            this.updateConfidenceDisplay();
            
            // Update class count
            this.updateClassCount();
            
            this.render();
        } else {
            this.selectedBox = null;
            this.updateConfidenceDisplay();
            this.render();
        }
    }
    
    /**
     * Mouse move event
     */
    onMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.isDragging && this.selectedBox !== null) {
            const dx = (x - this.dragStart.x) / this.scale;
            const dy = (y - this.dragStart.y) / this.scale;
            
            const bbox = this.annotations[this.selectedBox].bbox;
            bbox[0] += dx;
            bbox[1] += dy;
            bbox[2] += dx;
            bbox[3] += dy;
            
            this.dragStart = { x, y };
            this.render();
        } else if (this.isResizing && this.selectedBox !== null) {
            const dx = (x - this.dragStart.x) / this.scale;
            const dy = (y - this.dragStart.y) / this.scale;
            
            this.resizeBox(this.annotations[this.selectedBox], dx, dy);
            
            this.dragStart = { x, y };
            this.render();
        }
    }
    
    /**
     * Mouse up event
     */
    onMouseUp(e) {
        this.isDragging = false;
        this.isResizing = false;
        this.resizeHandle = null;
    }
    
    /**
     * Get box at point
     */
    getBoxAtPoint(x, y) {
        for (let i = this.annotations.length - 1; i >= 0; i--) {
            const [x1, y1, x2, y2] = this.annotations[i].bbox.map(coord => coord * this.scale);
            if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
                return i;
            }
        }
        return null;
    }
    
    /**
     * Get resize handle at point
     */
    getResizeHandle(x, y, annotation) {
        const [x1, y1, x2, y2] = annotation.bbox.map(coord => coord * this.scale);
        const handleSize = 8;
        const threshold = handleSize;
        
        const handles = {
            'tl': [x1, y1], 'tr': [x2, y1], 'bl': [x1, y2], 'br': [x2, y2],
            't': [(x1 + x2) / 2, y1], 'b': [(x1 + x2) / 2, y2],
            'l': [x1, (y1 + y2) / 2], 'r': [x2, (y1 + y2) / 2]
        };
        
        for (const [name, [hx, hy]] of Object.entries(handles)) {
            if (Math.abs(x - hx) <= threshold && Math.abs(y - hy) <= threshold) {
                return name;
            }
        }
        
        return null;
    }
    
    /**
     * Resize box
     */
    resizeBox(annotation, dx, dy) {
        const bbox = annotation.bbox;
        
        switch (this.resizeHandle) {
            case 'tl':
                bbox[0] += dx;
                bbox[1] += dy;
                break;
            case 'tr':
                bbox[2] += dx;
                bbox[1] += dy;
                break;
            case 'bl':
                bbox[0] += dx;
                bbox[3] += dy;
                break;
            case 'br':
                bbox[2] += dx;
                bbox[3] += dy;
                break;
            case 't':
                bbox[1] += dy;
                break;
            case 'b':
                bbox[3] += dy;
                break;
            case 'l':
                bbox[0] += dx;
                break;
            case 'r':
                bbox[2] += dx;
                break;
        }
        
        // Ensure min/max are correct
        if (bbox[0] > bbox[2]) [bbox[0], bbox[2]] = [bbox[2], bbox[0]];
        if (bbox[1] > bbox[3]) [bbox[1], bbox[3]] = [bbox[3], bbox[1]];
    }
    
    /**
     * Add new bounding box
     */
    addBox() {
        if (!this.image) return;
        
        const classId = parseInt(document.getElementById('boxClassSelect').value) || 0;
        
        // Create a box in the center
        const centerX = this.image.width / 2;
        const centerY = this.image.height / 2;
        const boxWidth = this.image.width / 4;
        const boxHeight = this.image.height / 4;
        
        this.annotations.push({
            class_id: classId,
            bbox: [
                Math.round(centerX - boxWidth / 2),
                Math.round(centerY - boxHeight / 2),
                Math.round(centerX + boxWidth / 2),
                Math.round(centerY + boxHeight / 2)
            ],
            confidence: 1.0  // Default confidence for manually added boxes
        });
        
        this.selectedBox = this.annotations.length - 1;
        this.render();
        
        // Update annotation count
        document.getElementById('currentAnnotationCount').textContent = this.annotations.length;
        
        // Update displays
        this.updateClassCount();
        this.updateConfidenceDisplay();
    }
    
    /**
     * Delete selected box
     */
    deleteSelected() {
        if (this.selectedBox !== null) {
            this.annotations.splice(this.selectedBox, 1);
            this.selectedBox = null;
            this.render();
            
            // Update annotation count
            document.getElementById('currentAnnotationCount').textContent = this.annotations.length;
            
            // Update displays
            this.updateClassCount();
            this.updateConfidenceDisplay();
        }
    }
    
    /**
     * Navigate to next/previous image
     */
    navigate(direction) {
        const newIndex = this.currentImageIndex + direction;
        if (newIndex >= 0 && newIndex < appState.images.length) {
            loadImageAtIndex(newIndex);
        }
    }
    
    /**
     * Update class count display (total across all images in gallery)
     */
    updateClassCount() {
        const selectedClassId = parseInt(document.getElementById('boxClassSelect').value);
        // Get total count from all images, not just current image
        const totalCount = appState.classDistribution && appState.classDistribution[selectedClassId] !== undefined 
            ? appState.classDistribution[selectedClassId] 
            : 0;
        document.getElementById('classCountDisplay').textContent = `Count: ${totalCount}`;
    }
    
    /**
     * Update confidence display for selected box
     */
    updateConfidenceDisplay() {
        if (this.selectedBox !== null && this.annotations[this.selectedBox].confidence !== undefined) {
            const confidence = this.annotations[this.selectedBox].confidence;
            document.getElementById('selectedConfidence').textContent = (confidence * 100).toFixed(1) + '%';
        } else {
            document.getElementById('selectedConfidence').textContent = '-';
        }
    }
    
    /**
     * Save annotations
     */
    async save() {
        if (!this.imageData) return;
        
        try {
            const response = await fetch(`${API_URL}/annotations/${this.currentImageIndex}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ annotations: this.annotations })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Failed to save annotations');
            }
            
            // Update stats (this will also update class distribution)
            await refreshStats();
            await loadImages();
            
            // Update class count after saving
            this.updateClassCount();
            
            alert(`Saved ${data.saved} annotations!`);
            
        } catch (error) {
            alert(`Error saving: ${error.message}`);
        }
    }
}

// Initialize annotator UI
window.annotatorUI = new AnnotatorUI();
