importScripts('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');

const CACHE_NAME = 'scorm-zip-cache';
const ZIP_CACHE_KEY = '/scorm-package.zip';

let zipInstance = null;

const MIME_TYPES = {
    'html': 'text/html',
    'htm': 'text/html',
    'js': 'application/javascript',
    'css': 'text/css',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'svg': 'image/svg+xml',
    'xml': 'application/xml',
    'json': 'application/json',
    'mp4': 'video/mp4',
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'ogg': 'audio/ogg',
    'woff': 'font/woff',
    'woff2': 'font/woff2',
    'ttf': 'font/ttf',
    'otf': 'font/otf',
    'eot': 'application/vnd.ms-fontobject',
    'pdf': 'application/pdf'
};

self.addEventListener('install', (event) => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'CLEAR_ZIP_CACHE') {
        zipInstance = null;
        console.log('[SW] Cleared local zip instance');
    }
});

async function getZip() {
    if (zipInstance) return zipInstance;
    
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(ZIP_CACHE_KEY);
    if (!response) {
        throw new Error('No SCORM package zip found in Cache API. Please select and extract a zip file.');
    }
    
    const blob = await response.blob();
    zipInstance = await JSZip.loadAsync(blob);
    console.log('[SW] Loaded zip instance into memory');
    return zipInstance;
}

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    
    // Intercept all requests targeting the virtual path /scorm-content/
    if (url.pathname.startsWith('/scorm-content/')) {
        event.respondWith(
            (async () => {
                try {
                    const zip = await getZip();
                    
                    // Extract relative path from URL (e.g. /scorm-content/index.html -> index.html)
                    let filePath = url.pathname.substring('/scorm-content/'.length);
                    filePath = decodeURIComponent(filePath);
                    
                    // Handle directory-like requests (e.g. "/" -> "index.html")
                    if (filePath === '' || filePath.endsWith('/')) {
                        filePath += 'index.html';
                    }
                    
                    const file = zip.file(filePath);
                    if (!file) {
                        console.warn(`[SW] File not found in ZIP: ${filePath}`);
                        return new Response(`File not found in SCORM ZIP: ${filePath}`, {
                            status: 404,
                            statusText: 'Not Found'
                        });
                    }
                    
                    const blob = await file.async('blob');
                    const ext = filePath.split('.').pop().toLowerCase();
                    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
                    
                    return new Response(blob, {
                        headers: {
                            'Content-Type': contentType,
                            'Access-Control-Allow-Origin': '*',
                            'Cache-Control': 'no-store'
                        }
                    });
                } catch (err) {
                    console.error('[SW] Error fetching file from ZIP:', err);
                    return new Response(`Error loading file from ZIP: ${err.message}`, {
                        status: 500,
                        statusText: 'Internal Server Error'
                    });
                }
            })()
        );
    }
});
