window.addEventListener('view-ready', event => {
    const { util, view } = event.detail;

    function loadImage(imgPath, imgName) {
        view.updateNextPrevMenuItems(false, false);
        util.updateTitle("Loading.");
        util.loadImage(imgPath, {
            orientation: true,
            canvas: useCanvas
        }).then(data => {
            view.displayedImage = data.image;
            currentImageHeight = data.originalHeight;
            currentImageWidth = data.originalWidth;
            scaleCanvas();
            util.updateTitle(imgName);
            updateNextPrevMenuItems();
        }).catch(r => {
            view.displayedImage = null;
            util.updateTitle("Error loading the image.");
            updateNextPrevMenuItems();
        });
    }

    function loadCurrentImage() {
        if (fileIndexInRange(currentImageIndex)) {
            loadImage(
                images[currentImageIndex], 
                fileNames[currentImageIndex]
            );
        } else {
            util.updateTitle("Nothing to view.");
            updateNextPrevMenuItems();
        }
    }

    function scaleCanvas() {
        if (view.displayedImage == null) {
            return; // No calculation if no image is displayed currently
        } else if (autoFitSize) {
            scaleCanvasToContain();
        }

        view.autoFitSize = autoFitSize;
        applyCanvasScaling();
    }

    function scaleCanvasToContain() {
        const containerRect = view.imageContainerBoundingRect;
        const availableWidth  = containerRect.width;
        const availableHeight = containerRect.height;
    
        let scalingRatio = availableWidth / currentImageWidth;
        let scaledHeight = currentImageHeight * scalingRatio;
    
        if (scaledHeight > availableHeight) {
            scalingRatio = availableHeight / currentImageHeight;
        }

        currentCanvasScale = scalingRatio;
    }

    function applyCanvasScaling() {
        view.displayedImage.style.width  = (currentImageWidth  * currentCanvasScale) + "px";
        view.displayedImage.style.height = (currentImageHeight * currentCanvasScale) + "px";
    }

    function zoomCanvas(event) {
        const image = view.displayedImage;
        if (!image) return;

        const before = image.getBoundingClientRect();
        const scrollAmount = event.deltaY / 90;
        const inverse = -1;
        applyZoom(inverse * scrollAmount * zoomDelta);
        if (!before.width || !before.height) return;

        // Keep the same point of the image under the pointer. The browser
        // clamps scrolling to each axis and the grid centers images that fit.
        const x = (event.clientX - before.left) / before.width;
        const y = (event.clientY - before.top) / before.height;
        const after = image.getBoundingClientRect();
        event.currentTarget.scrollBy(
            after.left + x * after.width - event.clientX,
            after.top + y * after.height - event.clientY
        );
    }

    function applyZoom(amount) {
        autoFitSize = false;
        currentCanvasScale += amount;

        if (currentCanvasScale < 0) {
            currentCanvasScale = 0
        }

        scaleCanvas();
    }

    function mouseWheel(event) {
        if (ctrlKeyDown) {
            zoomCanvas(event);
            event.preventDefault();
        }
    }

    function keyDown(event) {
        if (event.keyCode === 17) {
            ctrlKeyDown = true;
        }
    }
    
    function keyUp(event) {
        if (event.keyCode === 17) {
            ctrlKeyDown = false;
        }
    }

    function deleteCurrentImage() {
        if (!fileIndexInRange(currentImageIndex)) return;

        const fileToDelete = imagesNotEncoded[currentImageIndex];
        const res = util.moveToTrash(fileToDelete);

        if (!res || !res.ok) {
            util.updateTitle('Error deleting file: ' + (res && res.error ? res.error : 'unknown'));
            return;
        }

        // Remove from lists
        images.splice(currentImageIndex, 1);
        fileNames.splice(currentImageIndex, 1);
        imagesNotEncoded.splice(currentImageIndex, 1);

        // Adjust index
        if (currentImageIndex >= images.length) {
            currentImageIndex = images.length - 1;
        }

        loadCurrentImage();
    }

    function scanFiles(files) {
        let supportedFiles = files.filter(util.isImage);

        // If only one file is given, add everything else in the same dir as well.
        if (supportedFiles.length === 1) {
            const f = supportedFiles[0];
            const otherFiles = util.getAllFilesInSameDir(f);
            supportedFiles = otherFiles.filter(util.isImage);

            if (supportedFiles.indexOf(f) >= 0) {
                currentImageIndex = supportedFiles.indexOf(f);
            } else {
                supportedFiles.unshift(f);
            }
        }

        const fileNames = supportedFiles.map(v => util.getFileName(v));
        const fileURLs  = supportedFiles.map(util.getAbsolutePath);
        const fileURLEncoded = fileURLs.map(util.handleSlashes).map(util.encodeChars);

        return {
            names: fileNames,
            urls: fileURLEncoded,
            urlsNotEncoded: fileURLs
        };
    }
    
    function switchImage(newIndex) {
        if (fileIndexInRange(newIndex)) {
            currentImageIndex = newIndex;
            loadCurrentImage();
        }
    }

    function updateNextPrevMenuItems() {
        const prevInRange = fileIndexInRange(currentImageIndex - 1);
        const nextInRange = fileIndexInRange(currentImageIndex + 1);
        const deleteEnabled = images && images.length > 0;
        view.updateNextPrevMenuItems(prevInRange, nextInRange, deleteEnabled);
    }
    
    function fileIndexInRange(index) {
        return (index >= 0) && (index < images.length);
    }


    let images, fileNames, imagesNotEncoded
        useCanvas = false, 
        ctrlKeyDown = false,
        autoFitSize = true,
        zoomDelta = .01,
        currentCanvasScale = 1,
        currentImageIndex  = 0,
        currentImageWidth  = 0,
        currentImageHeight = 0;

    (function parseArguments() {
        const supportedFilesFromArguments = scanFiles(util.arguments);
        images = supportedFilesFromArguments.urls;
        fileNames = supportedFilesFromArguments.names;
        imagesNotEncoded = supportedFilesFromArguments.urlsNotEncoded;
    })();

    updateNextPrevMenuItems();
    loadCurrentImage();

    window.addEventListener('resize', scaleCanvas);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    view.addWheelHandler(mouseWheel);

    const channelListeners = {
        switchToNextImage() {
            switchImage(currentImageIndex + 1);
        },

        switchToPrevImage() {
            switchImage(currentImageIndex - 1);
        },

        copyImgToClipboard() {
            util.writeImgToClipboard(imagesNotEncoded[currentImageIndex]);
        },
        
        toggleCanvasMode() {
            useCanvas = !useCanvas;

            // Manually toggle the visual checkmark in the menu:
            view.useCanvas = useCanvas;

            loadCurrentImage();
        },

        setSizeToSource() {
            autoFitSize = false;
            currentCanvasScale = 1;
            scaleCanvas();
        },

        setSizeToFitWin() {
            autoFitSize = true;
            scaleCanvas();
        },

        zoomIn() {
            applyZoom(zoomDelta);
        },
        
        zoomOut() {
            applyZoom(-zoomDelta);
        }
        ,
        deleteImage() {
            deleteCurrentImage();
        }
    };

    Object.keys(channelListeners).forEach(key => {
        util.ipcRenderer.on(key, channelListeners[key]);
    });
});
