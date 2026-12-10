// ==UserScript==
// @name          SDForge QoL
// @namespace     SDForge_QOL
// @match         http://127.0.0.1:7860/*
// @grant         none
// @downloadURL   https://github.com/masterofobzene/UserScriptRepo/raw/main/SFW/SDForge.user.js
// @updateURL     https://github.com/masterofobzene/UserScriptRepo/raw/main/SFW/SDForge.user.js
// @version       2.7
// @description   Quality-of-life improvements for Forge Neo and SD Queue viewer.
// @run-at        document-start
// @author        masterofobzene
// @homepage      https://github.com/masterofobzene/UserScriptRepo
// @license       GNU GPLv3
// ==/UserScript==

(function () {
    'use strict';

    const SETTINGS_KEY = 'sdforge_qa_settings';
    const defaults = { showSeed: true, showRandom: true, showReuse: true, showSave: true, showHires: true, ctrlScrollZoom: true, showViewerSaveBtns: true, enableViewerShortcuts: true, enableViewerCloseKey: true, showViewerLegend: true };
    let settings = Object.assign({}, defaults);
    try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
    const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} };

    const CANVAS_SELECTOR = '.forge-container';
    const keys = { w: false, a: false, s: false };
    const setKey = (e, value) => { const k = e.key ? e.key.toLowerCase() : ''; if (k in keys) keys[k] = value; };
    document.addEventListener('keydown', e => setKey(e, true), true);
    document.addEventListener('keyup', e => setKey(e, false), true);
    window.addEventListener('blur', () => { keys.w = keys.a = keys.s = false; });
    document.addEventListener('wheel', e => {
        if (!settings.ctrlScrollZoom) return;
        if (e.ctrlKey) return;
        if (keys.w || keys.a || keys.s) return;
        const t = e.target;
        if (!(t instanceof Element)) return;
        if (!t.closest(CANVAS_SELECTOR)) return;
        e.stopPropagation();
    }, true);

    const $ = s => document.querySelector(s);
    const BTN_SIZE = 44;
    const BTN_GAP = 10;
    const POLL_MS = 150;
    const NAV_LOCK_MS = 120;
    const SAVE_LOCK_MS = 250;

    const getSDQViewer = () => Array.from(document.querySelectorAll('.sdq-viewer')).find(v => v.getClientRects().length > 0) || null;
    const getSDQImage = () => getSDQViewer()?.querySelector('.sdq-viewer-img') || null;

    const getPrev = () => {
        const v = getSDQViewer();
        if (v) return v.querySelector('.sdq-prev');
        return $('.modalPrev') || $('#modal_prev') || $('[title="Previous Image"]') || $('[title="Previous image"]');
    };
    const getNext = () => {
        const v = getSDQViewer();
        if (v) return v.querySelector('.sdq-next');
        return $('.modalNext') || $('#modal_next') || $('[title="Next Image"]') || $('[title="Next image"]');
    };
    const getOrigSave = () => document.getElementById('modal_save') || $('.modalSave');
    const getClose = () => {
        const v = getSDQViewer();
        if (v) return v.querySelector('.sdq-vclose');
        return $('.modalClose') || $('#modal_close') || $('[title="Close"]') || $('[title="close"]') || $('.modalControls [aria-label="Close"]');
    };
    const modalIsOpen = () => {
        if (getSDQViewer()) return true;
        const p = getPrev();
        return !!p && p.getClientRects().length > 0;
    };

    function clickOnce(el) { if (el) el.click(); }

    let navLocked = false;
    let saveLocked = false;
    let closeLocked = false;

    function navPrev() { if (navLocked) return; navLocked = true; clickOnce(getPrev()); setTimeout(() => { navLocked = false; }, NAV_LOCK_MS); }
    function navNext() { if (navLocked) return; navLocked = true; clickOnce(getNext()); setTimeout(() => { navLocked = false; }, NAV_LOCK_MS); }
    function navClose() { if (closeLocked) return; closeLocked = true; clickOnce(getClose()); setTimeout(() => { closeLocked = false; }, NAV_LOCK_MS); }

    function pickExtension(blobType) {
        const t = (blobType || '').toLowerCase();
        if (t.includes('jpeg') || t.includes('jpg')) return 'jpg';
        if (t.includes('webp')) return 'webp';
        if (t.includes('gif')) return 'gif';
        if (t.includes('bmp')) return 'bmp';
        return 'png';
    }

    async function tryServerSave(image) {
        if (!image || !image.src) return false;
        const m = image.src.match(/\/sd-queue\/jobs\/([^/]+)\/image\/(\d+)/);
        if (!m) return false;
        const jobId = m[1];
        const idx = m[2];
        try {
            const res = await fetch(`/sd-queue/jobs/${jobId}/save/${idx}`, { method: 'POST', credentials: 'same-origin' });
            if (!res.ok) {
                console.warn('[SDForge QoL] save endpoint returned', res.status);
                return false;
            }
            const data = await res.json();
            if (data.diagnostic) console.log('[SDForge QoL] diagnostic', data.diagnostic);
            console.log('[SDForge QoL] saved to', data.saved);
            return true;
        } catch (e) {
            console.warn('[SDForge QoL] save endpoint failed', e);
            return false;
        }
    }

    async function downloadSDQImage(image) {
        if (!image || !image.src) return;
        const url = image.src;
        try {
            const res = await fetch(url, { credentials: 'same-origin' });
            if (!res.ok) throw new Error('fetch failed');
            const blob = await res.blob();
            const ext = pickExtension(blob.type);
            const blobURL = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobURL;
            a.download = `sdqueue_${Date.now()}.${ext}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobURL), 5000);
        } catch (e) {
            console.warn('[SDForge QoL] browser download failed', e);
            const a = document.createElement('a');
            a.href = url;
            a.download = `sdqueue_${Date.now()}.png`;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
    }

    async function navSave() {
        if (saveLocked) return;
        saveLocked = true;
        try {
            const sdqImg = getSDQImage();
            if (sdqImg && await tryServerSave(sdqImg)) return;
            const orig = getOrigSave();
            if (orig && orig.getClientRects().length > 0) { clickOnce(orig); return; }
            if (sdqImg && sdqImg.src) { await downloadSDQImage(sdqImg); return; }
            if (orig) clickOnce(orig);
        } finally {
            setTimeout(() => { saveLocked = false; }, SAVE_LOCK_MS);
        }
    }

    function makeSaveButton(id) {
        const btn = document.createElement('span');
        btn.id = id;
        btn.title = 'Save Image (Forge output path)';
        btn.textContent = '🖫';
        btn.style.cssText = [
            'position: fixed', 'z-index: 10001', 'display: none',
            `width: ${BTN_SIZE}px`, `height: ${BTN_SIZE}px`, `line-height: ${BTN_SIZE}px`,
            'text-align: center', 'font-size: 26px', 'color: #fff',
            'background: rgba(0,0,0,0.45)', 'border: 1px solid rgba(255,255,255,0.35)',
            'border-radius: 8px', 'box-shadow: 0 2px 8px rgba(0,0,0,0.4)',
            'cursor: pointer', 'user-select: none', 'transition: background 0.15s'
        ].join(';') + ';';
        btn.addEventListener('mouseenter', () => { btn.style.background = 'rgba(0,0,0,0.75)'; });
        btn.addEventListener('mouseleave', () => { btn.style.background = 'rgba(0,0,0,0.45)'; });
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); navSave(); });
        return btn;
    }

    const saveLeft = makeSaveButton('modal_save_extra_left');
    const saveRight = makeSaveButton('modal_save_extra_right');

    const legend = document.createElement('div');
    legend.id = 'modal_shortcut_legend';
    legend.style.cssText = [
        'position: fixed', 'z-index: 10001', 'display: none',
        'top: 8px', 'left: 50%', 'transform: translateX(-50%)',
        'padding: 4px 12px', 'background: rgba(0,0,0,0.55)', 'color: #eee',
        'font: 12px/1.4 monospace', 'border: 1px solid rgba(255,255,255,0.25)',
        'border-radius: 6px', 'user-select: none', 'pointer-events: none', 'white-space: nowrap'
    ].join(';') + ';';

    function legendText() {
        const parts = [];
        if (settings.enableViewerShortcuts) parts.push('A prev', 'D next', 'S save');
        if (settings.enableViewerCloseKey) parts.push('Q close');
        return parts.join('  ·  ');
    }

    let lastViewerState = '';

    function updateViewerButtons() {
        if (!document.body) return;
        if (!document.body.contains(saveLeft)) document.body.appendChild(saveLeft);
        if (!document.body.contains(saveRight)) document.body.appendChild(saveRight);
        if (!document.body.contains(legend)) document.body.appendChild(legend);
        const viewerOpen = modalIsOpen();
        if (settings.showViewerLegend && viewerOpen && legendText().length) {
            legend.textContent = legendText();
            legend.style.display = 'block';
        } else {
            legend.style.display = 'none';
        }
        if (!settings.showViewerSaveBtns) {
            saveLeft.style.display = 'none';
            saveRight.style.display = 'none';
            lastViewerState = 'hidden';
            return;
        }
        const prev = getPrev();
        const next = getNext();
        if (!prev || !next || !viewerOpen) {
            saveLeft.style.display = 'none';
            saveRight.style.display = 'none';
            lastViewerState = 'hidden';
            return;
        }
        const p = prev.getBoundingClientRect();
        const n = next.getBoundingClientRect();
        const state = [
            Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height),
            Math.round(n.left), Math.round(n.top), Math.round(n.width), Math.round(n.height),
            window.innerWidth, window.innerHeight
        ].join('|');
        if (state === lastViewerState) return;
        lastViewerState = state;
        saveLeft.style.display = 'block';
        saveRight.style.display = 'block';
        const leftX = p.left + p.width / 2 - BTN_SIZE / 2;
        const rightX = n.left + n.width / 2 - BTN_SIZE / 2;
        const topY = Math.max(6, Math.min(p.top, n.top) - BTN_SIZE - BTN_GAP);
        saveLeft.style.left = Math.max(6, leftX) + 'px';
        saveLeft.style.top = topY + 'px';
        saveRight.style.left = Math.min(window.innerWidth - BTN_SIZE - 6, rightX) + 'px';
        saveRight.style.top = topY + 'px';
    }

    setInterval(updateViewerButtons, POLL_MS);
    window.addEventListener('resize', () => { lastViewerState = ''; updateViewerButtons(); });

    document.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (!modalIsOpen()) return;
        if (e.repeat) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
            const v = getSDQViewer();
            if (v) {
                if (!v.contains(t)) return;
            } else {
                const p = getPrev();
                const modal = p && p.parentElement;
                if (!modal || !modal.contains(t)) return;
            }
        }
        const k = (e.key || '').toLowerCase();
        if (settings.enableViewerShortcuts) {
            if (k === 'a') { e.preventDefault(); e.stopImmediatePropagation(); navPrev(); return; }
            if (k === 'd') { e.preventDefault(); e.stopImmediatePropagation(); navNext(); return; }
            if (k === 's') { e.preventDefault(); e.stopImmediatePropagation(); navSave(); return; }
        }
        if (settings.enableViewerCloseKey && k === 'q') {
            e.preventDefault();
            e.stopImmediatePropagation();
            navClose();
        }
    }, true);

    function boot() {
        const app = document.querySelector('gradio-app');
        if (!app) return false;
        app.addEventListener('domchange', initAll);
        setInterval(initAll, 800);
        return true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }

    const MENU_ID = 'sdforge_options_menu';
    const POPUP_STYLE = `position:fixed;z-index:2147483647;background:#2b2b2b;color:#eee;border:1px solid #555;border-radius:6px;padding:8px 10px;min-width:220px;box-shadow:0 4px 16px rgba(0,0,0,.6);font-size:13px;text-align:left;display:none;`;

    function getMenu() {
        let menu = document.getElementById(MENU_ID);
        if (menu) return menu;
        menu = document.createElement('div');
        menu.id = MENU_ID;
        menu.style.cssText = POPUP_STYLE;
        const items = [
            ['showSeed', 'Show seed box'],
            ['showRandom', 'Show Random'],
            ['showReuse', 'Show Reuse'],
            ['showSave', 'Show Save'],
            ['showHires', 'Show Hires toggle'],
            ['ctrlScrollZoom', 'Ctrl+Scroll to zoom canvas'],
            ['showViewerSaveBtns', 'Viewer: extra save buttons'],
            ['enableViewerShortcuts', 'Viewer: A / D / S shortcuts'],
            ['enableViewerCloseKey', 'Viewer: Q closes viewer'],
            ['showViewerLegend', 'Viewer: show shortcut legend']
        ];
        items.forEach(([key, label]) => {
            const row = document.createElement('label');
            row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer;color:#eee;';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = !!settings[key];
            cb.addEventListener('change', () => {
                settings[key] = cb.checked;
                saveSettings();
                applyVisibility();
                updateViewerButtons();
            });
            row.appendChild(cb);
            row.appendChild(document.createTextNode(label));
            menu.appendChild(row);
        });
        document.body.appendChild(menu);
        document.addEventListener('click', e => {
            if (!(e.target instanceof Element)) return;
            if (e.target.closest(`#${MENU_ID}`)) return;
            if (e.target.classList && e.target.classList.contains('sdforge_options_btn')) return;
            menu.style.display = 'none';
        }, true);
        return menu;
    }

    function toggleMenu(anchorBtn) {
        const menu = getMenu();
        if (menu.style.display === 'block') { menu.style.display = 'none'; return; }
        menu.style.display = 'block';
        const r = anchorBtn.getBoundingClientRect();
        menu.style.top = (r.bottom + 6) + 'px';
        const mw = menu.offsetWidth;
        let left = r.right - mw;
        if (left < 8) left = 8;
        menu.style.left = left + 'px';
    }

    function buildOptionsButton(anchor) {
        const btn = document.createElement('span');
        btn.setAttribute('role', 'button');
        btn.tabIndex = 0;
        btn.className = 'sdforge_options_btn';
        btn.textContent = 'Options ⚙';
        btn.title = 'Options';
        btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:auto;min-width:0;flex:0 0 auto;padding:6px 12px;font-size:13px;line-height:1.3;white-space:nowrap;cursor:pointer;user-select:none;background:#ddd;color:#111;border:1px solid #999;border-radius:4px;';
        const handler = e => { e.stopPropagation(); e.stopImmediatePropagation(); e.preventDefault(); toggleMenu(btn); };
        btn.addEventListener('mousedown', e => e.stopPropagation(), true);
        btn.addEventListener('click', handler, true);
        btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(e); } }, true);
        anchor.appendChild(btn);
        return btn;
    }

    function applyVisibility() {
        const seed = document.getElementById('custom_seed_box_txt2img');
        const seedI = document.getElementById('custom_seed_box_img2img');
        [seed, seedI].forEach(el => { if (el) el.style.display = settings.showSeed ? '' : 'none'; });
        ['txt2img', 'img2img'].forEach(tab => {
            const row = document.getElementById(`custom_controls_row_${tab}`);
            if (!row) return;
            if (row._randomBtn) row._randomBtn.style.display = settings.showRandom ? '' : 'none';
            if (row._reuseBtn) row._reuseBtn.style.display = settings.showReuse ? '' : 'none';
            if (row._saveBtn) row._saveBtn.style.display = settings.showSave ? '' : 'none';
            if (row._hiresBtn) row._hiresBtn.style.display = settings.showHires ? '' : 'none';
        });
    }

    function initAll() {
        initTab('txt2img');
        initTab('img2img');
    }

    function initTab(tab) {
        const gallery = document.getElementById(`${tab}_gallery`);
        if (!gallery) return;
        const seedInput = document.querySelector(`#${tab}_seed input`);
        const randomBtn = document.getElementById(`${tab}_random_seed`);
        const reuseBtn = document.getElementById(`${tab}_reuse_seed`);
        const saveBtn = document.getElementById(`save_${tab}`);
        let hiresInput = document.querySelector(`#${tab}_enable_hr input[type="checkbox"]`);
        if (!hiresInput && tab === 'txt2img') {
            hiresInput = document.querySelector('input[type="checkbox"][id*="enable_hr"]') ||
                document.querySelector('label:has(input[type="checkbox"]) input[type="checkbox"]:not([id*="prompt"])');
        }
        const generateBtn = document.getElementById(`${tab}_generate`);
        const interruptBtn = document.getElementById(`${tab}_interrupt`);
        const interrupting = document.getElementById(`${tab}_interrupting`);
        const rowId = `custom_controls_row_${tab}`;
        const seedId = `custom_seed_box_${tab}`;
        if (!seedInput || !randomBtn || !reuseBtn || !saveBtn || !generateBtn || !interruptBtn || !interrupting) {
            console.log(`[Custom UI Buttons] Missing elements (${tab}):`, {
                seed: !!seedInput, random: !!randomBtn, reuse: !!reuseBtn, save: !!saveBtn, hires: !!hiresInput
            });
            return;
        }
        if (document.getElementById(rowId)) { applyVisibility(); return; }

        const seedBox = document.createElement('div');
        seedBox.id = seedId;
        seedBox.style.cssText = 'padding:6px 12px;background:#e0e0e0;border-radius:4px;font-family:monospace;font-weight:bold;min-width:140px;text-align:center;margin:8px 0;';
        seedBox.textContent = 'Seed: waiting...';

        let lastSeed = '-1';
        const updateSeed = () => {
            const val = seedInput.value.trim();
            lastSeed = val || '-1';
            seedBox.textContent = `Seed: ${lastSeed}`;
        };
        seedInput.addEventListener('input', updateSeed);
        randomBtn.addEventListener('click', () => {
            setTimeout(() => { seedBox.textContent = 'Seed: -1'; lastSeed = '-1'; }, 50);
        });

        const row = document.createElement('div');
        row.id = rowId;
        row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:8px 0;padding:6px;background:#f0f0f0;border-radius:6px;';

        const smartBtn = document.createElement('button');
        smartBtn.className = generateBtn.className;
        smartBtn.style.minWidth = '140px';
        smartBtn.style.fontWeight = 'bold';
        smartBtn.style.flexShrink = '0';

        function updateSmartBtn() {
            let text = 'Generate';
            if (interrupting.style.display !== 'none' && interrupting.style.display !== '') {
                text = 'Interrupting...';
            } else if (interruptBtn.style.display !== 'none' && interruptBtn.style.display !== '') {
                text = 'Interrupt';
            }
            smartBtn.textContent = text;
            smartBtn.style.background = '';
        }

        smartBtn.onclick = () => {
            if (smartBtn.textContent === 'Generate') generateBtn.click();
            else interruptBtn.click();
        };

        const observer = new MutationObserver(updateSmartBtn);
        observer.observe(interruptBtn, { attributes: true, attributeFilter: ['style'] });
        observer.observe(interrupting, { attributes: true, attributeFilter: ['style'] });
        observer.observe(generateBtn, { attributes: true });
        row.appendChild(smartBtn);

        let queueTries = 0;
        const addQueueClone = () => {
            if (row._queueBtn) return true;
            if (typeof window[`sdqArgs_${tab}`] !== 'function') return false;
            const orig = document.getElementById(`${tab}_sdq_add`);
            if (!orig) return false;
            const btn = document.createElement('button');
            btn.innerHTML = orig.innerHTML;
            btn.className = orig.className;
            btn.title = orig.title || 'Add these exact settings to the queue';
            btn.style.minWidth = '80px';
            btn.style.flexShrink = '0';
            btn.onclick = () => orig.click();
            row.insertBefore(btn, smartBtn.nextSibling);
            row._queueBtn = btn;
            return true;
        };
        const tryQueueClone = () => {
            if (addQueueClone()) return;
            if (++queueTries > 8) return;
            setTimeout(tryQueueClone, 250);
        };
        tryQueueClone();

        const addBtn = (orig, text = orig.innerHTML) => {
            const b = document.createElement('button');
            b.innerHTML = text;
            b.className = orig.className;
            b.style.minWidth = '80px';
            b.style.flexShrink = '0';
            b.onclick = () => orig.click();
            row.appendChild(b);
            return b;
        };

        row._randomBtn = addBtn(randomBtn);
        row._reuseBtn = addBtn(reuseBtn);
        row._saveBtn = addBtn(saveBtn);

        if (hiresInput) {
            const toggleBtn = document.createElement('button');
            toggleBtn.className = randomBtn.className;
            toggleBtn.style.cssText = 'min-width:90px !important;padding:4px 8px !important;font-size:13px !important;white-space:wrap !important;line-height:1.3 !important;flex-shrink:0 !important;';
            const updateToggle = () => { toggleBtn.textContent = hiresInput.checked ? 'Hires ON' : 'Hires OFF'; };
            updateToggle();
            toggleBtn.onclick = () => { hiresInput.click(); setTimeout(updateToggle, 50); };
            hiresInput.addEventListener('change', updateToggle);
            row.appendChild(toggleBtn);
            row._hiresBtn = toggleBtn;
        }

        buildOptionsButton(row);

        const parent = gallery.parentNode;
        parent.insertBefore(seedBox, gallery);
        parent.insertBefore(row, gallery);

        const galleryObserver = new MutationObserver(() => { setTimeout(updateSeed, 400); });
        galleryObserver.observe(gallery, { childList: true, subtree: true });
        reuseBtn.addEventListener('click', () => { setTimeout(updateSeed, 400); });

        updateSeed();
        updateSmartBtn();
        applyVisibility();
        console.log(`[Custom UI Buttons] Row added (${tab})`);
    }
})();
