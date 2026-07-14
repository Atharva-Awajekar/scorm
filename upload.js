// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((registration) => {
        console.log('[Player] Service Worker registered with scope:', registration.scope);
    }).catch((err) => {
        console.error('[Player] Service Worker registration failed:', err);
        const statusList = document.getElementById("output");
        if (statusList) {
            statusList.innerHTML = `<div style="color: var(--error-color)">✗ Service Worker registration failed. Ensure you are running this from a web server (http://localhost:3000) and not direct file://.</div>`;
        }
    });
} else {
    console.error('[Player] Service Worker not supported by browser.');
    const statusList = document.getElementById("output");
    if (statusList) {
        statusList.innerHTML = `<div style="color: var(--error-color)">✗ Service Worker not supported. This player requires a modern browser supporting Service Workers.</div>`;
    }
}

// UI element references
const fileInput = document.getElementById("zipFile");
const fileInputWrapper = document.querySelector(".file-input-wrapper");
const fileNameDiv = document.getElementById("selectedFileName");
const statusList = document.getElementById("output");
const extractBtn = document.getElementById("extractBtn");
const clearLogsBtn = document.getElementById("clearLogsBtn");
const playerEmptyState = document.getElementById("playerEmptyState");
const scormFrame = document.getElementById("scormFrame");

// Update status utility
function setStatus(text, badgeClass) {
    const badge = document.getElementById("statusBadge");
    if (badge) {
        badge.textContent = text;
        badge.className = `status-badge ${badgeClass}`;
    }
}

// File Selection event
fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) {
        fileNameDiv.textContent = fileInput.files[0].name;
        setStatus("Ready", "waiting");
        statusList.innerHTML = `<div>Selected SCORM package: <b>${fileInput.files[0].name}</b>. Click <b>Extract & Play</b> to begin.</div>`;
    }
});

// Drag & drop styles and handling
fileInputWrapper.addEventListener("dragover", (e) => {
    e.preventDefault();
    fileInputWrapper.style.borderColor = "var(--success-color)";
    fileInputWrapper.style.background = "rgba(16, 185, 129, 0.05)";
});

['dragleave', 'drop'].forEach(eventName => {
    fileInputWrapper.addEventListener(eventName, (e) => {
        e.preventDefault();
        fileInputWrapper.style.borderColor = "";
        fileInputWrapper.style.background = "";
    });
});

fileInputWrapper.addEventListener("drop", (e) => {
    if (e.dataTransfer.files.length > 0) {
        fileInput.files = e.dataTransfer.files;
        fileNameDiv.textContent = fileInput.files[0].name;
        setStatus("Ready", "waiting");
        statusList.innerHTML = `<div>Dropped SCORM package: <b>${fileInput.files[0].name}</b>. Click <b>Extract & Play</b> to begin.</div>`;
    }
});

// Clear log console
if (clearLogsBtn) {
    clearLogsBtn.addEventListener("click", () => {
        const logBox = document.getElementById("scorm-log");
        if (logBox) logBox.innerHTML = "";
    });
}

// XML parsing to find launch file
function findLaunchFile(manifestXmlText) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(manifestXmlText, "text/xml");
    
    // 1. Find elements via item identifierref
    const items = xmlDoc.getElementsByTagName("item");
    if (items.length > 0) {
        const firstItem = items[0];
        const resourceId = firstItem.getAttribute("identifierref");
        if (resourceId) {
            const resources = xmlDoc.getElementsByTagName("resource");
            for (let res of resources) {
                if (res.getAttribute("identifier") === resourceId) {
                    const href = res.getAttribute("href");
                    if (href) return href;
                }
            }
        }
    }
    
    // 2. Fallback: Find first resource element with an href attribute
    const resources = xmlDoc.getElementsByTagName("resource");
    for (let res of resources) {
        const href = res.getAttribute("href");
        if (href) return href;
    }
    
    // 3. Standard default
    return "index_lms.html";
}

// Extract & Play
extractBtn.addEventListener("click", async () => {
    if (fileInput.files.length === 0) {
        alert("Please select a SCORM zip file.");
        return;
    }
    
    const file = fileInput.files[0];
    statusList.innerHTML = "<div>Reading ZIP file metadata...</div>";
    setStatus("Extracting", "waiting");
    
    try {
        const zip = await JSZip.loadAsync(file);
        
        // Find imsmanifest.xml anywhere in the ZIP archive
        let manifestFile = null;
        let manifestPath = "";
        for (const filename of Object.keys(zip.files)) {
            if (filename.endsWith("imsmanifest.xml")) {
                manifestFile = zip.files[filename];
                manifestPath = filename;
                break;
            }
        }
        
        if (!manifestFile) {
            statusList.innerHTML += "<div style='color: var(--error-color)'>✗ imsmanifest.xml not found. Invalid SCORM package.</div>";
            setStatus("Error", "error");
            alert("This file is not a valid SCORM package (missing imsmanifest.xml).");
            return;
        }
        
        statusList.innerHTML += "<div>✓ Found imsmanifest.xml</div>";
        const manifestXmlText = await manifestFile.async("text");
        
        // Find entry point and base directory
        const relativeLaunchFile = findLaunchFile(manifestXmlText);
        const manifestDir = manifestPath.substring(0, manifestPath.lastIndexOf("imsmanifest.xml"));
        const launchFilePath = manifestDir + relativeLaunchFile;
        
        statusList.innerHTML += `<div>✓ Identified launch file: <code>${launchFilePath}</code></div>`;
        
        // Cache the ZIP Blob
        statusList.innerHTML += "<div>Caching zip archive for offline loading...</div>";
        const cache = await caches.open('scorm-zip-cache');
        await cache.put('/scorm-package.zip', new Response(file));
        
        // Reset the SW's in-memory zip reference
        if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_ZIP_CACHE' });
        } else {
            statusList.innerHTML += "<div style='color: var(--text-secondary)'>⚠ Service Worker is activating. Waiting...</div>";
            await new Promise(resolve => setTimeout(resolve, 800));
        }
        
        statusList.innerHTML += "<div style='color: var(--success-color)'>✓ Launching course player...</div>";
        setStatus("Running", "success");
        
        // Display iframe & hide empty state
        playerEmptyState.classList.add("hidden");
        scormFrame.src = "/scorm-content/" + launchFilePath;
        
    } catch (err) {
        console.error('[Player] Error loading SCORM package:', err);
        statusList.innerHTML += `<div style='color: var(--error-color)'>✗ Failed to load package: ${err.message}</div>`;
        setStatus("Error", "error");
        alert("Failed to load SCORM package: " + err.message);
    }
});
