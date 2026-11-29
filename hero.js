/*
 * hero.js: the top of the page, for the FlyIQ Summer Series.
 *
 * Five jobs:
 *   1. Keep the fixed header legible while it sits over the hero.
 *   2. Mark the next round on the hero's series calendar, from the events calendar.
 *   3. Open the replay tiles in the site's own video player.
 *   4. Open the photo tiles in the gallery's own viewer, inside their album.
 *   5. Fill this round's WebFPV track with live numbers from WebFPV's board,
 *      and stand the WebFPV badge in for a picture the board has not drawn yet.
 *
 * Every job degrades on its own. With no JS the replays are YouTube links, the
 * photos are links to the full-size files, the next round is the one marked in
 * the markup, and the track card shows its name and facts without a best lap.
 */
(function () {
    'use strict';

    const hero = document.getElementById('hero');

    /* ------------------------------------------- the board's missing pictures */

    /*
     * The hero tile's thumbnail and the sim band's card are WebFPV's own pictures
     * of the track, drawn by the browser that publishes it. A track the board has
     * no picture for answers 404: an official track takes its pictures from an
     * admin only, so one marked official before they were drawn has none until an
     * admin adds them. A broken image at the top of the home page reads worse than
     * a plain one, so the WebFPV badge stands in. There is nothing to undo later:
     * once the board has the pictures they load, and this never runs. Attached
     * here rather than on DOMContentLoaded, and checked once, because a 404 can
     * land before either.
     */
    document.querySelectorAll('img[data-track-thumb], img[data-track-card]').forEach((img) => {
        const standIn = () => {
            if (img.dataset.standIn) return;
            img.dataset.standIn = 'badge';
            img.src = './assets/webfpv/webfpv-badge.png';
        };
        img.addEventListener('error', standIn);
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) standIn();
    });

    /* ----------------------------------------------------------- header state */

    /*
     * The header is an opaque slate bar built for a light page. Over the hero that
     * reads as a slab across the photo, so it goes transparent (with a scrim, to
     * keep the links legible) until the hero has scrolled past.
     */
    (function headerState() {
        const header = document.querySelector('header');
        if (!header || !hero) return;
        let ticking = false;

        const apply = () => {
            ticking = false;
            header.classList.toggle('is-over-hero', window.scrollY < hero.offsetHeight - 120);
        };
        apply();
        window.addEventListener('scroll', () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(apply);
        }, { passive: true });
        window.addEventListener('resize', apply, { passive: true });
    })();

    /* A plain left click only: a new tab, a new window or a download stays the browser's. */
    const isPlainClick = (event) =>
        event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

    /*
     * script.js builds the calendar, the video player and the gallery on
     * DOMContentLoaded (the gallery after a fetch), and this file loads after it,
     * so everything below waits for that and then asks for each one at click time.
     */
    const ready = (fn) => {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    };

    ready(function () {
        /* ----------------------------------------------------------- next round */

        /*
         * The rounds strip is written with Round 1 marked next. Each round is found
         * on the events calendar by its exact title ("FlyIQ Summer Series Round 2"); a round
         * counts as next until the end of its race day, so it stays marked while the
         * racing is on. Rounds already raced are dimmed, and once the last one is
         * done nothing is marked.
         */
        (function nextRound() {
            const strip = document.getElementById('summerRounds');
            const calendar = window.WCMRCEvents;
            if (!strip || !calendar || !Array.isArray(calendar.events)) return;

            const DAY_LENGTH = 14 * 60 * 60 * 1000; /* 8:00 am start, so done by 10 pm */
            const now = Date.now();
            const rounds = Array.from(strip.querySelectorAll('li[data-round]'));
            let nextMarked = false;

            rounds.forEach((item) => {
                const n = item.dataset.round;
                /* By full title: past seasons' calendars use "Summer Series Round n" too. */
                const event = calendar.events.find((e) =>
                    e.date instanceof Date && e.title === `FlyIQ Summer Series Round ${n}`);
                if (!event) return;

                const tag = item.querySelector('.wrap-round-tag');
                const time = event.date.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
                const done = event.date.getTime() + DAY_LENGTH < now;
                const isNext = !done && !nextMarked;

                item.classList.toggle('is-done', done);
                item.classList.toggle('is-next', isNext);
                if (isNext) nextMarked = true;
                if (tag) tag.textContent = isNext ? `Next round · ${time}` : 'Kwinana';
            });
        })();

        /* ------------------------------------------------------------- replays */

        document.querySelectorAll('[data-video-modal]').forEach((link) => {
            link.addEventListener('click', (event) => {
                if (!isPlainClick(event)) return;
                const manager = window.WCMRCVideoManager;
                const id = link.getAttribute('data-video-modal');
                const known = manager && Array.isArray(manager.videoDatabase) &&
                    manager.videoDatabase.some((video) => video.id === id);
                if (!known || typeof manager.openVideo !== 'function') return;
                event.preventDefault();
                manager.openVideo(id);
            });
        });

        /* -------------------------------------------------------------- photos */

        document.querySelectorAll('[data-gallery-album]').forEach((link) => {
            link.addEventListener('click', (event) => {
                const gallery = window.WCMRCGallery;
                if (!gallery || !isPlainClick(event)) return;
                const album = link.getAttribute('data-gallery-album');
                const photo = link.getAttribute('data-gallery-photo');

                if (photo) {
                    if (typeof gallery.openPhoto === 'function' && gallery.openPhoto(album, photo)) {
                        event.preventDefault();
                    }
                    return;
                }
                /* The album button: pick the album, and let the link scroll to the gallery. */
                if (typeof gallery.selectAlbum === 'function') gallery.selectAlbum(album);
            });
        });

        /* --------------------------------------------------- this round's track */

        (function webfpvTrack() {
            const section = document.getElementById('webfpv');
            const id = section && section.dataset.trackId;
            if (!id || !/^trk-[a-z0-9]+$/i.test(id) || !window.fetch) return;

            const field = (name) => section.querySelector(`[data-track="${name}"]`);
            const CLASS_NAMES = { full: 'five inch', micro: 'whoop' };

            const controller = 'AbortController' in window ? new AbortController() : null;
            const timer = controller ? window.setTimeout(() => controller.abort(), 8000) : null;

            fetch(`https://webfpv.org/board/api/tracks/${encodeURIComponent(id)}`, {
                signal: controller ? controller.signal : undefined,
                credentials: 'omit'
            })
                .then((response) => {
                    if (!response.ok) throw new Error(`WebFPV board responded ${response.status}`);
                    return response.json();
                })
                .then((track) => {
                    if (!track || track.id !== id) return;

                    /* A name set on the section wins over the track's name on the board. */
                    const name = section.dataset.trackName || track.name;
                    if (name) field('name').textContent = name;

                    const facts = [];
                    if (track.gates) facts.push(`${track.gates} gates`);
                    if (track.plan && track.plan.width && track.plan.depth) {
                        facts.push(`${track.plan.width} × ${track.plan.depth} m`);
                    }
                    if (CLASS_NAMES[track.trackClass]) facts.push(CLASS_NAMES[track.trackClass]);
                    if (facts.length) field('facts').textContent = facts.join(' · ');

                    const times = Array.isArray(track.times) ? track.times.filter((t) => t && t.lapMs > 0) : [];
                    const best = times.reduce((a, b) => (!a || b.lapMs < a.lapMs ? b : a), null);
                    if (best) {
                        field('time').textContent = `${(best.lapMs / 1000).toFixed(2)} s`;
                        field('pilot').textContent =
                            `${best.name} · ${times.length} ${times.length === 1 ? 'lap' : 'laps'} posted`;
                    } else {
                        field('time').textContent = '--.-- s';
                        field('pilot').textContent = 'No laps yet. Post the first.';
                    }
                    field('best').hidden = false;
                })
                .catch(() => {
                    /* The board is someone else's server: if it is slow or down, the
                       card keeps the name and facts written in the markup. */
                })
                .finally(() => {
                    if (timer) window.clearTimeout(timer);
                });
        })();
    });
})();

/*
 * Contact intents. The jersey section has two audiences and one form, so the CTAs
 * pre-set the subject line and open the message with the right first sentence.
 * The site's own smooth-scroll handler does the travelling; this only fills in.
 */
(function contactIntents() {
    'use strict';
    const triggers = document.querySelectorAll('[data-contact-intent]');
    if (!triggers.length) return;

    const COPY = {
        kit: {
            subject: 'Club jersey enquiry — 2026/27 kit',
            message: "I'd like to order the 2026/27 club jersey. My call sign is ",
        },
        'jersey-sponsor': {
            subject: 'Jersey sponsorship — 2026/27 season',
            message: "We're interested in a placement on the 2026/27 club jersey. ",
        },
    };

    triggers.forEach((el) => {
        el.addEventListener('click', () => {
            const copy = COPY[el.dataset.contactIntent];
            const subject = document.querySelector('#sponsorshipEnquiryForm input[name="_subject"]');
            const message = document.getElementById('enquiryMessage');
            if (!copy || !subject || !message) return;
            subject.value = copy.subject;
            /* Never clobber something the visitor has already typed. */
            if (!message.value) message.value = copy.message;
            /* Wait out the in-flight smooth scroll, and do not fight it for position. */
            window.setTimeout(() => {
                const first = document.getElementById('enquiryFirstName');
                if (first) first.focus({ preventScroll: true });
            }, 700);
        }, { passive: true });
    });
})();
