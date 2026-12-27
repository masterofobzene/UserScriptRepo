
// ==UserScript==
// @name         YouTube Mobile Auto Fullscreen
// @namespace    https://violentmonkey.github.io/
// @version      1.0.0
// @description  Automatically fullscreen videos when playback starts on mobile YouTube
// @match        https://m.youtube.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let currentVideo = null;
    let fullscreenRequested = false;

    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    function requestFullscreen(video) {
        if (!video || fullscreenRequested) return;

        fullscreenRequested = true;

        const player = document.querySelector('#movie_player') ||
                       video.parentElement;

        // Try fullscreen on the YouTube player first.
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

    // Detect video playback.
    document.addEventListener('play', handlePlayback, true);

    // Handle YouTube's single-page navigation.
    const observer = new MutationObserver(() => {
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

    // Handle an already-playing video.
    handlePlayback();

    // Reset when leaving fullscreen.
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullscreenRequested = false;
        }
    });

})();

