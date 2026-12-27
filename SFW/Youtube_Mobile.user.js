
// ==UserScript==
// @name         YouTube Mobile Auto Fullscreen + Auto Reload
// @namespace    https://violentmonkey.github.io/
// @version      2.0.0
// @description  Auto fullscreen and reload after selecting a video
// @match        https://m.youtube.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let currentVideo = null;
    let fullscreenRequested = false;
    let reloadPending = false;
    let lastURL = location.href;

    // Detect navigation to a different video.
    function checkNavigation() {
        const url = location.href;

        if (url === lastURL) return;

        const previousURL = new URL(lastURL);
        const newURL = new URL(url);

        lastURL = url;

        // Reload only when selecting a different watch video.
        if (
            newURL.pathname === '/watch' &&
            newURL.searchParams.has('v') &&
            (
                previousURL.searchParams.get('v') !==
                newURL.searchParams.get('v')
            )
        ) {
            if (reloadPending) return;

            reloadPending = true;
            location.reload();
        }
    }

    // Detect YouTube SPA navigation.
    const originalPushState = history.pushState;
    history.pushState = function (...args) {
        originalPushState.apply(this, args);
        checkNavigation();
    };

    window.addEventListener('popstate', checkNavigation);

    // Fullscreen functionality.
    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    function requestFullscreen(video) {
        if (!video || fullscreenRequested) return;

        fullscreenRequested = true;

        const player = document.querySelector('#movie_player');
        const target = player || video;

        const promise = target.requestFullscreen?.();

        if (promise?.catch) {
            promise.catch(() => {
                fullscreenRequested = false;
            });
        } else if (!promise) {
            fullscreenRequested = false;
        }
    }

    function handlePlayback() {
        const video = getVideo();
        if (!video) return;

        if (video !== currentVideo) {
            currentVideo = video;
            fullscreenRequested = false;
        }

        if (!video.paused && !video.ended) {
            requestFullscreen(video);
        }
    }

    document.addEventListener('play', handlePlayback, true);

    const observer = new MutationObserver(() => {
        checkNavigation();

        const video = getVideo();

        if (video && video !== currentVideo) {
            currentVideo = video;
            fullscreenRequested = false;

            if (!video.paused) {
                handlePlayback();
            }
        }
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullscreenRequested = false;
        }
    });

    handlePlayback();

})();
