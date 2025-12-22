/**
 * Main Application Logic
 * Handles configuration, API communication, and UI state
 */

// API Base URL
// API Base URL
const API_URL = '/api';

// Global State
const appState = {
    images: [],
    currentIndex: 0,
    classNames: [],
    isProcessing: false,
    classDistribution: {}  // class_id -> total count across all images
};

// DOM Elements
const elements = {
    // Setup
    imagesPath: document.getElementById('imagesPath'),
    annotationsPath: document.getElementById('annotationsPath'),
    classNames: document.getElementById('classNames'),
    classTagsContainer: document.getElementById('classTagsContainer'),
    loadConfigBtn: document.getElementById('loadConfigBtn'),
    browseImagesBtn: document.getElementById('browseImagesBtn'),
    browseAnnotationsBtn: document.getElementById('browseAnnotationsBtn'),
    imagesFolderPicker: document.getElementById('imagesFolderPicker'),
    annotationsFolderPicker: document.getElementById('annotationsFolderPicker'),
    
    // Processing
    processingCard: document.getElementById('processingCard'),
    processBtn: document.getElementById('processBtn'),
    progressContainer: document.getElementById('progressContainer'),
    progressFill: document.getElementById('progressFill'),
    progressText: document.getElementById('progressText'),
    
    // Stats
    statsCard: document.getElementById('statsCard'),
    statTotalImages: document.getElementById('statTotalImages'),
    statAnnotated: document.getElementById('statAnnotated'),
    statTotalAnnotations: document.getElementById('statTotalAnnotations'),
    statAvgAnnotations: document.getElementById('statAvgAnnotations'),
    
    // Editor
    editorCard: document.getElementById('editorCard'),
    imageGallery: document.getElementById('imageGallery'),
    refreshStatsBtn: document.getElementById('refreshStatsBtn')
};

// Flag to prevent duplicate event listeners
let eventListenersInitialized = false;

/**
 * Initialize Event Listeners
 * Wrapped in DOMContentLoaded to ensure DOM is ready
 */
function initializeEventListeners() {
    // Prevent duplicate initialization
    if (eventListenersInitialized) {
        return;
    }
    
    // Re-initialize elements to ensure they're found
    Object.assign(elements, {
        // Setup
        imagesPath: document.getElementById('imagesPath'),
        annotationsPath: document.getElementById('annotationsPath'),
        classNames: document.getElementById('classNames'),
        classTagsContainer: document.getElementById('classTagsContainer'),
        loadConfigBtn: document.getElementById('loadConfigBtn'),
        browseImagesBtn: document.getElementById('browseImagesBtn'),
        browseAnnotationsBtn: document.getElementById('browseAnnotationsBtn'),
        imagesFolderPicker: document.getElementById('imagesFolderPicker'),
        annotationsFolderPicker: document.getElementById('annotationsFolderPicker'),
        
        // Processing
        processingCard: document.getElementById('processingCard'),
        processBtn: document.getElementById('processBtn'),
        progressContainer: document.getElementById('progressContainer'),
        progressFill: document.getElementById('progressFill'),
        progressText: document.getElementById('progressText'),
        
        // Stats
        statsCard: document.getElementById('statsCard'),
        statTotalImages: document.getElementById('statTotalImages'),
        statAnnotated: document.getElementById('statAnnotated'),
        statTotalAnnotations: document.getElementById('statTotalAnnotations'),
        statAvgAnnotations: document.getElementById('statAvgAnnotations'),
        
        // Editor
        editorCard: document.getElementById('editorCard'),
        imageGallery: document.getElementById('imageGallery'),
        refreshStatsBtn: document.getElementById('refreshStatsBtn')
    });
    
    // Check if critical elements exist
    if (!elements.processBtn) {
        console.error('❌ processBtn not found! Retrying...');
        // Retry after a short delay
        setTimeout(initializeEventListeners, 100);
        return;
    }
    
    console.log('✅ Event listeners initialized, processBtn found:', !!elements.processBtn);

/**
 * Folder Picker Handlers - Using Backend API
 */
if (elements.browseImagesBtn) {
    elements.browseImagesBtn.addEventListener('click', async () => {
        try {
            const response = await fetch(`${API_URL}/browse-folder`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    initial_dir: elements.imagesPath.value || ''
                })
            });
            
            const data = await response.json();
            
            if (response.ok && data.success) {
                elements.imagesPath.value = data.path;
            } else {
                if (data.docker_mode) {
                    alert('⚠️ Folder browser is not available in server mode.\n\nPlease type the path manually.');
                } else {
                    console.log('Folder selection cancelled or failed');
                }
            }
        } catch (error) {
            console.error('Error opening folder browser:', error);
            alert('Error opening folder browser. Make sure the server is running.');
        }
    });
}

if (elements.browseAnnotationsBtn) {
    elements.browseAnnotationsBtn.addEventListener('click', async () => {
        try {
            const response = await fetch(`${API_URL}/browse-folder`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    initial_dir: elements.annotationsPath.value || ''
                })
            });
            
            const data = await response.json();
            
            if (response.ok && data.success) {
                elements.annotationsPath.value = data.path;
            } else {
                if (data.docker_mode) {
                    alert('⚠️ Folder browser is not available in server mode.\n\nPlease type the path manually.');
                } else {
                    console.log('Folder selection cancelled or failed');
                }
            }
        } catch (error) {
            console.error('Error opening folder browser:', error);
            alert('Error opening folder browser. Make sure the server is running.');
        }
    });
}

/**
 * Load Configuration
 */
if (elements.loadConfigBtn) {
    elements.loadConfigBtn.addEventListener('click', async () => {
    const imagesDir = elements.imagesPath.value.trim();
    const annotationsDir = elements.annotationsPath.value.trim();
    const classNamesInput = elements.classNames.value.trim();
    
    if (!imagesDir || !annotationsDir || !classNamesInput) {
        alert('Please fill in all fields');
        return;
    }
    
    // Parse class names
    appState.classNames = classNamesInput.split(',').map(c => c.trim()).filter(c => c);
    
    if (appState.classNames.length === 0) {
        alert('Please enter at least one class name');
        return;
    }
    
    // Get confidence threshold
    const confidenceThreshold = parseFloat(document.getElementById('confidenceThreshold').value) || 0.7;
    if (confidenceThreshold < 0 || confidenceThreshold > 1) {
        alert('Confidence threshold must be between 0.0 and 1.0');
        return;
    }
    
    // Show loading
    elements.loadConfigBtn.innerHTML = '<span class="spinner"></span> Loading...';
    elements.loadConfigBtn.disabled = true;
    
    try {
        const response = await fetch(`${API_URL}/set-config`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                images_dir: imagesDir,
                annotations_dir: annotationsDir,
                class_names: appState.classNames,
                confidence_threshold: confidenceThreshold
            })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load configuration');
        }
        
        // Update UI
        updateClassTags();
        populateClassSelects();
        
        // Show processing card
        elements.processingCard.classList.remove('hidden');
        elements.statsCard.classList.remove('hidden');
        elements.editorCard.classList.remove('hidden');
        
        // Load images list
        await loadImages();
        
        // Load stats (this will populate class distribution)
        await refreshStats();
        
        // Update class count display after stats are loaded
        if (window.annotatorUI) {
            window.annotatorUI.updateClassCount();
        }
        
        alert(`Configuration loaded! Found ${data.total_images} images.`);
        
    } catch (error) {
        alert(`Error: ${error.message}`);
    } finally {
        elements.loadConfigBtn.innerHTML = '<span>🚀 Load Configuration</span>';
        elements.loadConfigBtn.disabled = false;
    }
    });
}

/**
 * Update Class Tags Display
 */
function updateClassTags() {
    elements.classTagsContainer.innerHTML = appState.classNames.map((name, idx) => {
        const color = `hsl(${(idx * 360) / appState.classNames.length}, 70%, 60%)`;
        return `<span class="class-badge" style="background: ${color}20; color: ${color}; border: 1px solid ${color};">${idx}: ${name}</span>`;
    }).join('');
}

/**
 * Populate Class Select Dropdowns
 */
function populateClassSelects() {
    const options = appState.classNames.map((name, idx) => 
        `<option value="${idx}">Class ${idx}: ${name}</option>`
    ).join('');
    
    // Only populate the editor's class select (for manual editing)
    if (window.annotatorUI) {
        document.getElementById('boxClassSelect').innerHTML = options;
    }
}

/**
 * Process Images with Auto-Annotation
 */
    // Process button event listener
    elements.processBtn.addEventListener('click', async () => {
    console.log('🔵 START AUTO-ANNOTATION BUTTON CLICKED!');
    
    // CRITICAL: Validate configuration is loaded
    if (!appState.classNames || appState.classNames.length === 0) {
        alert('❌ Error: No configuration loaded!\n\nPlease load configuration first:\n1. Fill in image and annotation paths\n2. Define class names\n3. Click "Load Configuration"');
        console.error('❌ Configuration not loaded - classNames missing');
        return;
    }
    
    if (!appState.images || appState.images.length === 0) {
        alert(`❌ Error: No images found!\n\nMake sure:\n1. Image folder path is correct\n2. Folder contains images (.jpg, .png, etc.)\n3. Configuration was loaded successfully`);
        console.error('❌ No images loaded');
        return;
    }
    
    console.log('✅ Configuration valid');
    console.log('Current processing state:', appState.isProcessing);
    console.log('Class names:', appState.classNames);
    console.log('Images loaded:', appState.images.length);
    
    // Immediate visual feedback
    elements.processBtn.style.opacity = '0.6';
    elements.processBtn.style.transform = 'scale(0.98)';
    
    if (appState.isProcessing) {
        console.log('⚠️ Already processing, ignoring click');
        return;
    }
    
    console.log('✅ Showing confirmation dialog...');
    if (!confirm(`Start auto-annotation with CLIP multi-class detection?\n\nClasses: ${appState.classNames.join(', ')}\nImages: ${appState.images.length}\n\nFastSAM will find objects and CLIP will classify them.`)) {
        console.log('❌ User cancelled');
        elements.processBtn.style.opacity = '1';
        elements.processBtn.style.transform = 'scale(1)';
        return;
    }
    
    console.log('🚀 Starting processing...');
    appState.isProcessing = true;
    elements.processBtn.disabled = true;
    elements.processBtn.innerHTML = '<span class="spinner"></span> Processing...';
    elements.progressContainer.classList.remove('hidden');
    elements.progressFill.style.width = '0%';
    elements.progressText.innerHTML = '<strong>🚀 Starting...</strong><br>Initializing FastSAM and CLIP models...';
    
    try {
        console.log('📡 Calling /api/process endpoint...');
        // Get current confidence threshold
        const confidenceThreshold = parseFloat(document.getElementById('confidenceThreshold').value) || 0.7;
        
        const response = await fetch(`${API_URL}/process`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                default_class_id: 0,  // Not used with CLIP, but kept for API compatibility
                confidence_threshold: confidenceThreshold
            })
        });
        
        console.log('📥 Response received:', response.status);
        const data = await response.json();
        console.log('📊 Response data:', data);
        
        if (!response.ok) {
            throw new Error(data.error || 'Processing failed');
        }
        
        // Update progress to complete
        elements.progressFill.style.width = '100%';
        
        // Show detailed results
        let classBreakdown = '';
        if (data.stats.class_distribution) {
            classBreakdown = '<br><br><strong>Class Distribution:</strong><br>';
            for (let classId in data.stats.class_distribution) {
                const className = appState.classNames[classId] || `Class ${classId}`;
                const count = data.stats.class_distribution[classId];
                classBreakdown += `• ${className}: ${count} objects<br>`;
            }
        }
        
        elements.progressText.innerHTML = `
            <strong>✅ Complete!</strong><br>
            Processed ${data.stats.processed} images<br>
            Total annotations: ${data.stats.total_annotations}
            ${classBreakdown}
        `;
        
        console.log('✅ Processing complete!');
        
        // Refresh stats and images
        await refreshStats();
        await loadImages();
        
        // Auto-load first image to show annotations
        if (appState.images.length > 0) {
            await loadImageAtIndex(0);
            // Update class count after loading first image
            if (window.annotatorUI) {
                window.annotatorUI.updateClassCount();
            }
        }
        
        alert(`✅ Processing Complete!\n\n` +
              `Processed: ${data.stats.processed} images\n` +
              `Failed: ${data.stats.failed}\n` +
              `Total Annotations: ${data.stats.total_annotations}\n\n` +
              `Check the editor below to review annotations!`);
        
    } catch (error) {
        console.error('❌ Processing error:', error);
        alert(`❌ Error: ${error.message}`);
        elements.progressFill.style.width = '0%';
        elements.progressText.innerHTML = `<strong>❌ Error:</strong> ${error.message}`;
    } finally {
        console.log('🏁 Cleaning up...');
        appState.isProcessing = false;
        elements.processBtn.disabled = false;
        elements.processBtn.innerHTML = '<span>⚡ Start Auto-Annotation</span>';
        elements.processBtn.style.opacity = '1';
        elements.processBtn.style.transform = 'scale(1)';
        console.log('🏁 Done!');
    }
    });

// Event Listeners
if (elements.refreshStatsBtn) {
    elements.refreshStatsBtn.addEventListener('click', refreshStats);
}

// Make function global for onclick
window.loadImageAtIndex = loadImageAtIndex;

    // Mark as initialized
    eventListenersInitialized = true;
    console.log('✅ All event listeners initialized successfully');
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeEventListeners);
} else {
    // DOM is already ready
    initializeEventListeners();
}

/**
 * Load Images List
 */
async function loadImages() {
    try {
        const response = await fetch(`${API_URL}/images`);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load images');
        }
        
        appState.images = data.images;
        updateImageGallery();
        
    } catch (error) {
        console.error('Error loading images:', error);
    }
}

/**
 * Update Image Gallery
 */
function updateImageGallery() {
    elements.imageGallery.innerHTML = appState.images.map((img, idx) => `
        <div class="gallery-item ${idx === appState.currentIndex ? 'active' : ''} ${img.has_annotation ? 'annotated' : ''}" 
             data-index="${idx}"
             onclick="loadImageAtIndex(${idx})">
            <div style="font-size: 1.5rem;">📷</div>
            <div class="gallery-item-name" title="${img.name}">${img.name}</div>
            <div style="font-size: 0.7rem; color: var(--text-secondary);">${img.num_annotations} boxes</div>
        </div>
    `).join('');
}

/**
 * Load Image at Index
 */
async function loadImageAtIndex(index) {
    if (index < 0 || index >= appState.images.length) return;
    
    appState.currentIndex = index;
    
    try {
        const response = await fetch(`${API_URL}/image/${index}`);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load image');
        }
        
        // Update annotator UI
        if (window.annotatorUI) {
            window.annotatorUI.loadImage(data);
        }
        
        // Update gallery
        updateImageGallery();
        
        // Update info
        document.getElementById('currentImageName').textContent = data.name;
        document.getElementById('currentImageIndex').textContent = `${index + 1} / ${appState.images.length}`;
        document.getElementById('currentAnnotationCount').textContent = data.annotations.length;
        
        // Update class count display
        if (window.annotatorUI) {
            window.annotatorUI.updateClassCount();
        }
        
    } catch (error) {
        alert(`Error loading image: ${error.message}`);
    }
}

/**
 * Refresh Statistics
 */
async function refreshStats() {
    try {
        const response = await fetch(`${API_URL}/stats`);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load stats');
        }
        
        elements.statTotalImages.textContent = data.total_images;
        elements.statAnnotated.textContent = data.annotated_images;
        elements.statTotalAnnotations.textContent = data.total_annotations;
        elements.statAvgAnnotations.textContent = data.avg_annotations;
        
        // Store class distribution for class count display
        if (data.class_distribution) {
            appState.classDistribution = data.class_distribution;
            // Update class count display if annotator UI exists
            if (window.annotatorUI) {
                window.annotatorUI.updateClassCount();
            }
        }
        
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

