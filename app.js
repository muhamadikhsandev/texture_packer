/**
 * Solar2D Sprite Studio - Texture Packer & Auto Slicer
 * High-Performance Client-Side Application
 */

(function () {
    'use strict';

    // DOM Elements
    const el = {
        imageInput: document.getElementById('imageInput'),
        dropzone: document.getElementById('dropzone'),
        dropzoneLabel: document.getElementById('dropzoneLabel'),
        baseNameInput: document.getElementById('baseNameInput'),
        colsRow: document.getElementById('colsRow'),
        colsInput: document.getElementById('colsInput'),
        
        modeBtns: document.querySelectorAll('.segment-btn'),
        sliceBtns: document.querySelectorAll('.sub-btn'),
        
        btnTplNumbers: document.getElementById('btnTplNumbers'),
        btnTplSplit: document.getElementById('btnTplSplit'),
        
        listCard: document.getElementById('listCard'),
        spriteListContainer: document.getElementById('spriteListContainer'),
        btnResetClicks: document.getElementById('btnResetClicks'),
        
        infoBar: document.getElementById('infoBar'),
        statusText: document.getElementById('statusText'),
        countText: document.getElementById('countText'),
        dimText: document.getElementById('dimText'),
        placeholder: document.getElementById('placeholder'),
        canvas: document.getElementById('previewCanvas'),
        
        btnSaveLua: document.getElementById('btnSaveLua'),
        btnQuickUpdateLua: document.getElementById('btnQuickUpdateLua'),
        btnSaveWebP: document.getElementById('btnSaveWebP'),
        
        editModal: document.getElementById('editModal'),
        modalIdTag: document.getElementById('modalIdTag'),
        modalNameInput: document.getElementById('modalNameInput'),
        btnCancelModal: document.getElementById('btnCancelModal'),
        btnSaveModal: document.getElementById('btnSaveModal'),
        toastContainer: document.getElementById('toastContainer')
    };

    const ctx = el.canvas.getContext('2d');

    // App State
    let currentUploadMode = 'single'; // 'single' | 'multi'
    let currentSliceMode = 'tight';  // 'tight' | 'uniform'
    
    let originalImage = null;
    let rawMultiImages = [];
    let processedMultiImages = [];
    
    let rawBounds = [];
    let processedSlices = [];
    let clickOrderSequence = [];
    let activeEditingSliceId = null;

    // Direct File Handle (File System Access API)
    let luaFileHandle = null;

    // Initialize Event Listeners
    function init() {
        // Upload Mode Segment Buttons
        el.modeBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                el.modeBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentUploadMode = btn.dataset.mode;
                updateUploadModeUI();
                resetState();
            });
        });

        // Slice Mode Segment Buttons
        el.sliceBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                el.sliceBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentSliceMode = btn.dataset.slice;
                if (currentUploadMode === 'multi' && rawMultiImages.length > 0) {
                    reprocessMultiImages();
                } else if (originalImage) {
                    recalculateSlices();
                }
            });
        });

        // File Selection & Drag-and-Drop
        el.imageInput.addEventListener('change', handleFileSelection);
        
        ['dragenter', 'dragover'].forEach(name => {
            el.dropzone.addEventListener(name, (e) => {
                e.preventDefault();
                el.dropzone.classList.add('drag-active');
            });
        });
        ['dragleave', 'drop'].forEach(name => {
            el.dropzone.addEventListener(name, (e) => {
                e.preventDefault();
                el.dropzone.classList.remove('drag-active');
            });
        });
        el.dropzone.addEventListener('drop', (e) => {
            const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
            if (files.length > 0) {
                processFiles(files);
            }
        });

        // Inputs
        el.colsInput.addEventListener('change', () => {
            if (el.colsInput.value < 1) el.colsInput.value = 1;
            if (currentUploadMode === 'multi' && rawMultiImages.length > 0) {
                reprocessMultiImages();
            }
        });

        el.baseNameInput.addEventListener('input', applyGlobalNameChange);
        el.btnResetClicks.addEventListener('click', resetClickSort);

        // Quick Preset Templates
        el.btnTplNumbers.addEventListener('click', () => applyNamingTemplate('numbers'));
        el.btnTplSplit.addEventListener('click', () => applyNamingTemplate('split'));

        // Canvas Click for Ordering
        el.canvas.addEventListener('click', handleCanvasClick);

        // Modal Actions
        el.btnCancelModal.addEventListener('click', closeModal);
        el.btnSaveModal.addEventListener('click', saveModalData);
        el.editModal.addEventListener('click', (e) => { if (e.target === el.editModal) closeModal(); });
        el.modalNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveModalData(); });

        // Export Actions
        el.btnSaveLua.addEventListener('click', saveLuaWithPicker);
        el.btnQuickUpdateLua.addEventListener('click', quickUpdateLua);
        el.btnSaveWebP.addEventListener('click', downloadWebP);

        updateUploadModeUI();
    }

    function updateUploadModeUI() {
        if (currentUploadMode === 'single') {
            el.imageInput.removeAttribute('multiple');
            el.dropzoneLabel.textContent = "Pilih Single Sprite Sheet";
            el.colsRow.classList.add('hidden');
        } else {
            el.imageInput.setAttribute('multiple', 'multiple');
            el.dropzoneLabel.textContent = "Tambah Gambar Satuan (Multi)";
            el.colsRow.classList.remove('hidden');
        }
    }

    function resetState() {
        originalImage = null;
        rawMultiImages = [];
        processedMultiImages = [];
        rawBounds = [];
        processedSlices = [];
        clickOrderSequence = [];
        luaFileHandle = null;
        hidePanels();
    }

    function handleFileSelection(e) {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        processFiles(files);
        el.imageInput.value = '';
    }

    function processFiles(files) {
        el.statusText.textContent = "Memproses...";
        el.infoBar.classList.remove('hidden');

        if (currentUploadMode === 'single') {
            clickOrderSequence = [];
            processSingleSheet(files[0]);
        } else {
            processMultiImages(files);
        }
    }

    // Process Single Sprite Sheet (Instant via ObjectURL)
    function processSingleSheet(file) {
        const objectUrl = URL.createObjectURL(file);
        const fileNameWithoutExt = file.name ? file.name.replace(/\.[^/.]+$/, "") : "sprite";

        // Set baseNameInput to original file name
        if (fileNameWithoutExt) {
            el.baseNameInput.value = fileNameWithoutExt;
        }

        const img = new Image();
        img.onload = function () {
            URL.revokeObjectURL(objectUrl);
            originalImage = img;
            rawMultiImages = [];
            processedMultiImages = [];
            
            el.canvas.width = img.width;
            el.canvas.height = img.height;
            
            ctx.drawImage(img, 0, 0);
            const imgData = ctx.getImageData(0, 0, el.canvas.width, el.canvas.height);
            
            rawBounds = detectSpriteBounds(imgData);
            rawBounds.forEach((box, idx) => {
                box.sourceName = `${fileNameWithoutExt}_${idx + 1}`;
            });

            recalculateSlices(true);
        };
        img.src = objectUrl;
    }

    // Ultra-Fast Auto Crop Alpha Trim for Multi Images using Uint32Array
    function getCroppedCanvas(img) {
        const tempCanvas = document.createElement('canvas');
        const w = img.width;
        const h = img.height;
        tempCanvas.width = w;
        tempCanvas.height = h;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(img, 0, 0);

        const imgData = tempCtx.getImageData(0, 0, w, h);
        const data32 = new Uint32Array(imgData.data.buffer);

        let minY = -1, maxY = -1, minX = w, maxX = -1;

        // Top bound (minY)
        for (let y = 0; y < h; y++) {
            const rowOffset = y * w;
            for (let x = 0; x < w; x++) {
                if ((data32[rowOffset + x] >>> 24) > 10) {
                    minY = y;
                    break;
                }
            }
            if (minY !== -1) break;
        }

        if (minY === -1) {
            return { canvas: tempCanvas, w: w, h: h };
        }

        // Bottom bound (maxY)
        for (let y = h - 1; y >= minY; y--) {
            const rowOffset = y * w;
            for (let x = 0; x < w; x++) {
                if ((data32[rowOffset + x] >>> 24) > 10) {
                    maxY = y;
                    break;
                }
            }
            if (maxY !== -1) break;
        }

        // Left & Right bounds (minX, maxX)
        for (let y = minY; y <= maxY; y++) {
            const rowOffset = y * w;
            for (let x = 0; x < w; x++) {
                if ((data32[rowOffset + x] >>> 24) > 10) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                }
            }
        }

        const cropW = (maxX - minX) + 1;
        const cropH = (maxY - minY) + 1;

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = cropW;
        cropCanvas.height = cropH;
        const cropCtx = cropCanvas.getContext('2d');
        cropCtx.drawImage(tempCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

        return { canvas: cropCanvas, w: cropW, h: cropH };
    }

    // Process Multi Images Grid (Instant via ObjectURL)
    function processMultiImages(files) {
        originalImage = null;
        let loadedCount = 0;
        const startId = rawMultiImages.length;

        files.forEach((file, index) => {
            const objectUrl = URL.createObjectURL(file);
            const img = new Image();
            img.onload = function () {
                URL.revokeObjectURL(objectUrl);
                rawMultiImages.push({
                    id: startId + index + 1,
                    rawImg: img,
                    fileName: file.name.replace(/\.[^/.]+$/, ""),
                    rawW: img.width,
                    rawH: img.height
                });
                loadedCount++;
                if (loadedCount === files.length) {
                    rawMultiImages.sort((a, b) => a.id - b.id);
                    reprocessMultiImages();
                }
            };
            img.src = objectUrl;
        });
    }

    function reprocessMultiImages() {
        processedMultiImages = [];

        rawMultiImages.forEach(item => {
            if (currentSliceMode === 'tight') {
                const cropped = getCroppedCanvas(item.rawImg);
                processedMultiImages.push({
                    id: item.id,
                    img: cropped.canvas,
                    fileName: item.fileName,
                    w: cropped.w,
                    h: cropped.h
                });
            } else {
                processedMultiImages.push({
                    id: item.id,
                    img: item.rawImg,
                    fileName: item.fileName,
                    w: item.rawW,
                    h: item.rawH
                });
            }
        });

        packMultiImagesToCanvas();
    }

    function packMultiImagesToCanvas() {
        if (processedMultiImages.length === 0) return;

        let maxW = 0, maxH = 0;
        processedMultiImages.forEach(item => {
            if (item.w > maxW) maxW = item.w;
            if (item.h > maxH) maxH = item.h;
        });

        const gap = 8;
        const total = processedMultiImages.length;
        const cols = parseInt(el.colsInput.value) || 4;
        const rows = Math.ceil(total / cols);

        el.canvas.width = cols * (maxW + gap);
        el.canvas.height = rows * (maxH + gap);

        ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);

        rawBounds = [];
        processedMultiImages.forEach((item, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const cellX = c * (maxW + gap);
            const cellY = r * (maxH + gap);

            const drawX = cellX + Math.floor((maxW - item.w) / 2);
            const drawY = cellY + Math.floor((maxH - item.h) / 2);

            ctx.drawImage(item.img, drawX, drawY, item.w, item.h);

            rawBounds.push({
                x: drawX,
                y: drawY,
                w: item.w,
                h: item.h,
                sourceName: item.fileName
            });
        });

        clickOrderSequence = rawBounds.map((_, idx) => idx + 1);
        recalculateSlices(false);
    }

    // Recalculate Bounding Boxes & Slices
    function recalculateSlices(isNewSheet = false) {
        if (rawBounds.length === 0) {
            hidePanels();
            return;
        }

        const baseName = el.baseNameInput.value.trim() || 'sprite';

        if (currentUploadMode === 'multi') {
            processedSlices = rawBounds.map((box, idx) => {
                const defaultName = box.sourceName || `${baseName}_${idx + 1}`;
                const existingName = (processedSlices[idx] && processedSlices[idx].customName)
                    ? processedSlices[idx].customName
                    : defaultName;
                return {
                    ...box,
                    originalId: idx + 1,
                    customName: existingName,
                    customOrder: idx + 1
                };
            });
        } else if (currentSliceMode === 'tight') {
            processedSlices = rawBounds.map((box, idx) => {
                const defaultName = box.sourceName || `${baseName}_${idx + 1}`;
                const existingName = (!isNewSheet && processedSlices[idx] && processedSlices[idx].customName)
                    ? processedSlices[idx].customName
                    : defaultName;
                const existingOrder = (!isNewSheet && processedSlices[idx]) ? processedSlices[idx].customOrder : null;
                return { ...box, originalId: idx + 1, customName: existingName, customOrder: existingOrder };
            });
        } else {
            let maxW = 0, maxH = 0;
            rawBounds.forEach(box => {
                if (box.w > maxW) maxW = box.w;
                if (box.h > maxH) maxH = box.h;
            });

            processedSlices = rawBounds.map((box, idx) => {
                const defaultName = box.sourceName || `${baseName}_${idx + 1}`;
                const existingName = (!isNewSheet && processedSlices[idx] && processedSlices[idx].customName)
                    ? processedSlices[idx].customName
                    : defaultName;
                const existingOrder = (!isNewSheet && processedSlices[idx]) ? processedSlices[idx].customOrder : null;

                const centerX = box.x + (box.w / 2);
                const centerY = box.y + (box.h / 2);
                let newX = Math.floor(centerX - (maxW / 2));
                let newY = Math.floor(centerY - (maxH / 2));

                if (newX < 0) newX = 0;
                if (newY < 0) newY = 0;
                if (newX + maxW > el.canvas.width) newX = el.canvas.width - maxW;
                if (newY + maxH > el.canvas.height) newY = el.canvas.height - maxH;

                return {
                    originalId: idx + 1, x: newX, y: newY, w: maxW, h: maxH,
                    customName: existingName, customOrder: existingOrder
                };
            });
        }

        if (clickOrderSequence.length > 0) {
            applyClickSequenceOrdering();
        }

        el.placeholder.classList.add('hidden');
        el.canvas.classList.remove('hidden');
        el.listCard.classList.remove('hidden');
        
        el.btnSaveLua.disabled = false;
        el.btnQuickUpdateLua.disabled = false;
        el.btnSaveWebP.disabled = false;

        el.statusText.textContent = "Selesai";
        el.countText.textContent = `${processedSlices.length} Frame`;
        el.dimText.textContent = `${el.canvas.width} x ${el.canvas.height} px`;

        renderSpriteList();
        renderCanvasPreview();
    }

    // High-Performance BFS Connected Component Detection for Autocrop
    function detectSpriteBounds(imgData) {
        const width = imgData.width;
        const height = imgData.height;
        const data = imgData.data;
        const totalPixels = width * height;
        const visited = new Uint8Array(totalPixels);
        const detectedBounds = [];

        // Pre-allocate flat TypedArray queues to eliminate GC pressure and achieve O(1) ops
        const qX = new Int32Array(totalPixels);
        const qY = new Int32Array(totalPixels);

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                // Check non-transparent pixel (alpha > 10)
                if (data[idx * 4 + 3] > 10 && !visited[idx]) {
                    let minX = x, maxX = x, minY = y, maxY = y;
                    
                    let head = 0;
                    let tail = 0;
                    
                    qX[tail] = x;
                    qY[tail] = y;
                    tail++;
                    visited[idx] = 1;

                    while (head < tail) {
                        const cx = qX[head];
                        const cy = qY[head];
                        head++;

                        if (cx < minX) minX = cx;
                        if (cx > maxX) maxX = cx;
                        if (cy < minY) minY = cy;
                        if (cy > maxY) maxY = cy;

                        // Check 4 adjacent directions without object/array allocation
                        // Right
                        if (cx + 1 < width) {
                            const nIdx = cy * width + (cx + 1);
                            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
                                visited[nIdx] = 1;
                                qX[tail] = cx + 1;
                                qY[tail] = cy;
                                tail++;
                            }
                        }
                        // Left
                        if (cx - 1 >= 0) {
                            const nIdx = cy * width + (cx - 1);
                            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
                                visited[nIdx] = 1;
                                qX[tail] = cx - 1;
                                qY[tail] = cy;
                                tail++;
                            }
                        }
                        // Down
                        if (cy + 1 < height) {
                            const nIdx = (cy + 1) * width + cx;
                            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
                                visited[nIdx] = 1;
                                qX[tail] = cx;
                                qY[tail] = cy + 1;
                                tail++;
                            }
                        }
                        // Up
                        if (cy - 1 >= 0) {
                            const nIdx = (cy - 1) * width + cx;
                            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
                                visited[nIdx] = 1;
                                qX[tail] = cx;
                                qY[tail] = cy - 1;
                                tail++;
                            }
                        }
                    }
                    detectedBounds.push({ x: minX, y: minY, w: (maxX - minX) + 1, h: (maxY - minY) + 1 });
                }
            }
        }
        return detectedBounds;
    }

    // Canvas Interactive Click Handling
    function handleCanvasClick(e) {
        if (processedSlices.length === 0) return;

        const rect = el.canvas.getBoundingClientRect();
        const scaleX = el.canvas.width / rect.width;
        const scaleY = el.canvas.height / rect.height;

        const clickX = (e.clientX - rect.left) * scaleX;
        const clickY = (e.clientY - rect.top) * scaleY;

        const clickedObj = processedSlices.find(box =>
            clickX >= box.x && clickX <= (box.x + box.w) &&
            clickY >= box.y && clickY <= (box.y + box.h)
        );

        if (clickedObj) {
            const targetId = clickedObj.originalId;
            const existingIdx = clickOrderSequence.indexOf(targetId);
            const baseName = el.baseNameInput.value.trim() || 'sprite';

            if (existingIdx > -1) {
                clickOrderSequence.splice(existingIdx, 1);
                clickedObj.customName = "";
            } else {
                clickOrderSequence.push(targetId);
                if (!clickedObj.customName) {
                    clickedObj.customName = `${baseName}_${clickOrderSequence.length}`;
                }
            }

            applyClickSequenceOrdering();
            renderSpriteList();
            renderCanvasPreview();
        }
    }

    function applyClickSequenceOrdering() {
        processedSlices.forEach(box => {
            const clickPos = clickOrderSequence.indexOf(box.originalId);
            if (clickPos > -1) {
                box.customOrder = clickPos + 1;
            } else {
                box.customOrder = null;
            }
        });
    }

    // Render Sprite List in Sidebar (Batch DOM rendering via DocumentFragment)
    function renderSpriteList() {
        el.spriteListContainer.innerHTML = '';
        const fragment = document.createDocumentFragment();

        const sortedDisplay = [...processedSlices].sort((a, b) => {
            if (a.customOrder === null && b.customOrder === null) return a.originalId - b.originalId;
            if (a.customOrder === null) return 1;
            if (b.customOrder === null) return -1;
            return a.customOrder - b.customOrder;
        });

        sortedDisplay.forEach(box => {
            const isActivated = box.customOrder !== null;
            
            const item = document.createElement('div');
            item.className = `sprite-item ${isActivated ? 'active' : ''}`;

            const orderDiv = document.createElement('div');
            orderDiv.className = 'sprite-order';
            orderDiv.textContent = isActivated ? box.customOrder : '-';

            const idSpan = document.createElement('span');
            idSpan.className = 'sprite-id';
            idSpan.textContent = `#${box.originalId}`;

            const nameBox = document.createElement('div');
            nameBox.className = 'sprite-name-box';

            const nameText = document.createElement('span');
            nameText.className = `sprite-name-text ${!isActivated || !box.customName ? 'placeholder' : ''}`;
            if (isActivated) {
                nameText.textContent = box.customName || '(Beri Nama)';
            } else {
                nameText.textContent = '(Belum dipilih)';
            }

            nameBox.appendChild(nameText);

            if (isActivated) {
                const editBtn = document.createElement('button');
                editBtn.className = 'edit-btn';
                editBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
                editBtn.onclick = (e) => {
                    e.stopPropagation();
                    openEditModal(box.originalId);
                };
                nameBox.appendChild(editBtn);
                nameBox.onclick = () => openEditModal(box.originalId);
            }

            item.appendChild(orderDiv);
            item.appendChild(idSpan);
            item.appendChild(nameBox);
            fragment.appendChild(item);
        });

        el.spriteListContainer.appendChild(fragment);
    }

    // Render Canvas Visual Bounding Boxes & Badges
    function renderCanvasPreview() {
        if (rawBounds.length === 0) return;

        ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);

        if (currentUploadMode === 'single' && originalImage) {
            ctx.drawImage(originalImage, 0, 0);
        } else if (currentUploadMode === 'multi') {
            processedMultiImages.forEach((item, idx) => {
                const box = rawBounds[idx];
                if (box) {
                    ctx.drawImage(item.img, box.x, box.y, box.w, box.h);
                }
            });
        }

        ctx.lineWidth = Math.max(2, Math.floor(el.canvas.width / 500));
        const fontScale = Math.max(12, Math.floor(el.canvas.width / 52));
        ctx.font = `bold ${fontScale}px sans-serif`;

        processedSlices.forEach(box => {
            const isActivated = box.customOrder !== null;

            ctx.strokeStyle = isActivated ? '#06b6d4' : 'rgba(100, 116, 139, 0.35)';
            ctx.strokeRect(box.x, box.y, box.w, box.h);

            if (isActivated) {
                const labelText = `#${box.customOrder} - ${box.customName || 'frame'}`;
                ctx.save();
                ctx.fillStyle = 'rgba(6, 182, 212, 0.9)';
                const textWidth = ctx.measureText(labelText).width;
                ctx.fillRect(box.x + 2, box.y + 4, textWidth + 8, fontScale + 4);
                ctx.restore();

                ctx.fillStyle = '#041018';
                ctx.fillText(labelText, box.x + 6, box.y + fontScale + 1);
            }
        });
    }

    // Modal Edit Name
    function openEditModal(originalId) {
        const target = processedSlices.find(o => o.originalId === originalId);
        if (!target || target.customOrder === null) return;

        activeEditingSliceId = originalId;
        el.modalIdTag.textContent = `ID: #${target.originalId} (Frame #${target.customOrder})`;
        el.modalNameInput.value = target.customName || '';

        el.editModal.classList.remove('hidden');
        setTimeout(() => el.modalNameInput.focus(), 50);
    }

    function closeModal() {
        el.editModal.classList.add('hidden');
        activeEditingSliceId = null;
    }

    function saveModalData() {
        if (activeEditingSliceId !== null) {
            const target = processedSlices.find(o => o.originalId === activeEditingSliceId);
            if (target) {
                target.customName = el.modalNameInput.value.trim();
                renderSpriteList();
                renderCanvasPreview();
            }
        }
        closeModal();
    }

    function resetClickSort() {
        clickOrderSequence = [];
        processedSlices.forEach(box => {
            box.customOrder = null;
            box.customName = box.sourceName || "";
        });
        renderSpriteList();
        renderCanvasPreview();
    }

    function applyGlobalNameChange() {
        if (processedSlices.length === 0) return;

        // Preserve uploaded file names (sourceName); do not overwrite them when prefix changes
        processedSlices.forEach(box => {
            if (!box.sourceName && box.customOrder !== null) {
                const baseName = el.baseNameInput.value.trim() || 'sprite';
                box.customName = `${baseName}_${box.customOrder}`;
            }
        });

        renderSpriteList();
        renderCanvasPreview();
    }

    function applyNamingTemplate(type) {
        if (processedSlices.length === 0 || clickOrderSequence.length === 0) return;

        const activeSlices = processedSlices.filter(o => o.customOrder !== null)
            .sort((a, b) => a.customOrder - b.customOrder);

        const baseName = el.baseNameInput.value.trim() || 'sprite';
        const total = activeSlices.length;
        const half = Math.ceil(total / 2);

        activeSlices.forEach((obj, idx) => {
            const orderNum = String(idx + 1).padStart(2, '0');
            const mainObj = processedSlices.find(o => o.originalId === obj.originalId);
            if (!mainObj) return;

            if (type === 'numbers') {
                mainObj.customName = `${baseName}_${orderNum}`;
            } else if (type === 'split') {
                if (idx < half) {
                    const subIdx = String(idx + 1).padStart(2, '0');
                    mainObj.customName = `${baseName}_a_${subIdx}`;
                } else {
                    const subIdx = String(idx - half + 1).padStart(2, '0');
                    mainObj.customName = `${baseName}_b_${subIdx}`;
                }
            }
        });

        renderSpriteList();
        renderCanvasPreview();
    }

    // Solar2D Lua Exporter
    function generateSolar2DLua() {
        const activeSlices = processedSlices.filter(o => o.customOrder !== null)
            .sort((a, b) => a.customOrder - b.customOrder);

        if (activeSlices.length === 0) {
            showToast('Silakan pilih minimal satu frame sprite terlebih dahulu!', 'error');
            return null;
        }

        const baseName = (el.baseNameInput.value.trim() || 'sprite').toLowerCase();
        const baseNameUpper = baseName.toUpperCase();

        let lua = `-- ====================================================================\n`;
        lua += `-- SOLAR2D SPRITE SHEET DATA - ${baseNameUpper}\n`;
        lua += `-- Generated via Solar2D Sprite Studio\n`;
        lua += `-- Date: ${new Date().toLocaleString('id-ID')}\n`;
        lua += `-- ====================================================================\n\n`;
        lua += `local M = {}\n\n`;
        lua += `-- Indeks Frame Ekspresi / Animasi\n`;

        activeSlices.forEach((box, idx) => {
            const frameKey = (box.customName || `${baseName}_${idx + 1}`).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            lua += `M.FRAME_${frameKey} = ${idx + 1}\n`;
        });

        lua += `\n-- Mapping Nama Frame -> Indeks\n`;
        lua += `M.frameNameToIndex = {\n`;
        activeSlices.forEach((box, idx) => {
            const frameName = (box.customName || `${baseName}_${idx + 1}`).toLowerCase();
            const frameKey = frameName.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            lua += `    ["${frameName}"] = M.FRAME_${frameKey},\n`;
        });
        lua += `}\n\n`;

        lua += `-- Mapping Indeks -> Nama Label\n`;
        lua += `M.frameIndexToName = {\n`;
        activeSlices.forEach((box, idx) => {
            const labelName = (box.customName || `${baseName}_${idx + 1}`).toUpperCase().replace(/_/g, ' ');
            lua += `    [${idx + 1}] = "${labelName}",\n`;
        });
        lua += `}\n\n`;

        lua += `-- Koordinat Potongan Sprite Sheet untuk graphics.newImageSheet()\n`;
        lua += `M.sheetOptions = {\n`;
        lua += `    frames = {\n`;
        activeSlices.forEach((box) => {
            const nameStr = (box.customName || `${baseName}_${box.customOrder}`).toLowerCase();
            lua += `        { name = "${nameStr}", x = ${box.x}, y = ${box.y}, width = ${box.w}, height = ${box.h} },\n`;
        });
        lua += `    },\n`;
        lua += `    sheetContentWidth  = ${el.canvas.width},\n`;
        lua += `    sheetContentHeight = ${el.canvas.height},\n`;
        lua += `}\n\n`;

        lua += `-- Path file texture (dapat sesuaikan loader asset Anda)\n`;
        lua += `local assets = require("modules.core.asset_loader")\n`;
        lua += `M.textureFile = assets.spriteFace("${baseName}", "${baseName}_sheet")\n\n`;
        lua += `return M\n`;

        return lua;
    }

    // Direct File System Access API Save (Choose location or overwrite)
    async function saveLuaWithPicker() {
        const luaContent = generateSolar2DLua();
        if (!luaContent) return;

        const baseName = (el.baseNameInput.value.trim() || 'sprite').toLowerCase();
        const defaultFilename = `${baseName}_sheet.lua`;

        try {
            if ('showSaveFilePicker' in window) {
                luaFileHandle = await window.showSaveFilePicker({
                    suggestedName: defaultFilename,
                    types: [{
                        description: 'Solar2D Lua Module',
                        accept: { 'text/x-lua': ['.lua'] }
                    }]
                });

                const writable = await luaFileHandle.createWritable();
                await writable.write(luaContent);
                await writable.close();

                showToast(`File ${luaFileHandle.name} berhasil disimpan!`);
            } else {
                fallbackDownload(luaContent, defaultFilename, 'text/x-lua');
                showToast(`File ${defaultFilename} didownload!`);
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                fallbackDownload(luaContent, defaultFilename, 'text/x-lua');
            }
        }
    }

    // Instant Quick Update without File Picker
    async function quickUpdateLua() {
        const luaContent = generateSolar2DLua();
        if (!luaContent) return;

        const baseName = (el.baseNameInput.value.trim() || 'sprite').toLowerCase();
        const defaultFilename = `${baseName}_sheet.lua`;

        if (luaFileHandle && 'createWritable' in luaFileHandle) {
            try {
                const writable = await luaFileHandle.createWritable();
                await writable.write(luaContent);
                await writable.close();
                showToast(`Update sukses! File ${luaFileHandle.name} diperbarui langsung.`, 'success');
                return;
            } catch (err) {
                console.warn('Direct file update failed, prompting picker', err);
            }
        }

        // Fallback to picker if no saved file handle yet
        saveLuaWithPicker();
    }

    // Download WebP Texture Sheet
    function downloadWebP() {
        const baseName = (el.baseNameInput.value.trim() || 'sprite').toLowerCase();
        const cleanCanvas = document.createElement('canvas');
        cleanCanvas.width = el.canvas.width;
        cleanCanvas.height = el.canvas.height;
        const cleanCtx = cleanCanvas.getContext('2d');

        if (currentUploadMode === 'single' && originalImage) {
            cleanCtx.drawImage(originalImage, 0, 0);
        } else if (currentUploadMode === 'multi') {
            processedMultiImages.forEach((item, idx) => {
                const box = rawBounds[idx];
                if (box) {
                    cleanCtx.drawImage(item.img, box.x, box.y, box.w, box.h);
                }
            });
        }

        cleanCanvas.toBlob(async function (blob) {
            const fileName = `${baseName}_sheet.webp`;
            try {
                if ('showSaveFilePicker' in window) {
                    const handle = await window.showSaveFilePicker({
                        suggestedName: fileName,
                        types: [{
                            description: 'WebP Image Sheet',
                            accept: { 'image/webp': ['.webp'] }
                        }]
                    });
                    const writable = await handle.createWritable();
                    await writable.write(blob);
                    await writable.close();
                    showToast(`File image ${handle.name} berhasil disimpan!`);
                } else {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast(`WebP image ${fileName} didownload!`);
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    a.click();
                    URL.revokeObjectURL(url);
                }
            }
        }, 'image/webp', 0.95);
    }

    function fallbackDownload(content, filename, type) {
        const blob = new Blob([content], { type: type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function hidePanels() {
        el.canvas.classList.add('hidden');
        el.placeholder.classList.remove('hidden');
        el.listCard.classList.add('hidden');
        el.infoBar.classList.add('hidden');
        el.btnSaveLua.disabled = true;
        el.btnQuickUpdateLua.disabled = true;
        el.btnSaveWebP.disabled = true;
    }

    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> <span>${message}</span>`;
        el.toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(10px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // Run Initialization
    document.addEventListener('DOMContentLoaded', init);

})();
