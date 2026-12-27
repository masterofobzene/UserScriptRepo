
// ==UserScript==
// @name         YouTube Mobile Auto Reload + Fullscreen
// @namespace    https://violentmonkey.github.io/
// @version      3.0.0
// @description  Reload after clicking a video link and auto fullscreen
// @match        https://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let reloadTarget = null;
    let currentVideo = null;
    let fullscreenRequested = false;

    // Identify actual YouTube video links.
    function getVideoURL(element) {
        const link = element.closest?.('a[href]');
        if (!link) return null;

        try {
            const url = new URL(link.href, location.href);

            if (
                url.hostname !== 'm.youtube.com' &&
                url.hostname !== 'www.youtube.com'
            ) return null;

            if (url.pathname !== '/watch') return null;

            const videoId = url.searchParams.get('v');
            if (!videoId) return null;

            return url.href;
        } catch {
            return null;
        }
    }

    // Detect clicks on video links, not player controls.
    document.addEventListener('click', (event) => {
        const videoURL = getVideoURL(event.target);

        if (!videoURL) return;

        const current = new URL(location.href);
        const target = new URL(videoURL);

        if (
            current.pathname === '/watch' &&
            current.searchParams.get('v') ===
            target.searchParams.get('v')
        ) return;

        reloadTarget = target.href;

        // YouTube SPA navigation gets intercepted.
        // Wait for it to navigate before reloading.
        setTimeout(() => {
            if (
                reloadTarget &&
                location.pathname === '/watch' &&
                location.searchParams.get('v') ===
                target.searchParams.get('v')
            ) {
                location.reload();
                reloadTarget = null;
            }
        }, 500);

    }, true);

    // Fullscreen functionality.
    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    function handlePlayback() {
        const video = getVideo();
        if (!video) return;

        if (video !== currentVideo) {
            currentVideo = video;
            fullscreenRequested = false;
        }

        if (video.paused || video.ended || fullscreenRequested) return;

        fullscreenRequested = true;

        const player = document.querySelector('#movie_player') || video;

        const promise = player.requestFullscreen?.();

        if (promise?.catch) {
            promise.catch(() => {
                fullscreenRequested = false;
            });
        } else if (!promise) {
            fullscreenRequested = false;
        }
    }

    document.addEventListener('play', handlePlayback, true);

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullscreenRequested = false;
        }
    });

    // Observe dynamically created video elements.
    const observer = new MutationObserver(() => {
        const video = getVideo();

        if (video && video !== currentVideo) {
            currentVideo = video;
            fullscreenRequested = false;

            if (!video.paused) handlePlayback();
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        handlePlayback();
    });

})();
