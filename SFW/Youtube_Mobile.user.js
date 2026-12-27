// ==UserScript==
// @name         YouTube Mobile Reload Fix + Auto Fullscreen
// @namespace    https://youtube.com/
// @version      8.3
// @description  Reloads when selecting a different video, enters fullscreen on playback, reloads after video ends or navigation, and auto-plays after reload.
// @match        *://m.youtube.com/*
// @run-at       document-start
// @grant        none
// @updateURL    YOUR_URL_HERE
// @downloadURL  YOUR_URL_HERE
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

    let fullscreenRequested = false;
    let skipNextFullscreen = false;

    function requestYouTubeFullscreen(video) {
        if (fullscreenRequested) return;
        if (document.fullscreenElement || document.webkitFullscreenElement) return;

        const button = document.querySelector(
            '.ytp-fullscreen-button, .ytp-fullscreen-button button, [aria-label^="Full screen"], [aria-label^="Enter full screen"]'
        );

        if (button) {
            fullscreenRequested = true;
            console.log(LOG, 'Clicking YouTube fullscreen button');
            button.click();
            setTimeout(() => { fullscreenRequested = false; }, 1500);
            return;
        }

        const player = document.querySelector('#movie_player');

        if (player && player.requestFullscreen) {
            fullscreenRequested = true;
            player.requestFullscreen().then(() => {
                console.log(LOG, 'Player fullscreen activated');
                setTimeout(() => { fullscreenRequested = false; }, 1500);
            }).catch(error => {
                fullscreenRequested = false;
                console.log(LOG, 'Fullscreen request rejected:', error);
            });
            return;
        }

        if (video && typeof video.webkitEnterFullscreen === 'function') {
            fullscreenRequested = true;
            try {
                video.webkitEnterFullscreen();
                console.log(LOG, 'iOS webkitEnterFullscreen activated');
            } catch (error) {
                console.log(LOG, 'webkitEnterFullscreen failed:', error);
            }
            setTimeout(() => { fullscreenRequested = false; }, 1500);
        }
    }

    function attachVideoListeners(video) {
        if (video.dataset.ytFixFullscreenAttached) return;

        video.dataset.ytFixFullscreenAttached = 'true';

        video.addEventListener('play', function () {
            if (skipNextFullscreen) {
                skipNextFullscreen = false;
                return;
            }
            setTimeout(() => requestYouTubeFullscreen(video), 250);
        });

        video.addEventListener('ended', function () {
            sessionStorage.setItem('ytFixAutoPlay', '1');
            setTimeout(() => window.location.reload(), 500);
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

    let currentVideoKey = null;

    function getVideoKey() {
        const u = new URL(location.href);
        return u.searchParams.get('v') || u.pathname;
    }

    setInterval(function () {
        const key = getVideoKey();
        if (currentVideoKey === null) {
            currentVideoKey = key;
            return;
        }
        if (key !== currentVideoKey) {
            console.log(LOG, 'Video changed, reloading');
            sessionStorage.setItem('ytFixAutoPlay', '1');
            window.location.reload();
        }
    }, 300);

    let autoPlayArmed = sessionStorage.getItem('ytFixAutoPlay') === '1';

    function clearAutoPlay() {
        autoPlayArmed = false;
        sessionStorage.removeItem('ytFixAutoPlay');
    }

    function armSkipFullscreen() {
        skipNextFullscreen = true;
        setTimeout(() => { skipNextFullscreen = false; }, 2500);
    }

    function attemptPlay() {
        if (!autoPlayArmed) return;

        const video = document.querySelector('video');

        if (video && !video.paused) {
            clearAutoPlay();
            return;
        }

        armSkipFullscreen();

        const playBtn = document.querySelector(
            '.ytp-large-play-button, button.ytp-large-play-button, [aria-label="Play"]'
        );

        if (playBtn) {
            try {
                playBtn.click();
                setTimeout(function () {
                    const v = document.querySelector('video');
                    if (v && !v.paused) {
                        console.log(LOG, 'Auto-play via play button');
                        clearAutoPlay();
                    }
                }, 400);
                return;
            } catch (e) {}
        }

        if (video) {
            try {
                const p = video.play();
                if (p && typeof p.then === 'function') {
                    p.then(() => {
                        console.log(LOG, 'Auto-play started');
                        clearAutoPlay();
                    }).catch(() => {});
                }
            } catch (e) {}
        }
    }

    if (autoPlayArmed) {
        const interval = setInterval(function () {
            if (!autoPlayArmed) {
                clearInterval(interval);
                return;
            }
            attemptPlay();
        }, 400);

        setTimeout(function () {
            clearInterval(interval);
        }, 20000);

        const gesture = function () {
            if (autoPlayArmed) attemptPlay();
        };

        document.addEventListener('click', gesture, true);
        document.addEventListener('touchstart', gesture, true);
        document.addEventListener('keydown', gesture, true);
    }

})();
