
// ==UserScript==
// @name         ImageFap Gallery Board
// @namespace    ifap-gallery-board
// @version      2.2
// @description  ImageFap gallery board with corrected-source mode and 60-second off-screen image unloading.
// @author       masterofobzene + source-mode adaptation
// @match        https://www.imagefap.com/gallery.php*
// @icon         https://www.imagefap.com/favicon.ico
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      www.imagefap.com
// @connect      imagefap.com
// @run-at       document-end
// @downloadURL  https://github.com/masterofobzene/UserScriptRepo/raw/main/NSFW/ImageFap_Gallery_Board.user.js
// @updateURL    https://github.com/masterofobzene/UserScriptRepo/raw/main/NSFW/ImageFap_Gallery_Board.user.js
// ==/UserScript==

(function () {
    'use strict';

    const SITE = 'https://www.imagefap.com';

    /* =====================================================================
       SHARED FILTER / BLOCK-LIST STATE
       ===================================================================== */

    const hiddenUsersKey = 'imagefap_hidden_users';
    const hideConfigKey = 'imagefap_hide_filters';
    const panelPosKey = 'imagefap_gender_panel_pos';
    const menuCollapsedKey = 'imagefap_menu_collapsed';
    const sessionKey = 'ifap_board_session';
    const sizeFilterKey = 'ifap_size_filters';
    const sourceModeKey = 'ifap_source_mode';

    let hiddenUsers = new Set(GM_getValue(hiddenUsersKey, []));
    let hiddenGalleries = new Set(); // Session-only.

    const DEFAULT_HIDE_CONFIG = {
        women: false,
        couples: false,
        transsexuals: false,
        germany: false,
        belgium: false,
        spain: false,
        france: false
    };

    const DEFAULT_SIZE_FILTER = {
        small: true,
        medium: true,
        large: true,
        unknown: true
    };

    function getHideConfig() {
        return Object.assign({}, DEFAULT_HIDE_CONFIG, GM_getValue(hideConfigKey, {}) || {});
    }

    function setHideConfig(cfg) {
        GM_setValue(hideConfigKey, cfg);
    }

    function getSizeFilter() {
        return Object.assign({}, DEFAULT_SIZE_FILTER, GM_getValue(sizeFilterKey, {}) || {});
    }

    function setSizeFilter(cfg) {
        GM_setValue(sizeFilterKey, cfg);
    }

    function getSourceModeSetting() {
        return !!GM_getValue(sourceModeKey, false);
    }

    function canonicalGalleryUrl(href) {
        if (!href) return null;
        const match = String(href).match(/[?&]gid=(\d+)/);
        return match ? `${SITE}/gallery.php?gid=${match[1]}` : null;
    }

    function shouldHideByFilter(detailRow) {
        const cfg = getHideConfig();
        const sexIcon = detailRow.querySelector('.sex.iconSex');

        const hideGender =
            (cfg.women && sexIcon?.classList.contains('sexW')) ||
            (cfg.couples && sexIcon?.classList.contains('sexC')) ||
            (cfg.transsexuals && sexIcon?.classList.contains('sexS'));

        const flagDiv = detailRow.querySelector('div.country.iconCountry');
        let hideCountry = false;

        if (flagDiv) {
            const style = flagDiv.getAttribute('style') || '';
            hideCountry =
                (cfg.germany && style.includes('/DE.gif')) ||
                (cfg.belgium && style.includes('/BE.gif')) ||
                (cfg.spain && style.includes('/ES.gif')) ||
                (cfg.france && style.includes('/FR.gif'));
        }

        return !!(hideGender || hideCountry);
    }

    function getPicCount(titleRow) {
        const center = titleRow?.querySelector('td > center');
        if (!center) return null;
        const count = parseInt(center.textContent.trim(), 10);
        return Number.isNaN(count) ? null : count;
    }

    function getGalleryUsername(detailRow) {
        if (!detailRow) return null;
        const avatar = detailRow.querySelector('div.avatar');
        const userLink = avatar?.querySelector('a.gal_title');
        return avatar && userLink ? userLink.textContent.trim().toLowerCase() : null;
    }

    function isGalleryHidden(titleRow, detailRow) {
        if (!titleRow) return true;
        if (titleRow.style?.display === 'none') return true;
        if (!detailRow || detailRow.tagName !== 'TR') return false;
        if (detailRow.style?.display === 'none') return true;

        const username = getGalleryUsername(detailRow);
        if (username && hiddenUsers.has(username)) return true;
        if (username && shouldHideByFilter(detailRow)) return true;

        const picCount = getPicCount(titleRow);
        return picCount !== null && picCount < 4;
    }

    function blockUser(username) {
        if (!username) return;
        username = username.trim().toLowerCase();
        if (!username || hiddenUsers.has(username)) return;

        hiddenUsers.add(username);
        GM_setValue(hiddenUsersKey, [...hiddenUsers]);
        console.log(`[ImageFap Board] User blocked: ${username}`);

        hideAllGalleriesForUser(username);
        removeUserFromBoard(username);
    }

    /* =====================================================================
       LIVE-PAGE FILTER PANEL AND NAVIGATION COLLAPSER
       ===================================================================== */

    function createGenderPanel() {
        if (document.getElementById('genderFilterPanel')) return;

        const cfg = getHideConfig();
        const pos = GM_getValue(panelPosKey, { top: 120, right: 10 });
        const panel = document.createElement('div');
        panel.id = 'genderFilterPanel';
        panel.style.cssText = `
            position:fixed; top:${pos.top}px; right:${pos.right}px;
            background:#111; color:#fff; width:170px; font-size:13px;
            z-index:99999; border:1px solid #444; border-radius:6px;
            box-shadow:0 0 6px #000;
        `;
        panel.innerHTML = `
            <div id="panelHeader" style="font-weight:bold;padding:6px 8px;cursor:move;background:#1b1b1b;border-bottom:1px solid #333;">Hide users</div>
            <div style="padding:8px 10px;">
                <label><input type="checkbox" id="hideWomen"> Women</label><br>
                <label><input type="checkbox" id="hideCouples"> Couples</label><br>
                <label><input type="checkbox" id="hideTrans"> Transsexuals</label><br>
                <label><input type="checkbox" id="hideGermany"> Germany</label><br>
                <label><input type="checkbox" id="hideBelgium"> Belgium</label><br>
                <label><input type="checkbox" id="hideSpain"> Spain</label><br>
                <label><input type="checkbox" id="hideFrance"> France</label>
            </div>
        `;
        document.body.appendChild(panel);

        const controls = {
            women: panel.querySelector('#hideWomen'),
            couples: panel.querySelector('#hideCouples'),
            transsexuals: panel.querySelector('#hideTrans'),
            germany: panel.querySelector('#hideGermany'),
            belgium: panel.querySelector('#hideBelgium'),
            spain: panel.querySelector('#hideSpain'),
            france: panel.querySelector('#hideFrance')
        };

        Object.keys(controls).forEach(key => {
            controls[key].checked = !!cfg[key];
            controls[key].addEventListener('change', () => {
                const next = {};
                Object.keys(controls).forEach(k => { next[k] = controls[k].checked; });
                setHideConfig(next);
                applyAll();
            });
        });

        const header = panel.querySelector('#panelHeader');
        let startX = 0;
        let startY = 0;
        let startTop = 0;
        let startRight = 0;
        let dragging = false;

        header.addEventListener('pointerdown', event => {
            dragging = true;
            header.setPointerCapture(event.pointerId);
            startX = event.clientX;
            startY = event.clientY;
            const rect = panel.getBoundingClientRect();
            startTop = rect.top;
            startRight = window.innerWidth - rect.right;
        });

        header.addEventListener('pointermove', event => {
            if (!dragging) return;
            panel.style.top = `${startTop + event.clientY - startY}px`;
            panel.style.right = `${startRight - (event.clientX - startX)}px`;
        });

        const stopDrag = event => {
            if (!dragging) return;
            dragging = false;
            try { header.releasePointerCapture(event.pointerId); } catch (_) { /* no-op */ }
            GM_setValue(panelPosKey, {
                top: parseInt(panel.style.top, 10) || 0,
                right: parseInt(panel.style.right, 10) || 0
            });
        };
        header.addEventListener('pointerup', stopDrag);
        header.addEventListener('pointercancel', stopDrag);
    }

    function applyMenuState() {
        const collapsed = !!GM_getValue(menuCollapsedKey, false);
        document.querySelectorAll('#menuContentWrapper').forEach(wrapper => {
            wrapper.style.display = collapsed ? 'none' : '';
        });
        document.querySelectorAll('#menuToggleHeader').forEach(header => {
            header.innerHTML = `${collapsed ? 'Menu collapsed' : 'Navigation'} <span style="font-size:17px;">${collapsed ? '▶' : '▼'}</span>`;
        });
    }

    function setupMenuCollapser() {
        document.querySelectorAll('#main > center > table > tbody > tr > td:nth-of-type(1)').forEach(leftTd => {
            if (leftTd.querySelector('#menuToggleHeader')) return;

            const header = document.createElement('div');
            header.id = 'menuToggleHeader';
            header.style.cssText = `
                background:#1f1f1f; color:#ddd; padding:10px 12px;
                font-weight:bold; cursor:pointer; border-bottom:2px solid #333;
                display:flex; align-items:center; justify-content:space-between;
                user-select:none;
            `;
            leftTd.insertBefore(header, leftTd.firstChild);

            const wrapper = document.createElement('div');
            wrapper.id = 'menuContentWrapper';
            Array.from(leftTd.children).filter(element => element !== header).forEach(element => {
                wrapper.appendChild(element);
            });
            leftTd.appendChild(wrapper);

            header.addEventListener('click', () => {
                GM_setValue(menuCollapsedKey, !GM_getValue(menuCollapsedKey, false));
                applyMenuState();
            });
        });
        applyMenuState();
    }

    function hideRow(titleRow, detailRow) {
        if (titleRow) titleRow.style.display = 'none';
        if (detailRow) detailRow.style.display = 'none';
    }

    function hideAllGalleriesForUser(username) {
        document.querySelectorAll('div.avatar').forEach(avatar => {
            const link = avatar.querySelector('a.gal_title');
            if (!link || link.textContent.trim().toLowerCase() !== username) return;

            let detailRow = avatar;
            while (detailRow && detailRow.tagName !== 'TR') detailRow = detailRow.parentElement;
            if (!detailRow) return;

            const titleRow = detailRow.previousElementSibling;
            if (titleRow?.tagName === 'TR') hideRow(titleRow, detailRow);
        });
    }

    function processGallery(titleRow) {
        const detailRow = titleRow.nextElementSibling;
        if (!detailRow || detailRow.getAttribute('valign') !== 'top') return;

        const avatar = detailRow.querySelector('div.avatar');
        const userLink = avatar?.querySelector('a.gal_title');
        if (!avatar || !userLink) return;

        if (isGalleryHidden(titleRow, detailRow)) {
            hideRow(titleRow, detailRow);
            return;
        }

        const galLink = titleRow.querySelector('a[href*="gallery.php?gid="]');
        const galUrl = galLink ? canonicalGalleryUrl(galLink.getAttribute('href')) : null;
        if (galUrl && hiddenGalleries.has(galUrl)) {
            hideRow(titleRow, detailRow);
            return;
        }

        if (avatar.querySelector('.ifap-hide-btn, .ifap-hide-gal-btn')) return;

        const blockBtn = document.createElement('span');
        blockBtn.className = 'ifap-hide-btn';
        blockBtn.textContent = '✖';
        blockBtn.title = `Block ${userLink.textContent.trim()} site-wide`;
        blockBtn.style.cssText = `
            position:absolute; top:4px; right:4px; width:24px; height:24px;
            background:rgba(255,0,0,.8); color:#fff; font-weight:bold;
            text-align:center; line-height:24px; border-radius:50%; cursor:pointer;
            z-index:9999;
        `;
        avatar.style.position = 'relative';
        avatar.appendChild(blockBtn);
        blockBtn.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            blockUser(userLink.textContent.trim());
        });

        const hideBtn = document.createElement('span');
        hideBtn.className = 'ifap-hide-gal-btn';
        hideBtn.textContent = '−';
        hideBtn.title = 'Hide this gallery only (this session)';
        hideBtn.style.cssText = `
            position:absolute; top:32px; right:4px; width:24px; height:24px;
            background:rgba(255,204,0,.9); color:#000; font-weight:bold;
            text-align:center; line-height:24px; border-radius:50%; cursor:pointer;
            z-index:9999;
        `;
        avatar.appendChild(hideBtn);
        hideBtn.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            if (galUrl) removeGalleryFromBoard(galUrl);
            hideRow(titleRow, detailRow);
        });
    }

    function applyAll() {
        try {
            createGenderPanel();
            setupMenuCollapser();

            document.querySelectorAll('tr').forEach(row => {
                if (
                    row.querySelector('a[href*="gallery.php?gid="]') ||
                    row.getAttribute('valign') === 'top' ||
                    row.hasAttribute('bgcolor') ||
                    row.style.borderTop?.includes('dotted')
                ) {
                    row.style.display = '';
                }
            });

            document.querySelectorAll('a[href*="gallery.php?gid="]').forEach(anchor => {
                let titleRow = anchor;
                while (titleRow && titleRow.tagName !== 'TR') titleRow = titleRow.parentElement;
                if (titleRow) processGallery(titleRow);
            });
        } catch (error) {
            console.error('[ImageFap Hider] applyAll failed', error);
        }
    }

    let applyTimeout = null;
    const debouncedApplyAll = () => {
        if (applyTimeout) clearTimeout(applyTimeout);
        applyTimeout = setTimeout(applyAll, 150);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', debouncedApplyAll);
    } else {
        debouncedApplyAll();
    }

    new MutationObserver(debouncedApplyAll).observe(document.body, {
        childList: true,
        subtree: true
    });

    /* =====================================================================
       GALLERY BOARD STATE
       ===================================================================== */

    const DELAY_MS = 5000;
    const BATCH_SIZE = 60;
    const MAX_PAGE_ATTEMPTS = 5;
    const RETRY_WAIT_MS = 10000;
    const MAX_SOURCE_BATCHES = 300;

    // Unload images that have remained outside the board viewport for this long.
    const IMAGE_EVICT_AFTER_MS = 60 * 1000;
    const IMAGE_MEMORY_ROOT_MARGIN = '100px';

    const STATES = {
        IDLE: { label: 'Idle', color: '#666666', pulse: false },
        LOADING: { label: 'Loading', color: '#2ecc71', pulse: true },
        THROTTLE: { label: 'Throttling', color: '#f1c40f', pulse: true },
        ERROR: { label: 'Site error', color: '#e74c3c', pulse: true },
        PAUSED: { label: 'Stopped', color: '#95a5a6', pulse: false },
        DONE: { label: 'Done', color: '#3498db', pulse: false }
    };

    let boardImages = [];
    let renderedCount = 0;
    let galleryQueue = [];
    let currentSearchPage = 1;
    let lastSearchPageUrl = '';
    let noMoreSearchPages = false;
    let isRunning = false;
    let infiniteObserver = null;
    let imageMemoryObserver = null;
    const imageEvictionTimers = new Map();
    let lastRequestAt = 0;
    let consecutiveEmptyPages = 0;
    let driveLoopRunning = false;
    let driveLoopGeneration = null;
    let seenGalleryUrls = new Set();
    let generation = 0;
    let skippedGalleries = 0;
    let activeSourceMode = false;

    if (!document.getElementById('ifap-board-style')) {
        const style = document.createElement('style');
        style.id = 'ifap-board-style';
        style.textContent =
            '@keyframes ifapPulse{0%,100%{opacity:1}50%{opacity:.35}}' +
            '.ifap-pulse{animation:ifapPulse 1.1s ease-in-out infinite}' +
            '.ifap-size-hidden{display:none !important}';
        document.head.appendChild(style);
    }

    const triggerBtn = document.createElement('button');
    triggerBtn.id = 'ifap-board-trigger';
    triggerBtn.textContent = '⚡ Booru Mode';
    triggerBtn.title = 'Open All Galleries';
    triggerBtn.style.cssText = `
        position:fixed; top:90px; left:12px; z-index:2147483647;
        padding:6px 10px; background:#3366cc; color:#fff; border:none;
        border-radius:6px; font-size:15px; font-weight:bold; cursor:pointer;
        box-shadow:0 2px 8px rgba(0,0,0,.4); font-family:sans-serif;
        text-align:center; white-space:nowrap;
    `;
    triggerBtn.addEventListener('click', startBoard);
    document.body.appendChild(triggerBtn);

    // This toggle sits beside the Booru button so the mode can be selected
    // before starting. The choice is saved between page visits.
    const sourceModeWrap = document.createElement('label');
    sourceModeWrap.id = 'ifap-source-mode-wrap';
    sourceModeWrap.style.cssText = `
        position:fixed; top:91px; left:145px; z-index:2147483647;
        display:flex; align-items:center; gap:6px; padding:7px 9px;
        background:rgba(20,20,20,.94); color:#eee; border:1px solid #444;
        border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,.4);
        font:12px Arial,sans-serif; cursor:pointer; white-space:nowrap;
    `;
    const sourceModeCheckbox = document.createElement('input');
    sourceModeCheckbox.type = 'checkbox';
    sourceModeCheckbox.checked = getSourceModeSetting();
    sourceModeCheckbox.style.margin = '0';
    sourceModeCheckbox.addEventListener('change', () => {
        GM_setValue(sourceModeKey, sourceModeCheckbox.checked);
    });
    const sourceModeText = document.createElement('span');
    sourceModeText.textContent = 'Corrected source thumbnails';
    sourceModeWrap.append(sourceModeCheckbox, sourceModeText);
    document.body.appendChild(sourceModeWrap);

    function updateLauncherVisibility() {
        const runningOverlay = !!document.getElementById('ifap-board-overlay');
        triggerBtn.style.display = runningOverlay ? 'none' : 'block';
        sourceModeWrap.style.display = runningOverlay ? 'none' : 'flex';
        sourceModeCheckbox.disabled = isRunning;
    }

    function setBoardState(state, detail) {
        const badge = document.getElementById('ifap-board-state');
        if (badge) {
            badge.textContent = state.label;
            badge.style.background = state.color;
            badge.classList.toggle('ifap-pulse', !!state.pulse);
        }
        if (detail) {
            const status = document.getElementById('ifap-board-status');
            if (status) status.textContent = detail;
        }
    }

    function updateCounter() {
        const counter = document.getElementById('ifap-board-counter');
        if (!counter) return;
        const grid = document.getElementById('ifap-board-grid');
        const shown = grid
            ? grid.querySelectorAll('.ifap-board-card:not(.ifap-size-hidden)').length
            : renderedCount;
        counter.textContent = `${shown} / ${boardImages.length} images · ${skippedGalleries} skipped`;
    }

    function getSizeClass(item) {
        if (!item.width || !item.height) return 'unknown';
        const largest = Math.max(item.width, item.height);
        if (largest < 300) return 'small';
        if (largest <= 1000) return 'medium';
        return 'large';
    }

    function applySizeFilters() {
        const cfg = getSizeFilter();
        document.querySelectorAll('#ifap-board-grid .ifap-board-card').forEach(card => {
            const size = card.dataset.ifapSize || 'unknown';
            card.classList.toggle('ifap-size-hidden', cfg[size] === false);
        });
        updateCounter();
    }

    function discoverGalleriesFromDoc(doc) {
        const links = doc.querySelectorAll('a[href*="gallery.php?gid="]');
        const map = new Map();

        links.forEach(anchor => {
            const key = canonicalGalleryUrl(anchor.getAttribute('href'));
            if (!key || hiddenGalleries.has(key)) return;

            let titleRow = anchor;
            while (titleRow && titleRow.tagName !== 'TR') titleRow = titleRow.parentElement;
            const detailRow = titleRow ? titleRow.nextElementSibling : null;

            if (titleRow && isGalleryHidden(titleRow, detailRow)) return;
            if (map.has(key)) return;

            map.set(key, {
                url: key,
                title: (anchor.textContent || 'Untitled').trim(),
                username: getGalleryUsername(detailRow)
            });
        });

        return Array.from(map.values());
    }

    function getNextSearchPageInfo(baseUrl, currentPageNum) {
        try {
            const url = new URL(baseUrl);
            const nextPage = currentPageNum + 1;
            url.searchParams.set('page', String(nextPage));
            return { url: url.toString(), pageNum: nextPage };
        } catch (_) {
            return null;
        }
    }

    /* =====================================================================
       AUTOMATIC IMAGE MEMORY MANAGER

       Cards remain in the board. After a card has been outside the scroll
       viewport (plus a small safety margin) for 60 seconds, its image src is
       removed. The exact URL and rendered dimensions are retained so the
       image can be fetched again when the card comes back into view.
       ===================================================================== */

    function clearCardEvictionTimer(card) {
        const timer = imageEvictionTimers.get(card);
        if (timer) clearTimeout(timer);
        imageEvictionTimers.delete(card);
    }

    function evictCardImage(card) {
        if (!card || !card.isConnected) return;
        if (card.dataset.ifapInViewport === '1') return;

        const image = card.querySelector('img[data-ifap-managed-image="1"]');
        if (!image || image.dataset.ifapImageEvicted === '1') return;

        // Do not remove a URL for an image that has not finished loading.
        // Its load event will schedule another eviction attempt if needed.
        if (!image.complete || !image.naturalWidth || !image.naturalHeight) return;

        const savedUrl = image.currentSrc || image.getAttribute('src') || image.dataset.ifapImageSrc;
        if (savedUrl) image.dataset.ifapImageSrc = savedUrl;

        const width = image.naturalWidth;
        const height = image.naturalHeight;
        const scale = Math.min(1, 160 / width, 260 / height);

        // Keep the card's footprint stable after removing the image source.
        image.style.width = `${Math.max(1, Math.round(width * scale))}px`;
        image.style.height = `${Math.max(1, Math.round(height * scale))}px`;

        // Set this before removing src so the ensuing error event is ignored.
        image.dataset.ifapImageEvicted = '1';
        image.removeAttribute('src');
        image.removeAttribute('srcset');
        card.dataset.ifapImageEvictedAt = String(Date.now());

        console.log('[ImageFap Memory] Unloaded off-screen image:', image.dataset.ifapImageSrc);
    }

    function restoreCardImage(card) {
        if (!card || !card.isConnected) return;

        const image = card.querySelector('img[data-ifap-managed-image="1"]');
        if (!image || image.dataset.ifapImageEvicted !== '1') return;

        const savedUrl = image.dataset.ifapImageSrc;
        if (!savedUrl) return;

        image.dataset.ifapImageEvicted = '0';
        delete image.dataset.ifapRefreshAttempted;
        delete card.dataset.ifapImageEvictedAt;

        // Assigning the saved URL lets the browser load it when appropriate.
        image.src = savedUrl;

        console.log('[ImageFap Memory] Restoring image:', savedUrl);
    }

    function scheduleCardImageEviction(card) {
        clearCardEvictionTimer(card);

        const timer = setTimeout(() => {
            imageEvictionTimers.delete(card);
            evictCardImage(card);
        }, IMAGE_EVICT_AFTER_MS);

        imageEvictionTimers.set(card, timer);
    }

    function observeCardForMemory(card) {
        if (!card || !imageMemoryObserver) return;
        card.dataset.ifapInViewport = '0';
        imageMemoryObserver.observe(card);
    }

    function disposeMemoryTrackingForCard(card) {
        if (!card) return;
        clearCardEvictionTimer(card);
        if (imageMemoryObserver) imageMemoryObserver.unobserve(card);
    }

    function setupImageMemoryManager() {
        cleanupImageMemoryManager();

        const grid = document.getElementById('ifap-board-grid');
        if (!grid || !('IntersectionObserver' in window)) return;

        imageMemoryObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                const card = entry.target;

                if (entry.isIntersecting) {
                    card.dataset.ifapInViewport = '1';
                    clearCardEvictionTimer(card);
                    restoreCardImage(card);
                } else {
                    card.dataset.ifapInViewport = '0';
                    scheduleCardImageEviction(card);
                }
            });
        }, {
            root: grid,
            rootMargin: IMAGE_MEMORY_ROOT_MARGIN,
            threshold: 0.01
        });

        grid.querySelectorAll('.ifap-board-card').forEach(observeCardForMemory);
    }

    function cleanupImageMemoryManager() {
        if (imageMemoryObserver) {
            imageMemoryObserver.disconnect();
            imageMemoryObserver = null;
        }

        imageEvictionTimers.forEach(timer => clearTimeout(timer));
        imageEvictionTimers.clear();
    }

    /* =====================================================================
       OVERLAY UI
       ===================================================================== */

    function createOverlay() {
        const existing = document.getElementById('ifap-board-overlay');
        if (existing) {
            if (infiniteObserver) {
                infiniteObserver.disconnect();
                infiniteObserver = null;
            }
            cleanupImageMemoryManager();
            document.removeEventListener('keydown', existing._escHandler);
            existing.remove();
        }

        const overlay = document.createElement('div');
        overlay.id = 'ifap-board-overlay';
        overlay.style.cssText = `
            position:fixed; inset:0; background:#121212; z-index:2147483646;
            display:flex; flex-direction:column;
            font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;
        `;

        const header = document.createElement('div');
        header.style.cssText = `
            position:sticky; top:0; z-index:10; background:#1e1e1e;
            border-bottom:2px solid #3366cc; padding:12px 20px;
            display:flex; align-items:center; gap:15px; color:#fff; flex-wrap:wrap;
        `;
        header.innerHTML = `
            <div style="flex:1 1 auto;">
                <div style="font-size:18px;font-weight:bold;">Gallery Board</div>
                <div id="ifap-board-status" style="font-size:12px;color:#aaa;margin-top:3px;">Preparing…</div>
                <div id="ifap-board-mode" style="font-size:11px;color:#8ab4ff;margin-top:3px;"></div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
                <span id="ifap-board-state" style="padding:3px 10px;border-radius:10px;font-size:11px;font-weight:bold;background:#666;color:#fff;user-select:none;">Idle</span>
                <span id="ifap-board-counter" style="font-size:12px;color:#aaa;">0 images</span>
                <span style="display:flex;align-items:center;gap:10px;font-size:12px;color:#aaa;padding:4px 8px;background:#252525;border-radius:4px;white-space:nowrap;">
                    <span>Show:</span>
                    <label style="display:flex;align-items:center;gap:3px;cursor:pointer;" title="Small (under 300px)">
                        <input type="checkbox" class="ifap-size-filter" data-size="small"><span style="color:#e74c3c;font-weight:bold;">Small</span>
                    </label>
                    <label style="display:flex;align-items:center;gap:3px;cursor:pointer;" title="Medium (300-1000px)">
                        <input type="checkbox" class="ifap-size-filter" data-size="medium"><span style="color:#f1c40f;font-weight:bold;">Medium</span>
                    </label>
                    <label style="display:flex;align-items:center;gap:3px;cursor:pointer;" title="Large (over 1000px)">
                        <input type="checkbox" class="ifap-size-filter" data-size="large"><span style="color:#2ecc71;font-weight:bold;">Large</span>
                    </label>
                    <label style="display:flex;align-items:center;gap:3px;cursor:pointer;" title="Unknown dimensions">
                        <input type="checkbox" class="ifap-size-filter" data-size="unknown"><span style="color:#888;font-weight:bold;">Unknown</span>
                    </label>
                </span>
                <button id="ifap-board-save" style="padding:6px 10px;background:#27ae60;border:none;border-radius:4px;color:#fff;cursor:pointer;font-weight:bold;font-size:12px;">Save</button>
                <button id="ifap-board-load" style="padding:6px 10px;background:#8e44ad;border:none;border-radius:4px;color:#fff;cursor:pointer;font-weight:bold;font-size:12px;">Load</button>
                <button id="ifap-board-stop" style="padding:6px 14px;background:#c0392b;border:none;border-radius:4px;color:#fff;cursor:pointer;font-weight:bold;">Stop</button>
                <button id="ifap-board-resume" style="display:none;padding:6px 14px;background:#2980b9;border:none;border-radius:4px;color:#fff;cursor:pointer;font-weight:bold;">Resume</button>
                <button id="ifap-board-close" style="padding:6px 14px;background:#444;border:none;border-radius:4px;color:#fff;cursor:pointer;font-weight:bold;">Close</button>
            </div>
        `;

        const grid = document.createElement('div');
        grid.id = 'ifap-board-grid';
        grid.style.cssText = `
            flex:1 1 auto; overflow-y:auto; padding:15px; display:flex;
            flex-wrap:wrap; gap:10px; align-content:flex-start;
            align-items:flex-start; justify-content:center;
        `;

        const sentinel = document.createElement('div');
        sentinel.id = 'ifap-board-sentinel';
        sentinel.style.cssText = `
            width:100%; height:50px; display:flex; align-items:center;
            justify-content:center; color:#666; font-size:12px;
        `;
        sentinel.textContent = 'Scroll to load more…';

        const endMarker = document.createElement('div');
        endMarker.id = 'ifap-board-end';
        endMarker.style.cssText = `
            display:none; width:100%; text-align:center; padding:20px;
            color:#555; font-size:13px;
        `;
        endMarker.textContent = '— End —';

        overlay.append(header, grid);
        document.body.appendChild(overlay);
        grid.append(sentinel, endMarker);

        document.getElementById('ifap-board-close').onclick = destroyOverlay;
        document.getElementById('ifap-board-stop').onclick = stopLoading;
        document.getElementById('ifap-board-resume').onclick = resumeLoading;
        document.getElementById('ifap-board-save').onclick = saveSession;
        document.getElementById('ifap-board-load').onclick = loadSession;

        const modeLabel = document.getElementById('ifap-board-mode');
        if (modeLabel) {
            modeLabel.textContent = activeSourceMode
                ? 'Corrected-source mode: using ImageFap AJAX full-image URLs (larger image downloads).'
                : 'Standard mode: using gallery-page thumbnails and photo links.';
        }

        const initialSizeCfg = getSizeFilter();
        document.querySelectorAll('.ifap-size-filter').forEach(checkbox => {
            const size = checkbox.dataset.size;
            checkbox.checked = initialSizeCfg[size] !== false;
            checkbox.addEventListener('change', () => {
                const cfg = getSizeFilter();
                cfg[size] = checkbox.checked;
                setSizeFilter(cfg);
                applySizeFilters();
            });
        });

        const escHandler = event => {
            if (event.key === 'Escape') destroyOverlay();
        };
        document.addEventListener('keydown', escHandler);
        overlay._escHandler = escHandler;

        setupInfiniteScroll();
        setupImageMemoryManager();
        updateLauncherVisibility();
    }

    function destroyOverlay() {
        isRunning = false;
        generation++;

        if (infiniteObserver) {
            infiniteObserver.disconnect();
            infiniteObserver = null;
        }

        cleanupImageMemoryManager();

        const overlay = document.getElementById('ifap-board-overlay');
        if (overlay) {
            document.removeEventListener('keydown', overlay._escHandler);
            overlay.remove();
        }

        boardImages = [];
        galleryQueue = [];
        renderedCount = 0;
        currentSearchPage = 1;
        lastSearchPageUrl = '';
        noMoreSearchPages = false;
        consecutiveEmptyPages = 0;
        skippedGalleries = 0;
        seenGalleryUrls.clear();
        activeSourceMode = false;
        updateLauncherVisibility();
    }

    function stopLoading() {
        isRunning = false;
        setBoardState(STATES.PAUSED, 'Stopped. Click Resume to continue.');
        const stopBtn = document.getElementById('ifap-board-stop');
        const resumeBtn = document.getElementById('ifap-board-resume');
        if (stopBtn) stopBtn.style.display = 'none';
        if (resumeBtn) resumeBtn.style.display = '';
        sourceModeCheckbox.disabled = false;
    }

    function resumeLoading() {
        if (isRunning) return;
        isRunning = true;
        sourceModeCheckbox.disabled = true;
        setBoardState(STATES.LOADING, 'Resuming…');
        const stopBtn = document.getElementById('ifap-board-stop');
        const resumeBtn = document.getElementById('ifap-board-resume');
        if (stopBtn) stopBtn.style.display = '';
        if (resumeBtn) resumeBtn.style.display = 'none';
        driveLoop();
    }

    function saveSession() {
        GM_setValue(sessionKey, {
            currentSearchPage,
            lastSearchPageUrl,
            galleryQueue: galleryQueue.slice(),
            noMoreSearchPages,
            consecutiveEmptyPages,
            lastRequestAt,
            skippedGalleries,
            seenGalleryUrls: [...seenGalleryUrls],
            sourceMode: activeSourceMode
        });
        setBoardState(STATES.IDLE, `Session saved at search page ${currentSearchPage}.`);
    }

	function loadSession() {
		const data = GM_getValue(sessionKey, null);
		if (!data) {
			alert('No saved session.');
			return;
		}

		generation++;
		isRunning = true;
		boardImages = [];
		renderedCount = 0;
		galleryQueue = data.galleryQueue || [];
		currentSearchPage = data.currentSearchPage || 1;
		lastSearchPageUrl = data.lastSearchPageUrl || location.href;
		noMoreSearchPages = !!data.noMoreSearchPages;
		consecutiveEmptyPages = data.consecutiveEmptyPages || 0;
		lastRequestAt = data.lastRequestAt || 0;
		skippedGalleries = data.skippedGalleries || 0;
		seenGalleryUrls = new Set(data.seenGalleryUrls || data.seenGalleries || []);

		// Restore the session's source mode when it was explicitly saved.
		// Older sessions may not contain this property at all. In that case,
		// use the current persistent checkbox preference instead of forcing OFF.
		const hasSavedSourceMode =
			Object.prototype.hasOwnProperty.call(data, 'sourceMode') &&
			typeof data.sourceMode === 'boolean';

		activeSourceMode = hasSavedSourceMode
			? data.sourceMode
			: getSourceModeSetting();

		galleryQueue.forEach(gallery => seenGalleryUrls.add(gallery.url));

		// Keep the checkbox and persistent preference synchronized.
		sourceModeCheckbox.checked = activeSourceMode;
		GM_setValue(sourceModeKey, activeSourceMode);

		sourceModeCheckbox.disabled = true;

		createOverlay();

		setBoardState(
			STATES.LOADING,
			`Resuming from search page ${currentSearchPage}…`
		);

		driveLoop();
	}

    /* =====================================================================
       QUEUE REMOVAL / CANCELLATION
       ===================================================================== */

    function removeUserFromBoard(username) {
        const grid = document.getElementById('ifap-board-grid');
        if (grid) {
            grid.querySelectorAll(`[data-ifap-username="${CSS.escape(username)}"]`).forEach(card => {
                disposeMemoryTrackingForCard(card);
                card.remove();
            });
        }
        galleryQueue = galleryQueue.filter(gallery => gallery.username !== username);
        updateCounter();
        setTimeout(forceLoadPendingImages, 100);
    }

    function removeGalleryFromBoard(galleryUrl) {
        if (!galleryUrl) return;
        hiddenGalleries.add(galleryUrl);
        galleryQueue = galleryQueue.filter(gallery => gallery.url !== galleryUrl);

        const grid = document.getElementById('ifap-board-grid');
        if (grid) {
            grid.querySelectorAll('.ifap-board-card').forEach(card => {
                if (card.dataset.ifapGallery === galleryUrl) {
                    disposeMemoryTrackingForCard(card);
                    card.remove();
                }
            });
        }
        updateCounter();
        setTimeout(forceLoadPendingImages, 100);
    }

    function hasPendingImages() {
        return Array.from(document.querySelectorAll('#ifap-board-grid .ifap-board-card img'))
            // Source-mode previews are the original full-size files. Do not
            // hold up gallery crawling while large originals are downloading.
            .some(img => img.dataset.ifapSourceMode !== '1' && !img.complete && !img.dataset.ifapKicked);
    }

    function forceLoadPendingImages() {
        document.querySelectorAll('#ifap-board-grid .ifap-board-card img').forEach(img => {
            // Keep source-mode originals lazy; forcing every original to load
            // after a card is removed can generate a large burst of downloads.
            if (img.dataset.ifapSourceMode === '1' || img.complete || img.dataset.ifapKicked) return;
            img.dataset.ifapKicked = '1';
            img.loading = 'eager';
            const src = img.getAttribute('src');
            if (src) {
                img.removeAttribute('src');
                img.setAttribute('src', src);
            }
        });
    }

    function isGalleryCancelled(gallery) {
        if (!gallery) return false;
        if (hiddenGalleries.has(gallery.url)) return true;
        if (gallery.username && hiddenUsers.has(gallery.username)) return true;
        return false;
    }

    /* =====================================================================
       REQUEST HELPERS AND THROTTLING
       ===================================================================== */

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function waitForPoliteGap(gallery) {
        let remaining = DELAY_MS - (Date.now() - lastRequestAt);
        while (remaining > 0) {
            if (!isRunning) return false;
            if (gallery && isGalleryCancelled(gallery)) return false;

            setBoardState(STATES.THROTTLE, `Throttling — next request in ${Math.ceil(remaining / 1000)}s`);
            const part = Math.min(200, remaining);
            await sleep(part);
            remaining = DELAY_MS - (Date.now() - lastRequestAt);
        }
        return isRunning;
    }

    function isGatewayError(response) {
        if ([502, 503, 504].includes(response.status)) return true;
        const body = String(response.responseText || '').toLowerCase();
        return body.includes('504 gateway') || body.includes('gateway time-out') || body.includes('502 bad gateway');
    }

    function fetchDocument(url, extraHeaders = {}) {
        return new Promise((resolve, reject) => {
            if (!isRunning) {
                reject(new Error('Aborted'));
                return;
            }

            GM_xmlhttpRequest({
                method: 'GET',
                url,
                headers: Object.assign({ Referer: `${SITE}/` }, extraHeaders),
                timeout: 30000,
                onload: response => {
                    if (!isRunning) {
                        reject(new Error('Aborted'));
                        return;
                    }
                    if (isGatewayError(response)) {
                        reject(new Error('504'));
                        return;
                    }
                    if (response.status < 200 || response.status >= 300) {
                        reject(new Error(`HTTP ${response.status}`));
                        return;
                    }

                    const parser = new DOMParser();
                    const doc = parser.parseFromString(response.responseText || '', 'text/html');
                    resolve({ doc, finalUrl: response.finalUrl || url, responseText: response.responseText || '' });
                },
                onerror: () => reject(new Error('network')),
                ontimeout: () => reject(new Error('timeout'))
            });
        });
    }

    async function fetchGalleryPage(gallery, pageUrl, headers = {}) {
        let attempt = 0;

        while (isRunning) {
            if (isGalleryCancelled(gallery)) throw new Error('__cancelled__');
            if (!(await waitForPoliteGap(gallery))) throw new Error('__cancelled__');
            lastRequestAt = Date.now();
            setBoardState(STATES.LOADING, `Fetching "${gallery.title}"…`);

            try {
                return await fetchDocument(pageUrl, headers);
            } catch (error) {
                if (error.message === 'Aborted') throw error;
                if (error.message === '__cancelled__' || isGalleryCancelled(gallery)) throw new Error('__cancelled__');
                attempt++;
                if (attempt >= MAX_PAGE_ATTEMPTS) throw error;

                const reason = error.message === '504' ? 'Gateway timeout' : error.message;
                for (let seconds = RETRY_WAIT_MS / 1000; seconds > 0 && isRunning; seconds--) {
                    if (isGalleryCancelled(gallery)) throw new Error('__cancelled__');
                    setBoardState(STATES.ERROR, `Site error (${reason}) in "${gallery.title}" — retry ${attempt}/${MAX_PAGE_ATTEMPTS} in ${seconds}s`);
                    await sleep(1000);
                }
            }
        }
        throw new Error('Aborted');
    }

    async function fetchSearchPage(url, pageNum) {
        let attempt = 0;
        while (isRunning) {
            if (!(await waitForPoliteGap(null))) break;
            lastRequestAt = Date.now();

            try {
                setBoardState(STATES.LOADING, `Loading search results page ${pageNum}…`);
                return await fetchDocument(url);
            } catch (error) {
                if (error.message === 'Aborted') throw error;
                attempt++;
                const reason = error.message === '504' ? 'Gateway timeout' : error.message;
                for (let seconds = RETRY_WAIT_MS / 1000; seconds > 0 && isRunning; seconds--) {
                    setBoardState(STATES.ERROR, `Site error (${reason}) on search page ${pageNum} — retry #${attempt} in ${seconds}s`);
                    await sleep(1000);
                }
            }
        }
        throw new Error('Aborted');
    }

    /* =====================================================================
       STANDARD MODE: READ THE GALLERY PAGE THUMBNAILS
       ===================================================================== */

    function getImageDimensions(photoAnchor) {
        let node = photoAnchor;
        for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
            if (node !== photoAnchor && node.querySelectorAll('a[href^="/photo/"]').length > 1) break;
            const text = (node.textContent || '').replace(/\s+/g, ' ');
            const match = text.match(/\b(\d{2,5})\s*[x×]\s*(\d{2,5})\b/i);
            if (match) {
                return { width: parseInt(match[1], 10), height: parseInt(match[2], 10) };
            }
        }
        return null;
    }

    function extractImagesFromGalleryDoc(doc, galleryMeta) {
        const output = [];
        doc.querySelectorAll('a[href^="/photo/"]').forEach(anchor => {
            const img = anchor.querySelector('img');
            if (!img) return;

            const photoHref = anchor.getAttribute('href');
            let thumb = img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-original');
            if (!thumb || !photoHref) return;

            if (thumb.startsWith('//')) thumb = `https:${thumb}`;
            else if (thumb.startsWith('/')) thumb = SITE + thumb;

            const photoUrl = photoHref.startsWith('http') ? photoHref : SITE + photoHref;
            const dimensions = getImageDimensions(anchor);
            output.push({
                photoUrl,
                thumbUrl: thumb,
                galleryTitle: galleryMeta.title,
                galleryUrl: galleryMeta.url,
                username: galleryMeta.username,
                alt: (img.alt || '').replace(/Free porn pics of /i, ''),
                width: dimensions?.width ?? null,
                height: dimensions?.height ?? null,
                sourceMode: false
            });
        });
        return output;
    }

    function findNextGalleryPageUrl(doc, currentUrl, basePath) {
        const currentMatch = currentUrl.match(/[?&]page=(\d+)/);
        const currentPage = currentMatch ? parseInt(currentMatch[1], 10) : 0;

        const absolute = href => {
            if (href.startsWith('http')) return href;
            if (href.startsWith('//')) return `https:${href}`;
            if (href.startsWith('/')) return SITE + href;
            return basePath + (href.startsWith('?') ? href : `/${href}`);
        };

        const relNext = doc.querySelector('link[rel="next"]');
        if (relNext) {
            const href = relNext.getAttribute('href');
            if (href && /[?&]page=\d+/.test(href)) return absolute(href);
        }

        let best = null;
        let bestPage = Infinity;
        doc.querySelectorAll('a[href*="page="]').forEach(anchor => {
            const href = anchor.getAttribute('href');
            const match = href && href.match(/[?&]page=(\d+)/);
            if (!match) return;
            const page = parseInt(match[1], 10);
            if (page > currentPage && page < bestPage) {
                bestPage = page;
                best = href;
            }
        });
        return best ? absolute(best) : null;
    }

    async function crawlGalleryStandard(gallery) {
        let pageUrl = gallery.url;
        const seenPhotos = new Set();
        let emptyStreak = 0;
        let safety = 0;

        while (pageUrl && isRunning && safety < 200) {
            safety++;
            if (isGalleryCancelled(gallery)) return 'done';

            try {
                const { doc, finalUrl } = await fetchGalleryPage(gallery, pageUrl);
                if (isGalleryCancelled(gallery)) return 'done';

                const basePath = finalUrl.split('?')[0];
                const images = extractImagesFromGalleryDoc(doc, gallery)
                    .filter(item => !seenPhotos.has(item.photoUrl));

                if (images.length) {
                    emptyStreak = 0;
                    images.forEach(item => seenPhotos.add(item.photoUrl));
                    boardImages.push(...images);
                    if (renderedCount < boardImages.length) renderBatch(BATCH_SIZE);
                } else {
                    emptyStreak++;
                    if (emptyStreak >= 2) break;
                }

                const next = findNextGalleryPageUrl(doc, pageUrl, basePath);
                pageUrl = next && next !== pageUrl ? next : null;
            } catch (error) {
                if (!isRunning) return 'aborted';
                if (error.message === '__cancelled__' || isGalleryCancelled(gallery)) return 'done';
                console.warn('[ImageFap Board] Standard gallery failed after retries:', gallery.url, error);
                skippedGalleries++;
                updateCounter();
                return 'done';
            }
        }
        return 'done';
    }

    /* =====================================================================
       CORRECTED-SOURCE MODE: USE IMAGEFAP'S AJAX SOURCE-URL LIST

       This follows gallery-dl's ImageFap gallery extractor:
       - Read the first image ID from id="img_ed_<id>" on the gallery page.
       - Request /photo/<first-id>/?gid=<gallery-id>&idx=<offset>&partial=true
         with X-Requested-With: XMLHttpRequest.
       - Collect the full-image hrefs returned by that endpoint.
       - Advance idx by the number of returned images.

       These are server-issued signed source URLs; do not try to synthesize
       or edit their secure= token.
       ===================================================================== */

    function getGalleryId(gallery) {
        try {
            return new URL(gallery.url).searchParams.get('gid');
        } catch (_) {
            const match = String(gallery.url).match(/[?&]gid=(\d+)/);
            return match ? match[1] : null;
        }
    }

    function extractInitialImageId(doc) {
        const idElement = doc.querySelector('[id^="img_ed_"]');
        const fromElement = idElement?.id?.match(/^img_ed_(\d+)$/i);
        if (fromElement) return fromElement[1];

        const html = doc.documentElement?.innerHTML || '';
        const fromHtml = html.match(/id=["']img_ed_(\d+)["']/i) || html.match(/img_ed_(\d+)/i);
        if (fromHtml) return fromHtml[1];

        const photoLink = doc.querySelector('a[href*="/photo/"]');
        const fromLink = photoLink?.getAttribute('href')?.match(/\/photo\/(\d+)/);
        return fromLink ? fromLink[1] : null;
    }

    function extractGalleryPhotoCount(doc) {
        const html = (doc.documentElement?.innerHTML || '').replace(/&nbsp;/gi, ' ');
        const match = html.match(/\b1\s+of\s+([\d,]+)\s+pics?\b/i);
        if (!match) return null;
        const count = parseInt(match[1].replace(/,/g, ''), 10);
        return Number.isFinite(count) ? count : null;
    }

    function normalizeFullImageUrl(href) {
        if (!href) return null;
        let url;
        try {
            url = new URL(String(href).replace(/&amp;/g, '&').replace(/\\\//g, '/'), SITE);
        } catch (_) {
            return null;
        }

        if (!/(^|\.)imagefap\.com$/i.test(url.hostname)) return null;
        const match = url.pathname.match(/\/images\/full\/\d+\/\d+\/(\d+)\.[a-z0-9]+$/i);
        if (!match) return null;
        return { url: url.href, imageId: match[1] };
    }

    function extractFullImageEntries(doc, responseText) {
        const entries = [];
        const seen = new Set();

        doc.querySelectorAll('a[href]').forEach(anchor => {
            const entry = normalizeFullImageUrl(anchor.getAttribute('href'));
            if (!entry || seen.has(entry.imageId)) return;
            seen.add(entry.imageId);
            entries.push(entry);
        });

        // Fallback for an endpoint response containing URLs outside anchor tags.
        if (!entries.length && responseText) {
            const text = String(responseText).replace(/\\\//g, '/').replace(/&amp;/g, '&');
            const regex = /(?:https?:)?\/\/cdn[\w.-]*\.imagefap\.com\/images\/full\/\d+\/\d+\/(\d+)\.[\w]+\?secure=[^"'\s<>\\)]+/gi;
            let match;
            while ((match = regex.exec(text))) {
                const candidate = match[0].startsWith('//') ? `https:${match[0]}` : match[0];
                const entry = normalizeFullImageUrl(candidate);
                if (!entry || seen.has(entry.imageId)) continue;
                seen.add(entry.imageId);
                entries.push(entry);
            }
        }
        return entries;
    }

    async function crawlGalleryCorrectedSources(gallery) {
        if (isGalleryCancelled(gallery)) return 'done';

        try {
            // First request: read gallery metadata and its first image ID.
            const { doc } = await fetchGalleryPage(gallery, gallery.url);
            if (isGalleryCancelled(gallery)) return 'done';

            const galleryId = getGalleryId(gallery);
            const firstImageId = extractInitialImageId(doc);
            const expectedTotal = extractGalleryPhotoCount(doc);

            if (!galleryId || !firstImageId) {
                throw new Error('Could not find gallery ID or initial img_ed_ image ID on the gallery page.');
            }

            const photoEndpoint = `${SITE}/photo/${firstImageId}/`;
            const headers = {
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': `${photoEndpoint}?pgid=&gid=${firstImageId}&page=0`
            };

            let offset = 0;
            let batches = 0;
            const seenImageIds = new Set();
            let totalAdded = 0;

            while (isRunning && batches < MAX_SOURCE_BATCHES) {
                if (isGalleryCancelled(gallery)) return 'done';
                batches++;

                const params = new URLSearchParams({
                    gid: galleryId,
                    idx: String(offset),
                    partial: 'true'
                });
                const requestUrl = `${photoEndpoint}?${params.toString()}`;

                setBoardState(
                    STATES.LOADING,
                    `Getting corrected source URLs for "${gallery.title}" — batch ${batches}, image ${offset + 1}${expectedTotal ? ` of ${expectedTotal}` : ''}…`
                );

                const response = await fetchGalleryPage(gallery, requestUrl, headers);
                if (isGalleryCancelled(gallery)) return 'done';

                const entries = extractFullImageEntries(response.doc, response.responseText);
                if (!entries.length) {
                    if (offset === 0) {
                        throw new Error('The partial-image endpoint returned no full-image URLs.');
                    }
                    break;
                }

                const freshEntries = entries.filter(entry => !seenImageIds.has(entry.imageId));
                entries.forEach(entry => seenImageIds.add(entry.imageId));

                const images = freshEntries.map(entry => ({
                    photoUrl: `${SITE}/photo/${entry.imageId}/`,
                    thumbUrl: entry.url,
                    sourceUrl: entry.url,
                    imageId: entry.imageId,
                    galleryTitle: gallery.title,
                    galleryUrl: gallery.url,
                    username: gallery.username,
                    alt: gallery.title || 'ImageFap image',
                    width: null,
                    height: null,
                    sourceMode: true
                }));

                if (images.length) {
                    boardImages.push(...images);
                    totalAdded += images.length;
                    if (renderedCount < boardImages.length) renderBatch(BATCH_SIZE);
                }

                // gallery-dl advances by the number of hrefs returned by the endpoint.
                offset += entries.length;
                updateCounter();

                if (expectedTotal !== null && offset >= expectedTotal) break;
                if (entries.length < 24 && expectedTotal === null) break;
                if (entries.length === 0) break;
            }

            if (batches >= MAX_SOURCE_BATCHES) {
                console.warn('[ImageFap Board] Source-mode batch safety limit reached:', gallery.url);
            }
            if (!totalAdded) {
                console.warn('[ImageFap Board] No source images were added for:', gallery.url);
            }
            return 'done';
        } catch (error) {
            if (!isRunning) return 'aborted';
            if (error.message === '__cancelled__' || isGalleryCancelled(gallery)) return 'done';
            console.warn('[ImageFap Board] Corrected-source gallery failed:', gallery.url, error);
            skippedGalleries++;
            updateCounter();
            setBoardState(STATES.ERROR, `Could not retrieve corrected source URLs for "${gallery.title}": ${error.message}`);
            return 'done';
        }
    }

    /* =====================================================================
       CLICK-TIME SOURCE URL REFRESH

       Signed full-image links are supplied by ImageFap and may eventually
       expire. In corrected-source mode, a normal left click opens a blank tab
       synchronously, fetches /photo/<image-id>/, reads its current original=
       URL, checks that the returned file ID matches the card, then navigates.
       If refresh fails or a verification page is returned, it falls back to
       the signed URL already obtained from the AJAX list. No CAPTCHA is solved
       or bypassed.
       ===================================================================== */

    const CLICK_GAP_MS = DELAY_MS;
    let lastVerifyAt = 0;
    let verifyChain = Promise.resolve();

    function gmGetText(url) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 20000,
                headers: { Referer: `${SITE}/` },
                onload: response => {
                    if (response.status >= 200 && response.status < 300) resolve(response.responseText || '');
                    else reject(new Error(`HTTP ${response.status}`));
                },
                onerror: () => reject(new Error('network')),
                ontimeout: () => reject(new Error('timeout'))
            });
        });
    }

    function looksLikeHumanVerification(html) {
        return /captcha|are you a robot|verify you are human|human-verification|cf-challenge|just a moment/i
            .test(String(html).slice(0, 30000));
    }

    function extractOriginalFromPhotoPage(html, expectedImageId) {
        if (looksLikeHumanVerification(html)) return null;

        const parser = new DOMParser();
        const doc = parser.parseFromString(String(html || ''), 'text/html');
        const candidates = [];

        doc.querySelectorAll('[original]').forEach(element => {
            const value = element.getAttribute('original');
            if (value) candidates.push(value);
        });

        const rawMatch = String(html).match(/\boriginal\s*=\s*["']([^"']+)["']/i);
        if (rawMatch) candidates.push(rawMatch[1]);

        for (const candidate of candidates) {
            const entry = normalizeFullImageUrl(candidate.replace(/&amp;/g, '&').replace(/\\\//g, '/'));
            if (entry && entry.imageId === String(expectedImageId)) return entry.url;
        }
        return null;
    }

    async function resolveFreshSourceNow(item) {
        const now = Date.now();
        const wait = Math.max(
            0,
            lastVerifyAt + CLICK_GAP_MS - now,
            lastRequestAt + DELAY_MS - now
        );
        if (wait) await sleep(wait);
        lastVerifyAt = Date.now();
        // Share the crawler's request clock so a click-time refresh is also
        // followed by the normal polite gap before the next gallery request.
        lastRequestAt = lastVerifyAt;

        try {
            const html = await gmGetText(`${SITE}/photo/${item.imageId}/`);
            return extractOriginalFromPhotoPage(html, item.imageId);
        } catch (error) {
            console.warn('[ImageFap Board] Could not refresh signed source URL:', item.imageId, error.message);
            return null;
        }
    }

    function queueFreshSource(item) {
        const job = verifyChain.then(() => resolveFreshSourceNow(item));
        verifyChain = job.catch(() => null);
        return job;
    }

    function thumbFileId(thumbUrl) {
        const match = String(thumbUrl || '').match(/\/images\/thumb\/\d+\/\d+\/(\d+)\./);
        return match ? match[1] : null;
    }

    function correctedPhotoPage(item) {
        const imageId = thumbFileId(item.thumbUrl);
        if (!imageId) return item.photoUrl;
        const query = (String(item.photoUrl || '').match(/\?.*$/) || [''])[0];
        return `${SITE}/photo/${imageId}/${query}`;
    }

    function attachResolver(anchor, item) {
        if (item.sourceMode && item.sourceUrl && item.imageId) {
            anchor.href = item.sourceUrl;
            anchor.target = '_blank';
            anchor.addEventListener('click', event => {
                // Let modified clicks and middle clicks use the already obtained URL.
                if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                event.stopPropagation();

                const tab = window.open('about:blank', '_blank');
                if (!tab) {
                    // Popup blocking: the original signed URL remains the fallback.
                    window.location.href = item.sourceUrl;
                    return;
                }

                queueFreshSource(item).then(freshUrl => {
                    try { tab.location.replace(freshUrl || item.sourceUrl); }
                    catch (_) { tab.location.href = item.sourceUrl; }
                }).catch(() => {
                    try { tab.location.href = item.sourceUrl; } catch (_) { /* tab may have been closed */ }
                });
            });
            return;
        }

        anchor.href = correctedPhotoPage(item);
        anchor.target = '_blank';
    }

    /* =====================================================================
       THUMBNAIL / CARD RENDERING
       ===================================================================== */

    function renderBatch(count) {
        const grid = document.getElementById('ifap-board-grid');
        const sentinel = document.getElementById('ifap-board-sentinel');
        if (!grid || !sentinel) return;

        const start = renderedCount;
        const end = Math.min(start + count, boardImages.length);
        if (start >= end) return;

        const slice = boardImages.slice(start, end);
        const sizeCfg = getSizeFilter();

        slice.forEach(item => {
            if (hiddenGalleries.has(item.galleryUrl)) return;
            if (item.username && hiddenUsers.has(item.username)) return;

            const card = document.createElement('div');
            card.className = 'ifap-board-card';
            card.dataset.ifapGallery = item.galleryUrl;
            card.dataset.ifapSize = getSizeClass(item);
            if (item.username) card.dataset.ifapUsername = item.username;
            if (sizeCfg[card.dataset.ifapSize] === false) card.classList.add('ifap-size-hidden');
            card.style.cssText = `
                position:relative; background:#1e1e1e; border-radius:4px;
                overflow:hidden; border:1px solid #333; flex:0 0 auto;
                transition:transform .15s,box-shadow .15s;
            `;
            card.addEventListener('mouseenter', () => {
                card.style.transform = 'scale(1.03)';
                card.style.boxShadow = '0 4px 12px rgba(51,102,204,.35)';
            });
            card.addEventListener('mouseleave', () => {
                card.style.transform = 'scale(1)';
                card.style.boxShadow = 'none';
            });

            const link = document.createElement('a');
            attachResolver(link, item);
            link.style.cssText = 'display:inline-block;position:relative;line-height:0;text-decoration:none;';

            const image = document.createElement('img');
            image.dataset.ifapManagedImage = '1';
            image.dataset.ifapImageSrc = item.thumbUrl;
            image.alt = item.alt || item.galleryTitle || '';
            image.loading = 'lazy';
            image.decoding = 'async';
            if (item.sourceMode) image.dataset.ifapSourceMode = '1';
            image.style.cssText = `
                display:block; width:auto; height:auto; max-width:160px;
                max-height:260px; object-fit:contain; background:#111;
            `;

            const sizeLabel = document.createElement('span');
            sizeLabel.style.cssText = `
                position:absolute; bottom:4px; left:4px; z-index:2;
                padding:2px 5px; color:#fff; background:#777;
                font: bold 9px/12px Arial,sans-serif; border-radius:8px;
                white-space:nowrap; box-shadow:0 1px 3px rgba(0,0,0,.5);
                pointer-events:none; display:none;
            `;

            function updateImageDimensions(width, height) {
                if (!width || !height) return;
                item.width = width;
                item.height = height;
                const displayScale = Math.min(1, 160 / width, 260 / height);
                image.style.width = `${Math.max(1, Math.round(width * displayScale))}px`;
                image.style.height = `${Math.max(1, Math.round(height * displayScale))}px`;
                card.dataset.ifapSize = getSizeClass(item);
                const largest = Math.max(width, height);
                let background = '#2ecc71';
                let foreground = '#111';
                if (largest < 300) {
                    background = '#e74c3c';
                    foreground = '#fff';
                } else if (largest <= 1000) {
                    background = '#f1c40f';
                    foreground = '#111';
                }
                sizeLabel.textContent = `${width}×${height}`;
                sizeLabel.style.background = background;
                sizeLabel.style.color = foreground;
                sizeLabel.style.display = 'block';
                card.classList.toggle('ifap-size-hidden', getSizeFilter()[card.dataset.ifapSize] === false);
                updateCounter();
            }

            if (item.width && item.height) updateImageDimensions(item.width, item.height);
            image.addEventListener('load', () => {
                image.dataset.ifapImageSrc = image.currentSrc || image.src || image.dataset.ifapImageSrc;
                image.dataset.ifapImageEvicted = '0';
                updateImageDimensions(image.naturalWidth, image.naturalHeight);

                // An image may finish loading after its card has left the viewport.
                if (card.dataset.ifapInViewport !== '1') {
                    scheduleCardImageEviction(card);
                }
            });
            image.addEventListener('error', () => {
                // Removing src is intentional during eviction, not a broken image.
                if (image.dataset.ifapImageEvicted === '1') return;

                // A signed URL may have aged out while a lazy card was offscreen.
                // Refresh only after an actual load failure, once per card.
                if (!item.sourceMode || image.dataset.ifapRefreshAttempted === '1') return;
                image.dataset.ifapRefreshAttempted = '1';
                queueFreshSource(item).then(freshUrl => {
                    if (!freshUrl) return;
                    item.sourceUrl = freshUrl;
                    item.thumbUrl = freshUrl;
                    image.dataset.ifapImageSrc = freshUrl;
                    image.dataset.ifapImageEvicted = '0';
                    link.href = freshUrl;
                    image.src = freshUrl;
                }).catch(() => { /* keep the original signed URL as the fallback */ });
            });

            // Assign src only after listeners are installed.
            image.src = item.thumbUrl;
            link.append(image, sizeLabel);

            const bottom = document.createElement('div');
            bottom.style.cssText = `
                display:flex; align-items:center; padding:5px 7px; gap:4px;
                max-width:160px;
            `;

            const caption = document.createElement('div');
            caption.textContent = item.galleryTitle;
            caption.title = item.galleryTitle;
            caption.style.cssText = `
                flex:1; min-width:0; font-size:10px; color:#999;
                white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
            `;

            const copyBtn = document.createElement('span');
            copyBtn.textContent = '📋';
            copyBtn.title = 'Copy gallery link';
            copyBtn.style.cssText = 'flex:0 0 auto;cursor:pointer;font-size:12px;opacity:.7;line-height:1;user-select:none;';
            copyBtn.addEventListener('mouseenter', () => { copyBtn.style.opacity = '1'; });
            copyBtn.addEventListener('mouseleave', () => { copyBtn.style.opacity = '.7'; });
            copyBtn.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                const copyFallback = () => {
                    const textarea = document.createElement('textarea');
                    textarea.value = item.galleryUrl;
                    document.body.appendChild(textarea);
                    textarea.select();
                    try { document.execCommand('copy'); } catch (_) { /* no-op */ }
                    textarea.remove();
                };
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(item.galleryUrl).catch(copyFallback).finally(() => {
                        copyBtn.textContent = '✓';
                        setTimeout(() => { copyBtn.textContent = '📋'; }, 1000);
                    });
                } else {
                    copyFallback();
                    copyBtn.textContent = '✓';
                    setTimeout(() => { copyBtn.textContent = '📋'; }, 1000);
                }
            });

            bottom.append(caption, copyBtn);
            card.append(link, bottom);

            if (item.username) {
                const blockBtn = document.createElement('span');
                blockBtn.textContent = '✖';
                blockBtn.title = `Block ${item.username} site-wide`;
                blockBtn.style.cssText = `
                    position:absolute; top:4px; right:4px; width:20px; height:20px;
                    background:rgba(255,0,0,.85); color:#fff; font-weight:bold;
                    text-align:center; line-height:20px; border-radius:50%;
                    cursor:pointer; font-size:11px; z-index:5;
                `;
                blockBtn.addEventListener('click', event => {
                    event.preventDefault();
                    event.stopPropagation();
                    blockUser(item.username);
                });
                card.appendChild(blockBtn);
            }

            const hideGalBtn = document.createElement('span');
            hideGalBtn.textContent = '–';
            hideGalBtn.title = 'Hide this gallery (this session only)';
            hideGalBtn.style.cssText = `
                position:absolute; top:${item.username ? '28px' : '4px'}; right:4px;
                width:20px; height:20px; background:rgba(255,255,0,.95);
                color:#000; font-weight:bold; text-align:center; line-height:20px;
                border-radius:50%; cursor:pointer; font-size:14px; z-index:5;
            `;
            hideGalBtn.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                removeGalleryFromBoard(item.galleryUrl);
            });
            card.appendChild(hideGalBtn);

            grid.insertBefore(card, sentinel);
            observeCardForMemory(card);
        });

        renderedCount = end;
        updateCounter();
    }

    /* =====================================================================
       SEARCH PAGINATION / MAIN LOOP
       ===================================================================== */

    function showEnd(message) {
        const sentinel = document.getElementById('ifap-board-sentinel');
        const endMarker = document.getElementById('ifap-board-end');
        if (sentinel) sentinel.style.display = 'none';
        if (endMarker) {
            endMarker.style.display = 'block';
            endMarker.textContent = message || '— End —';
        }
    }

    async function loadNextSearchPage() {
        if (noMoreSearchPages || !isRunning) return;

        const info = getNextSearchPageInfo(lastSearchPageUrl, currentSearchPage);
        if (!info) {
            noMoreSearchPages = true;
            setBoardState(STATES.DONE, `No more results after search page ${currentSearchPage}.`);
            return;
        }

        let doc;
        try {
            doc = (await fetchSearchPage(info.url, info.pageNum)).doc;
        } catch (_) {
            return;
        }

        lastSearchPageUrl = info.url;
        currentSearchPage = info.pageNum;

        const rawLinkCount = doc.querySelectorAll('a[href*="gallery.php?gid="]').length;
        const newGalleries = discoverGalleriesFromDoc(doc).filter(gallery => !seenGalleryUrls.has(gallery.url));

        if (rawLinkCount === 0) {
            consecutiveEmptyPages++;
            if (consecutiveEmptyPages >= 2) {
                noMoreSearchPages = true;
                setBoardState(STATES.DONE, `No more results after search page ${currentSearchPage}.`);
                showEnd();
                return;
            }
        } else {
            consecutiveEmptyPages = 0;
            if (newGalleries.length) {
                newGalleries.forEach(gallery => seenGalleryUrls.add(gallery.url));
                galleryQueue.push(...newGalleries);
            }
        }
    }

    async function doNextStep() {
        if (!isRunning) return;

        if (renderedCount < boardImages.length) {
            renderBatch(BATCH_SIZE);
        } else if (hasPendingImages()) {
            forceLoadPendingImages();
            await sleep(500);
        } else if (galleryQueue.length > 0) {
            const gallery = galleryQueue[0];
            const result = activeSourceMode
                ? await crawlGalleryCorrectedSources(gallery)
                : await crawlGalleryStandard(gallery);
            if (result !== 'aborted') galleryQueue.shift();
        } else if (!noMoreSearchPages) {
            await loadNextSearchPage();
        }

        updateCounter();
        if (
            isRunning &&
            galleryQueue.length === 0 &&
            noMoreSearchPages &&
            renderedCount >= boardImages.length
        ) {
            setBoardState(STATES.DONE, `All done — ${boardImages.length} images across ${currentSearchPage} search page(s).`);
            showEnd();
        }
    }

    async function driveLoop() {
        const thisGeneration = generation;
        if (driveLoopRunning && driveLoopGeneration === thisGeneration) return;
        driveLoopRunning = true;
        driveLoopGeneration = thisGeneration;

        try {
            while (isRunning && thisGeneration === generation) {
                const hasBufferedImages = renderedCount < boardImages.length;
                const hasQueuedGalleries = galleryQueue.length > 0;
                const hasMoreSearchPages = !noMoreSearchPages;
                if (!hasBufferedImages && !hasQueuedGalleries && !hasMoreSearchPages) break;
                await doNextStep();
            }
        } finally {
            // A newer board generation may already have started while the old
            // request was unwinding. Do not let the old loop clear its state.
            if (driveLoopGeneration === thisGeneration) {
                driveLoopRunning = false;
                driveLoopGeneration = null;
            }
        }
    }

    async function startBoard() {
        if (isRunning) return;

        generation++;
        lastSearchPageUrl = location.href;
        const pageMatch = location.href.match(/[?&]page=(\d+)/);
        currentSearchPage = pageMatch ? parseInt(pageMatch[1], 10) : 1;
        noMoreSearchPages = false;
        consecutiveEmptyPages = 0;
        skippedGalleries = 0;
        activeSourceMode = !!sourceModeCheckbox.checked;

        const initialGalleries = discoverGalleriesFromDoc(document);
        if (!initialGalleries.length) {
            alert('No galleries found on this page (or everything here is blocked/filtered).');
            return;
        }

        seenGalleryUrls.clear();
        initialGalleries.forEach(gallery => seenGalleryUrls.add(gallery.url));
        galleryQueue = initialGalleries;
        boardImages = [];
        renderedCount = 0;
        isRunning = true;
        sourceModeCheckbox.disabled = true;
        createOverlay();

        setBoardState(
            STATES.LOADING,
            `Starting — ${galleryQueue.length} galleries queued${activeSourceMode ? ' (corrected-source mode)' : ''}…`
        );
        driveLoop();
    }

    function setupInfiniteScroll() {
        const sentinel = document.getElementById('ifap-board-sentinel');
        const grid = document.getElementById('ifap-board-grid');
        if (!sentinel || !grid || infiniteObserver) return;

        infiniteObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) driveLoop();
            });
        }, {
            root: grid,
            rootMargin: '0px 0px 600px 0px',
            threshold: 0
        });
        infiniteObserver.observe(sentinel);
    }

    // Keep a saved source-mode preference when stopping and restarting.
    updateLauncherVisibility();

})();
