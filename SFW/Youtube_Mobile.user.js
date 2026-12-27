// ==UserScript==
// @name         YouTube Mobile Reload Fix + Auto Fullscreen
// @namespace    https://youtube.com/
// @version      10.0
// @description  Reloads on video selection and skip, auto-plays after reload, fullscreen on playback.
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const LOG = '[YT Fix]';
    const FLAG = 'ytFixAutoPlay';
    const BOX = '#player-container-id'; // player AND its controls

    document.addEventListener('click', function (event) {
        const path = event.composedPath();

        if (path.some(el => el instanceof Element &&
            el.closest(BOX + ', #movie_player, .html5-video-player'))) return;

        const link = path.find(el => el instanceof HTMLAnchorElement && el.href);
        if (!link) return;

        const url = new URL(link.href, location.href);
        const isVideo = url.hostname === 'm.youtube.com' &&
            (url.pathname === '/watch' ||
             url.pathname.startsWith('/shorts/') ||
             url.pathname.startsWith('/live/'));
        if (!isVideo) return;

        const current = new URL(location.href);
        if (url.pathname === current.pathname &&
            url.searchParams.get('v') === current.searchParams.get('v')) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        sessionStorage.setItem(FLAG, '1');
        window.location.assign(url.href);
    }, true);

    function requestYouTubeFullscreen() {
        if (document.fullscreenElement || document.webkitFullscreenElement) return;

        const box = document.querySelector(BOX);
        const request = box && (box.requestFullscreen || box.webkitRequestFullscreen);
        if (!request) return;

        const onReject = error => {
            console.log(LOG, 'Fullscreen needs a tap:', error);
            // try once more on the next tap on the player
            box.addEventListener('click', () => request.call(box), { once: true });
        };

        try {
            const p = request.call(box);
            if (p && p.catch) p.catch(onReject);
        } catch (error) {
            onReject(error);
        }
    }

    let autoPlayArmed = sessionStorage.getItem(FLAG) === '1';

    function disarm() {
        autoPlayArmed = false;
        sessionStorage.removeItem(FLAG);
    }

    function tryAutoPlay(video) {
        if (!autoPlayArmed) return;
        if (!video.paused) return disarm();

        const p = video.play();
        if (!p || !p.catch) return;

        p.then(disarm).catch(() => {
            const retry = () => {
                document.removeEventListener('click', retry, true);
                document.removeEventListener('touchend', retry, true);
                video.play().then(disarm).catch(() => {});
            };
            document.addEventListener('click', retry, true);
            document.addEventListener('touchend', retry, true);
        });
    }

    function attachVideoListeners(video) {
        if (video.dataset.ytFixAttached) return;
        video.dataset.ytFixAttached = 'true';

        video.addEventListener('play', () => {
            setTimeout(requestYouTubeFullscreen, 250);
        });

        const scheduleAutoPlay = () => setTimeout(() => tryAutoPlay(video), 400);

        if (video.readyState >= 2) scheduleAutoPlay();
        else video.addEventListener('canplay', scheduleAutoPlay, { once: true });
    }

    function scanForVideos() {
        document.querySelectorAll('video').forEach(attachVideoListeners);
    }

    (function startObserver() {
        if (!document.documentElement) return setTimeout(startObserver, 50);
        new MutationObserver(scanForVideos).observe(document.documentElement, {
            childList: true,
            subtree: true
        });
        scanForVideos();
    })();

    let currentVideoKey = null;

    setInterval(function () {
        const u = new URL(location.href);
        const key = u.searchParams.get('v') || u.pathname;
        if (currentVideoKey === null) {
            currentVideoKey = key;
            return;
        }
        if (key !== currentVideoKey) {
            currentVideoKey = key; // reload only once
            sessionStorage.setItem(FLAG, '1');
            window.location.reload();
        }
    }, 300);
})();
