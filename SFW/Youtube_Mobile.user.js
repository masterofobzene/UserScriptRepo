
// ==UserScript==
// @name         YouTube Mobile Auto Fullscreen + Auto Reload
// @namespace    https://violentmonkey.github.io/
// @version      2.0.0
// @description  Reload after video interactions and automatically fullscreen playback
// @match        https://m.youtube.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    const RELOAD_DELAY = 500;
    const RELOAD_KEY = 'yt_auto_reload_pending';

    let currentVideo = null;
    let fullscreenRequested = false;
    let reloadTimer = null;

    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    // Reload after a user interaction with the video player.
    function scheduleReload() {
        if (sessionStorage.getItem(RELOAD_KEY) === '1') return;
        if (reloadTimer) return;

        sessionStorage.setItem(RELOAD_KEY, '1');

        reloadTimer = setTimeout(() => {
            location.reload();
        }, RELOAD_DELAY);
    }

    // Detect taps on the video and playback controls.
    document.addEventListener('click', event => {
        const target = event.target;

        if (
            target.closest('video') ||
            target.closest('#movie_player') ||
            target.closest('.html5-video-container') ||
            target.closest('.ytp-chrome-controls')
        ) {
            scheduleReload();
        }
    }, true);

    // Also detect touch interactions.
    document.addEventListener('touchend', event => {
        const target = event.target;

        if (
            target.closest('video') ||
            target.closest('#movie_player') ||
            target.closest('.html5-video-container') ||
            target.closest('.ytp-chrome-controls')
        ) {
            scheduleReload();
        }
    }, true);

    function requestFullscreen(video) {
        if (!video || fullscreenRequested) return;

        fullscreenRequested = true;

        const player = document.querySelector('#movie_player') ||
                       video.parentElement;

        const promise = (player || video).requestFullscreen?.();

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
        const video = getVideo();

        if (video && video !== currentVideo) {
            currentVideo = video;
            fullscreenRequested = false;

            if (!video.paused) handlePlayback();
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

    // Clear reload protection after the page has successfully loaded.
    if (sessionStorage.getItem(RELOAD_KEY) === '1') {
        sessionStorage.removeItem(RELOAD_KEY);
    }

    handlePlayback();

})();
