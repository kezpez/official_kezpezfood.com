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
