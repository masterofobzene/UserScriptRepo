// ==UserScript==
// @name         YouTube Mobile Reload Fix + Auto Fullscreen
// @namespace    https://youtube.com/
// @version      8.0
// @description  Fullscreen with controls, reload on video selection, autoplay on skip/next without reloading.
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const LOG = '[YT Fix]';
    const FLAG = 'ytFixAutoPlay';
    // This box holds BOTH the player and the mobile controls.
    // Fullscreening #movie_player alone leaves the controls outside.
    const BOX = '#player-container-id';

    let armed = false;        // we want the current video to start
    let armTimer = null;
    let wantFullscreen = false;
    let mutedByUs = false;

    const isVideoPage = u =>
        u.pathname === '/watch' ||
        u.pathname.startsWith('/shorts/') ||
        u.pathname.startsWith('/live/');

    const videoKey = u => u.searchParams.get('v') || u.pathname;

    const mainVideo = () =>
        document.querySelector('#movie_player video, ' + BOX + ' video, video');

    const isFullscreen = () =>
        !!(document.fullscreenElement || document.webkitFullscreenElement);

    /* ---------- fullscreen ---------- */

    function goFullscreen() {
        if (isFullscreen()) return;
        const box = document.querySelector(BOX);
        const video = mainVideo();
        const request = box && (box.requestFullscreen || box.webkitRequestFullscreen);

        const failed = e => {
            wantFullscreen = true; // retry on the next tap
            console.log(LOG, 'Fullscreen needs a tap:', e);
        };

        try {
            if (request) {
                const p = request.call(box);
                if (p && p.catch) p.catch(failed);
            } else if (video && video.webkitEnterFullscreen) {
                video.webkitEnterFullscreen(); // iPhone: native controls
            }
        } catch (e) {
            failed(e);
        }
    }

    /* ---------- autoplay ---------- */

    function tryPlay() {
        const video = mainVideo();
        if (!armed || !video || !video.paused) return;

        const p = video.play();
        if (!p || !p.catch) return;

        p.catch(error => {
            if (error.name !== 'NotAllowedError') return;
            // Browser blocks sound without a tap: start muted
            video.muted = true;
            mutedByUs = true;
            video.play().catch(() => {});
        });
    }

    function arm() {
        armed = true;
        clearTimeout(armTimer);
        [300, 1000, 2000, 3500].forEach(ms => setTimeout(tryPlay, ms));
        armTimer = setTimeout(() => {
            armed = false;
            sessionStorage.removeItem(FLAG);
        }, 6000);
    }

    // Media events don't bubble, but capture on document sees them,
    // including after YouTube swaps the source or the <video> element.
    ['loadeddata', 'canplay'].forEach(type =>
        document.addEventListener(type, tryPlay, true));

    document.addEventListener('play', e => {
        if (e.target !== mainVideo()) return;
        wantFullscreen = true;
        setTimeout(goFullscreen, 250);
    }, true);

    document.addEventListener('fullscreenchange', () => {
        if (isFullscreen()) wantFullscreen = false;
    });

    // After a reload, the first tap unmutes and enters fullscreen
    function onTap(event) {
        const video = mainVideo();
        if (!video) return;

        if (mutedByUs) {
            video.muted = false;
            mutedByUs = false;
        }

        if (wantFullscreen && event.target.closest?.(BOX)) {
            wantFullscreen = false;
            goFullscreen();
        }
    }

    document.addEventListener('click', onTap, true);
    document.addEventListener('touchend', onTap, true);

    /* ---------- reload on selection ---------- */

    document.addEventListener('click', event => {
        const path = event.composedPath();

        if (path.some(el => el instanceof Element &&
            el.closest(BOX + ', #movie_player, .html5-video-player'))) return;

        const link = path.find(el => el instanceof HTMLAnchorElement && el.href);
        if (!link) return;

        const url = new URL(link.href, location.href);
        if (url.hostname !== 'm.youtube.com' || !isVideoPage(url)) return;
        if (videoKey(url) === videoKey(new URL(location.href))) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        sessionStorage.setItem(FLAG, '1');
        location.assign(url.href);
    }, true);

    /* ---------- skip / next / other navigation ---------- */

    let lastUrl = new URL(location.href);

    setInterval(() => {
        const url = new URL(location.href);
        const previous = lastUrl;
        lastUrl = url;

        if (!isVideoPage(url) || videoKey(url) === videoKey(previous)) return;

        if (isVideoPage(previous)) {
            // Skip/next: NO reload, so fullscreen and play permission survive
            console.log(LOG, 'Next video');
            arm();
        } else {
            // Opened a video from a list without a normal link
            sessionStorage.setItem(FLAG, '1');
            location.reload();
        }
    }, 300);

    if (sessionStorage.getItem(FLAG) === '1') arm();

    const style = document.createElement('style');
    style.textContent = `
        ${BOX}:fullscreen {
            position: fixed !important; inset: 0 !important;
            width: 100% !important; height: 100% !important;
            padding: 0 !important; background: #000;
        }
        ${BOX}:fullscreen #player,
        ${BOX}:fullscreen #movie_player,
        ${BOX}:fullscreen .html5-video-container {
            width: 100% !important; height: 100% !important;
        }
        ${BOX}:fullscreen video {
            width: 100% !important; height: 100% !important;
            left: 0 !important; top: 0 !important;
            object-fit: contain !important;
        }`;

    (function addStyle() {
        if (document.documentElement) document.documentElement.appendChild(style);
        else setTimeout(addStyle, 50);
    })();
})();
