// ==UserScript==
// @name         YouTube Mobile Reload Fix + Auto Fullscreen
// @namespace    https://youtube.com/
// @version      7.3
// @description  Reloads when selecting a different video and enters fullscreen on playback in landscape.
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const LOG = '[YT Fix]';

    document.addEventListener('click', function (event) {
        const path = event.composedPath();

        if (path.some(el =>
            el instanceof Element &&
            (
                el.id === 'movie_player' ||
                el.closest?.('#movie_player, .html5-video-player')
            )
        )) {
            return;
        }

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

        const isVideo =
            url.hostname === 'm.youtube.com' &&
            (
                url.pathname === '/watch' ||
                url.pathname.startsWith('/shorts/') ||
                url.pathname.startsWith('/live/')
            );

        if (!isVideo) return;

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

        window.location.assign(url.href);

    }, true);

    function isLandscape() {
        return window.matchMedia('(orientation: landscape)').matches;
    }

    function enterFullscreen(video) {
        if (!video || document.fullscreenElement) return;
        if (!isLandscape()) return;

        const player = document.querySelector('#movie_player');

        if (!player || !player.requestFullscreen) {
            console.log(LOG, 'Player fullscreen unavailable');
            return;
        }

        player.requestFullscreen().then(() => {
            console.log(LOG, 'Player fullscreen activated');
        }).catch(error => {
            console.log(LOG, 'Fullscreen request rejected:', error);
        });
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
