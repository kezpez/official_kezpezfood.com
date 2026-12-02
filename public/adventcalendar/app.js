/* Advent Calendar 2026 — behaviour
   - Today's box glows; past boxes open; future boxes shake ("stuck").
   - Welcome card pops up 5 seconds after the first visit only.
   - Preview any date with ?date=2026-12-10 (for testing; not linked anywhere). */
;(function () {
    'use strict'

    var YEAR = 2026,
        MONTH = 11 // December (0-based)
    var DAYS = window.ADVENT_DAYS || []
    var KEY_WELCOMED = 'advent2026:welcomed'
    var KEY_OPENED = 'advent2026:opened'

    var store = {
        get: function (k) {
            try {
                return window.localStorage.getItem(k)
            } catch (e) {
                return null
            }
        },
        set: function (k, v) {
            try {
                window.localStorage.setItem(k, v)
            } catch (e) {
                /* private mode */
            }
        },
    }

    // ---------- Date ----------
    function currentDate() {
        var m = /[?&]date=(\d{4})-(\d{2})-(\d{2})/.exec(window.location.search)
        if (m) return new Date(+m[1], +m[2] - 1, +m[3])
        return new Date()
    }
    var isPreview = /[?&]date=/.test(window.location.search)
    // Which advent day is "today"? 0 = before Dec 1, 26 = after Dec 25.
    function todayIndex(d) {
        var start = new Date(YEAR, MONTH, 1),
            end = new Date(YEAR, MONTH, 25)
        var day = new Date(d.getFullYear(), d.getMonth(), d.getDate())
        if (day < start) return 0
        if (day > end) return 26
        return day.getDate()
    }
    var label = document.getElementById('todayLabel')
    var today = -1
    var viewAll = false
    var shownDate = ''

    // ---------- Scaling (artboard is 402×874 like the Figma frame) ----------
    function fit() {
        var w = document.documentElement.clientWidth,
            h = window.innerHeight
        var s = Math.min(w / 402, 1.6)
        document.documentElement.style.setProperty('--s', s.toFixed(4))
        var cs = Math.min((w - 24) / 335, (h - 24) / 718, 1.4)
        document.documentElement.style.setProperty(
            '--cs',
            Math.max(cs, 0.5).toFixed(4)
        )
    }
    fit()
    window.addEventListener('resize', fit)

    // ---------- Grid ----------
    var opened = {}
    ;(store.get(KEY_OPENED) || '').split(',').forEach(function (n) {
        if (n) opened[n] = true
    })

    var grid = document.getElementById('grid')
    for (var n = 1; n <= 25; n++) {
        var b = document.createElement('button')
        b.type = 'button'
        b.className = 'day'
        b.dataset.day = n
        if (opened[n]) b.classList.add('is-opened')
        b.innerHTML = '<span>' + n + '</span>'
        grid.appendChild(b)
    }

    // Set the "Today" label and every box's state from the current date.
    function applyDate() {
        var now = currentDate()
        var key = now.toDateString()
        if (key === shownDate) return
        shownDate = key
        today = todayIndex(now)
        label.textContent =
            'Today: ' +
            now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        grid.querySelectorAll('.day').forEach(function (b) {
            var n = +b.dataset.day
            var state = n < today ? 'past' : n === today ? 'today' : 'locked'
            b.classList.toggle('is-today', state === 'today')
            b.classList.toggle('is-locked', state === 'locked' && !viewAll)
            b.setAttribute(
                'aria-label',
                'Day ' +
                    n +
                    (state === 'today'
                        ? ', today'
                        : state === 'locked'
                          ? ', not open yet'
                          : '')
            )
            if (state === 'today') b.setAttribute('aria-current', 'date')
            else b.removeAttribute('aria-current')
        })
    }

    // Switch to the new day automatically at midnight (the visitor's local time).
    var midnightTimer = null
    function scheduleMidnight() {
        clearTimeout(midnightTimer)
        if (isPreview) return
        var now = new Date()
        var next = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + 1,
            0,
            0,
            1
        )
        midnightTimer = setTimeout(function () {
            applyDate()
            scheduleMidnight()
        }, next - now)
    }
    applyDate()
    scheduleMidnight()

    // "view all" unlocks every box (handy for testing); "view today" goes back to normal.
    var viewToggle = document.getElementById('viewToggle')
    viewToggle.addEventListener('click', function () {
        viewAll = !viewAll
        viewToggle.textContent = viewAll ? 'view today' : 'view all'
        viewToggle.setAttribute('aria-pressed', String(viewAll))
        shownDate = ''
        applyDate()
    })
    // Opening curtains: once the stage art has loaded, draw the curtains open.
    var curtains = document.getElementById('curtains')
    if (curtains) {
        var curtainImgs = curtains.querySelectorAll('img')
        var openCurtains = function () {
            if (curtains.classList.contains('is-opening')) return
            setTimeout(function () {
                curtains.classList.add('is-opening')
                setTimeout(function () {
                    curtains.classList.add('is-open')
                }, 2500)
            }, 600)
        }
        var waiting = 0
        Array.prototype.forEach.call(curtainImgs, function (img) {
            if (!img.complete) {
                waiting++
                img.addEventListener('load', function () {
                    if (--waiting === 0) openCurtains()
                })
                img.addEventListener('error', function () {
                    curtains.classList.add('is-open')
                })
            }
        })
        if (!waiting) openCurtains()
        // never leave the stage covered if something stalls
        setTimeout(function () {
            curtains.classList.add('is-open')
        }, 6000)
    }

    // Background music: on by default. Browsers block sound until the visitor
    // interacts, so we try right away and otherwise start on their first tap
    // anywhere on the page. Turning it off is remembered.
    var KEY_MUSIC = 'advent2026:music'
    var music = document.getElementById('bgMusic')
    var musicToggle = document.getElementById('musicToggle')
    var musicOn = false
    var fadeTimer = null
    // Fade in steps. iPhones ignore volume changes, so this always finishes
    // after a fixed number of steps rather than waiting on the volume value.
    function fadeTo(target, done) {
        clearInterval(fadeTimer)
        var from = music.volume
        var step = 0
        var steps = 12
        fadeTimer = setInterval(function () {
            step++
            try {
                music.volume = from + (target - from) * (step / steps)
            } catch (err) {}
            if (step >= steps) {
                clearInterval(fadeTimer)
                if (done) done()
            }
        }, 60)
    }
    function setMusicUI() {
        musicToggle.textContent = musicOn ? '♪ music on' : '♪ music off'
        musicToggle.setAttribute('aria-pressed', String(musicOn))
    }
    var unlockEvents = ['pointerup', 'touchend', 'click', 'keydown']
    function waitForTap() {
        unlockEvents.forEach(function (t) {
            document.addEventListener(t, unlock, true)
        })
    }
    function unlock(e) {
        if (e.target === musicToggle || !musicOn || !music.paused) return
        startMusic()
    }
    function startMusic() {
        music.volume = 0
        var p = music.play()
        if (p && p.then) {
            p.then(function () {
                unlockEvents.forEach(function (t) {
                    document.removeEventListener(t, unlock, true)
                })
                fadeTo(0.6)
            }).catch(function () {
                // Blocked until the visitor taps; keep the label "on" and wait.
                waitForTap()
            })
        } else {
            fadeTo(0.6)
        }
    }
    function stopMusic() {
        fadeTo(0, function () {
            music.pause()
        })
    }
    musicToggle.addEventListener('click', function () {
        musicOn = !musicOn
        store.set(KEY_MUSIC, musicOn ? 'on' : 'off')
        setMusicUI()
        if (musicOn) startMusic()
        else stopMusic()
    })
    musicOn = store.get(KEY_MUSIC) !== 'off'
    setMusicUI()
    if (musicOn) startMusic()
    // Pause while the tab is hidden, pick back up when it returns.
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
            if (!music.paused) {
                clearInterval(fadeTimer)
                music.pause()
            }
        } else if (musicOn && music.paused && music.currentTime > 0) {
            startMusic()
        }
    })

    // Phones pause timers while the screen is off or the tab is in the
    // background, so re-check the date whenever the page comes back.
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
            applyDate()
            scheduleMidnight()
        }
    })
    window.addEventListener('pageshow', function () {
        applyDate()
        scheduleMidnight()
    })
    window.addEventListener('focus', applyDate)

    grid.addEventListener('click', function (e) {
        var btn = e.target.closest('.day')
        if (!btn) return
        var n = +btn.dataset.day
        if (btn.classList.contains('is-locked')) {
            btn.classList.remove('shake')
            void btn.offsetWidth // restart animation
            btn.classList.add('shake')
            if (navigator.vibrate) {
                try {
                    navigator.vibrate([30, 40, 30])
                } catch (err) {}
            }
            return
        }
        openDay(n, btn)
    })
    grid.addEventListener('animationend', function (e) {
        if (e.target.classList) e.target.classList.remove('shake')
    })

    // ---------- Overlays ----------
    var lastFocus = null
    function show(overlay) {
        lastFocus = document.activeElement
        overlay.hidden = false
        document.body.style.overflow = 'hidden'
        var c = overlay.querySelector('.close')
        if (c) c.focus({ preventScroll: true })
    }
    function hide(overlay) {
        overlay.hidden = true
        if (document.querySelectorAll('.overlay:not([hidden])').length === 0)
            document.body.style.overflow = ''
        if (lastFocus && lastFocus.focus)
            lastFocus.focus({ preventScroll: true })
        if (overlay === welcome) store.set(KEY_WELCOMED, '1')
        if (overlay === dayOverlay && welcomePending) {
            welcomePending = false
            setTimeout(showWelcome, 400)
        }
    }
    document.querySelectorAll('.overlay').forEach(function (o) {
        o.addEventListener('click', function (e) {
            if (e.target.closest('[data-close]')) hide(o)
        })
    })
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return
        var open = document.querySelectorAll('.overlay:not([hidden])')
        if (open.length) hide(open[open.length - 1])
    })

    // ---------- Day card ----------
    var dayOverlay = document.getElementById('dayOverlay')
    var el = {
        heading: document.getElementById('dayHeading'),
        scroll: document.getElementById('cardScroll'),
        readings: document.getElementById('readingList'),
        links: document.getElementById('links'),
        verse: document.getElementById('verseText'),
        expand: document.getElementById('expandBtn'),
        nav: document.getElementById('verseNav'),
        navLabel: document.getElementById('verseNavLabel'),
        activity: document.getElementById('activityText'),
        reflections: document.getElementById('reflectionList'),
        note: document.getElementById('reflectionNote'),
    }
    var cur = { day: null, verse: 0, expanded: false }

    function link(href, text) {
        var a = document.createElement('a')
        a.href = href
        a.target = '_blank'
        a.rel = 'noopener'
        a.textContent = text
        return a
    }

    function renderVerse() {
        var d = cur.day,
            total = d.verses.length
        el.verse.textContent = d.verses[cur.verse]
        el.verse.classList.toggle('collapsed', !cur.expanded)
        // "show more" only for verses longer than 18 lines (per the Verse reader component notes)
        el.expand.hidden = true
        if (cur.expanded) {
            el.expand.hidden = false
            el.expand.textContent = 'show less'
        } else if (el.verse.scrollHeight > el.verse.clientHeight + 1) {
            el.expand.hidden = false
            el.expand.textContent = 'show more'
        }
        el.nav.hidden = total < 2
        el.navLabel.textContent =
            cur.verse === total - 1 ? 'back to the first verse' : 'Next verse'
    }

    // Size the brush border to the reflection box (its height changes per day).
    var reflectionBox = document.getElementById('reflectionBox')
    function fitBrushBorder() {
        var w = reflectionBox.offsetWidth,
            h = reflectionBox.offsetHeight
        if (!w || !h) return
        reflectionBox
            .querySelectorAll('.brush-border rect')
            .forEach(function (r) {
                r.setAttribute('x', 2.5)
                r.setAttribute('y', 2.5)
                r.setAttribute('width', w - 5)
                r.setAttribute('height', h - 5)
                r.setAttribute('rx', 9.5)
            })
    }

    // ---------- Day 1 confetti ----------
    var confettiLayer = document.getElementById('confetti')
    var CONFETTI_COLORS = [
        '#931d16', // red
        '#c0392b', // bright red
        '#757f3f', // olive green
        '#2f6b3a', // pine green
        '#fcc21b', // gold
        '#f2c94c', // soft gold
        '#fff2dd', // cream
    ]
    var CONFETTI_SHAPES = [
        // crayon strip
        '<rect x="-6" y="-2.2" width="12" height="4.4" rx="1.6" />',
        // dot
        '<circle r="3.4" />',
        // little squiggle
        '<path d="M-7 1 C-4 -3 -2 4 1 0 S5 -3 7 1" fill="none" stroke-width="2.6" stroke-linecap="round" />',
        // star
        '<path d="M0 -5 L1.5 -1.5 L5 -1.2 L2.3 1.1 L3.1 4.8 L0 2.9 L-3.1 4.8 L-2.3 1.1 L-5 -1.2 L-1.5 -1.5 Z" />',
        // triangle
        '<path d="M0 -4.5 L4.2 3.6 L-4.2 3.6 Z" />',
    ]
    function burstConfetti() {
        if (!confettiLayer.animate) return false
        if (
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        )
            return false
        confettiLayer.textContent = ''
        var cs =
            parseFloat(
                getComputedStyle(document.documentElement).getPropertyValue(
                    '--cs'
                )
            ) || 1
        // the card is shown at about half size while the confetti bursts
        var halfW = (335 * cs * 0.5) / 2,
            halfH = (718 * cs * 0.5) / 2
        var reach = Math.hypot(window.innerWidth, window.innerHeight) / 2
        var count = 70
        for (var i = 0; i < count; i++) {
            var color =
                CONFETTI_COLORS[
                    Math.floor(Math.random() * CONFETTI_COLORS.length)
                ]
            var shape =
                CONFETTI_SHAPES[
                    Math.floor(Math.random() * CONFETTI_SHAPES.length)
                ]
            var isStroke = shape.indexOf('stroke-width') !== -1
            var svg = document.createElementNS(
                'http://www.w3.org/2000/svg',
                'svg'
            )
            svg.setAttribute('width', '16')
            svg.setAttribute('height', '16')
            svg.setAttribute('viewBox', '-8 -8 16 16')
            svg.innerHTML = shape.replace(
                /^<(\w+)/,
                '<$1 ' + (isStroke ? 'stroke="' : 'fill="') + color + '"'
            )
            confettiLayer.appendChild(svg)

            // start hidden behind the card, spring out past its edges
            var angle = Math.random() * Math.PI * 2
            var cos = Math.cos(angle),
                sin = Math.sin(angle)
            var edge = Math.min(
                halfW / Math.max(Math.abs(cos), 0.001),
                halfH / Math.max(Math.abs(sin), 0.001)
            )
            var startR = edge * (0.3 + Math.random() * 0.5)
            var endR = edge + 40 + Math.random() * Math.max(reach - edge, 80)
            var sx = cos * startR,
                sy = sin * startR
            var ex = cos * endR,
                ey = sin * endR
            var scale = (0.8 + Math.random() * 0.9) * cs
            var spin =
                (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360)
            var drop = 25 + Math.random() * 45
            var delay = Math.random() * 180
            var duration = 1500 + Math.random() * 900
            var t = function (x, y, r, s) {
                return (
                    'translate(-50%, -50%) translate(' +
                    x.toFixed(1) +
                    'px,' +
                    y.toFixed(1) +
                    'px) rotate(' +
                    r.toFixed(0) +
                    'deg) scale(' +
                    s.toFixed(2) +
                    ')'
                )
            }
            var anim = svg.animate(
                [
                    {
                        transform: t(sx, sy, 0, scale * 0.6),
                        opacity: 1,
                        offset: 0,
                    },
                    {
                        transform: t(ex, ey, spin * 0.6, scale),
                        opacity: 1,
                        offset: 0.45,
                        easing: 'ease-in',
                    },
                    {
                        transform: t(ex * 1.04, ey + drop, spin, scale * 0.9),
                        opacity: 0,
                        offset: 1,
                    },
                ],
                {
                    duration: duration,
                    delay: delay,
                    easing: 'cubic-bezier(.12,.75,.3,1)',
                    fill: 'both',
                }
            )
            anim.onfinish = (function (el) {
                return function () {
                    el.remove()
                }
            })(svg)
        }
        return true
    }

    function openDay(n, btn) {
        var d = DAYS[n - 1]
        if (!d) return
        cur = { day: d, verse: 0, expanded: false }
        el.heading.textContent = 'Day ' + n
        el.readings.textContent = 'Today’s Advent Readings: ' + d.readings

        el.links.textContent = ''
        if (d.devo)
            el.links.appendChild(
                link(d.devo, 'Read full devo here on YouVersion')
            )
        if (d.video)
            el.links.appendChild(
                link(d.video, 'View today’s related The BibleProject video')
            )
        el.links.hidden = !d.devo && !d.video

        el.activity.textContent = d.activity

        el.reflections.textContent = ''
        var notes = []
        d.reflections.forEach(function (q) {
            if (/^\(.*\)$/.test(q)) {
                notes.push(q)
                return
            }
            var li = document.createElement('li')
            li.textContent = q
            el.reflections.appendChild(li)
        })
        el.note.textContent = notes.join(' ')
        el.note.hidden = notes.length === 0
        document.getElementById('reflectionTitle').textContent =
            el.reflections.children.length === 1
                ? 'Reflection Question'
                : 'Reflection Questions'

        show(dayOverlay)
        el.scroll.scrollTop = 0
        renderVerse()
        fitBrushBorder()
        var wrap = dayOverlay.querySelector('.card-wrap')
        wrap.classList.remove('celebrate')
        if (n === 1 && burstConfetti()) {
            void wrap.offsetWidth
            wrap.classList.add('celebrate')
        }

        if (btn && !opened[n]) {
            opened[n] = true
            btn.classList.add('is-opened')
            store.set(KEY_OPENED, Object.keys(opened).join(','))
        }
    }

    el.expand.addEventListener('click', function () {
        cur.expanded = !cur.expanded
        renderVerse()
    })
    el.nav.addEventListener('click', function () {
        cur.verse = (cur.verse + 1) % cur.day.verses.length
        cur.expanded = false // next-verse navigation returns to Collapsed
        renderVerse()
    })

    // ---------- Welcome card: first visit only, 5 seconds after load ----------
    var welcome = document.getElementById('welcomeOverlay')
    var welcomePending = false
    function showWelcome() {
        if (!dayOverlay.hidden) {
            welcomePending = true
            return
        }
        show(welcome)
    }
    if (
        !store.get(KEY_WELCOMED) ||
        /[?&]welcome=1/.test(window.location.search)
    ) {
        setTimeout(showWelcome, 5000)
    }
})()
