
// ==UserScript==
// @name         YouTube Mobile Reload Fix + Auto Fullscreen
// @namespace    https://youtube.com/
// @version      7.1
// @description  Reloads when selecting a different video and attempts automatic fullscreen on playback.
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const LOG = '[YT Fix]';

    // --------------------------------------------------
    // 1. Reload when selecting a different video
    // --------------------------------------------------

    document.addEventListener('click', function (event) {
        const path = event.composedPath();

        // Ignore clicks inside the video player and controls.
        if (path.some(el =>
            el instanceof Element &&
            (
                el.id === 'movie_player' ||
                el.closest?.('#movie_player, .html5-video-player')
            )
        )) {
            return;
        }

        // Find the clicked link.
        const link = path.find(el =>
            el instanceof HTMLAnchorElement && el.href
        );

        if (!link) return;

        let url;

        try {
            url = new URL(link.href);
        } catch {
            return;
        }

        // Only handle YouTube video destinations.
        const isVideo =
            url.hostname === 'm.youtube.com' &&
            (
                url.pathname === '/watch' ||
                url.pathname.startsWith('/shorts/') ||
                url.pathname.startsWith('/live/')
            );

        if (!isVideo) return;

        // Avoid reloading the video already being watched.
        const current = new URL(location.href);

        if (
            url.pathname === current.pathname &&
            url.searchParams.get('v') === current.searchParams.get('v')
        ) {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        console.log(LOG, 'Video selected:', url.href);

        // Navigate to the selected video with a full page load.
        window.location.assign(url.href);

    }, true);


    // --------------------------------------------------
    // 2. Attempt fullscreen when video playback starts
    // --------------------------------------------------

    function enterFullscreen(video) {
        if (!video || document.fullscreenElement) return;

        // Prefer YouTube's own fullscreen button.
        const fullscreenButton = document.querySelector(
            '.ytp-fullscreen-button, button[aria-label*="Fullscreen"]'
        );

        if (fullscreenButton) {
            fullscreenButton.click();
            console.log(LOG, 'YouTube fullscreen button activated');
            return;
        }

        // Fallback: request fullscreen on the video itself.
        if (video.requestFullscreen) {
            video.requestFullscreen().then(() => {
                console.log(LOG, 'Video fullscreen activated');
            }).catch(error => {
                console.log(LOG, 'Fullscreen request rejected:', error);
            });
        }
    }

    function attachVideoListeners(video) {
        if (video.dataset.ytFixFullscreenAttached) return;

        video.dataset.ytFixFullscreenAttached = 'true';

        video.addEventListener('play', function () {
            enterFullscreen(video);
        });

        console.log(LOG, 'Fullscreen listener attached');
    }

    function scanForVideos() {
        document.querySelectorAll('video').forEach(attachVideoListeners);
    }

    // Watch for YouTube's dynamically-created video element.
    const observer = new MutationObserver(scanForVideos);

    function startObserver() {
        if (!document.documentElement) {
            setTimeout(startObserver, 50);
            return;
        }

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        scanForVideos();
    }

    startObserver();

})();
