
// ==UserScript==
// @name         YouTube Mobile Reload + Auto Fullscreen
// @namespace    violentmonkey
// @version      6.0
// @description  Force reload after video selection and auto fullscreen
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let currentVideo = null;
    let fullscreenPending = false;

    // ------------------------------------
    // VIDEO LINK DETECTION AND RELOAD
    // ------------------------------------

    function findVideoLink(event) {
        for (const element of event.composedPath()) {
            if (!element || element.tagName !== 'A') continue;

            const href = element.href;
            if (!href) continue;

            try {
                const url = new URL(href, location.href);

                if (!['m.youtube.com', 'www.youtube.com'].includes(url.hostname))
                    continue;

                const isVideo =
                    (url.pathname === '/watch' && url.searchParams.has('v')) ||
                    /^\/(shorts|live)\/[^/]+/.test(url.pathname);

                if (isVideo) return url;
            } catch {}
        }

        return null;
    }

    document.addEventListener('click', event => {
        if (
            event.button !== 0 ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.metaKey
        ) return;

        const url = findVideoLink(event);
        if (!url) return;

        const current = new URL(location.href);

        if (
            url.pathname === '/watch' &&
            current.pathname === '/watch' &&
            url.searchParams.get('v') === current.searchParams.get('v')
        ) return;

        console.info('[YT Fix] Video selected:', url.href);

        event.preventDefault();
        event.stopImmediatePropagation();

        // Force a genuine browser page navigation.
        window.location.assign(url.href);

    }, true);


    // ------------------------------------
    // AUTOMATIC FULLSCREEN
    // ------------------------------------

    function getVideo() {
        return document.querySelector('video.html5-main-video') ||
               document.querySelector('video');
    }

    async function enterFullscreen(video) {
        if (!video || fullscreenPending) return;

        if (document.fullscreenElement) return;

        fullscreenPending = true;

        try {
            // Prefer fullscreen on the video itself.
            if (video.requestFullscreen) {
                await video.requestFullscreen();
            } else {
                throw new Error('Video fullscreen unavailable');
            }

            console.info('[YT Fix] Fullscreen activated');

        } catch (error) {
            console.warn('[YT Fix] Fullscreen rejected:', error);

            fullscreenPending = false;

            // Try the YouTube player as a fallback.
            const player = document.querySelector('#movie_player');

            if (player?.requestFullscreen) {
                try {
                    await player.requestFullscreen();
                } catch (fallbackError) {
                    console.warn('[YT Fix] Fallback rejected:', fallbackError);
                }
            }
        }
    }

    function onPlay(event) {
        const video = event.target;

        if (!(video instanceof HTMLVideoElement)) return;

        if (video !== currentVideo) {
            currentVideo = video;
            fullscreenPending = false;
        }

        enterFullscreen(video);
    }

    document.addEventListener('play', onPlay, true);

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            fullscreenPending = false;
        }
    });

    console.info('[YT Fix] Userscript initialized');

})();
