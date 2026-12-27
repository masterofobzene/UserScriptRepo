
// ==UserScript==
// @name         YouTube Mobile Auto Reload + Fullscreen
// @namespace    violentmonkey
// @version      5.1
// @description  Reload on video selection and auto fullscreen
// @match        https://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let currentVideoId = null;
    let fullscreenRequested = false;
    let lastURL = location.href;
    let reloadScheduled = false;

    function getVideoId(url) {
        try {
            const parsed = new URL(url);
            if (parsed.pathname === '/watch') {
                return parsed.searchParams.get('v');
            }

            const match = parsed.pathname.match(/^\/(shorts|live)\/([^/]+)/);
            return match ? match[2] : null;
        } catch {
            return null;
        }
    }

    // Detect YouTube navigation to a different video.
    function checkNavigation() {
        const newURL = location.href;

        if (newURL === lastURL) return;

        const oldId = getVideoId(lastURL);
        const newId = getVideoId(newURL);

        lastURL = newURL;

        if (newId && newId !== oldId && !reloadScheduled) {
            reloadScheduled = true;

            setTimeout(() => {
                location.reload();
            }, 300);
        }
    }

    // Monitor SPA navigation.
    const originalPushState = history.pushState;

    history.pushState = function (...args) {
        originalPushState.apply(this, args);
        checkNavigation();
    };

    window.addEventListener('popstate', checkNavigation);

    // Monitor URL changes that don't use pushState.
    setInterval(checkNavigation, 250);

    // Automatic fullscreen.
    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    function handlePlayback() {
        const video = getVideo();
        if (!video) return;

        if (video !== currentVideoId) {
            currentVideoId = video;
            fullscreenRequested = false;
        }

        if (video.paused || video.ended || fullscreenRequested) return;

        fullscreenRequested = true;

        const player =
            document.querySelector('#movie_player') || video;

        const request = player.requestFullscreen?.();

        if (request && request.catch) {
            request.catch(() => {
                fullscreenRequested = false;
            });
        } else if (!request) {
            fullscreenRequested = false;
        }
    }

    document.addEventListener('play', handlePlayback, true);

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullscreenRequested = false;
        }
    });

    const observer = new MutationObserver(() => {
        handlePlayback();
    });

    function start() {
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        handlePlayback();
    }

    if (document.documentElement) {
        start();
    } else {
        document.addEventListener('DOMContentLoaded', start, {
            once: true
        });
    }

})();
