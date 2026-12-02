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
        var stacked = document.querySelector('.card-wrap.stacked')
        var cs = Math.min(
            (w - 24) / (stacked ? 366 : 335),
            (h - 24) / (stacked ? 719 : 718),
            1.4
        )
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
    // Opening curtains. The closed panels are drawn as a soft mesh (WebGL) and
    // gathered toward the tiebacks so they end in the same swept shape as the
    // illustration, the tieback wraps around them, and they stay drawn on top.
    // Without WebGL (or with reduced motion) the illustration shows as is.
    var curtains = document.getElementById('curtains')
    if (curtains)
        (function () {
            var done = false
            var settle = null // set when the WebGL curtains are running
            function finish() {
                if (done) return
                if (settle) return settle()
                done = true
                curtains.classList.add('is-open')
            }
            var imgs = curtains.querySelectorAll('img')
            var waiting = 0
            Array.prototype.forEach.call(imgs, function (img) {
                if (!img.complete) {
                    waiting++
                    img.addEventListener('load', function () {
                        if (--waiting === 0) ready()
                    })
                    img.addEventListener('error', finish)
                }
            })
            if (!waiting) setTimeout(ready, 0) // after the helpers below are defined
            setTimeout(finish, 9000) // never leave the stage covered

            function ready() {
                if (done) return
                if (
                    window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)')
                        .matches
                )
                    return finish()
                var play = null
                try {
                    play = startGl()
                } catch (err) {
                    play = null
                    curtains.classList.remove('gl')
                }
                // no WebGL: skip the animation and just show the illustration
                if (!play) return finish()
                setTimeout(function () {
                    if (!done) play()
                }, 600)
            }

            // hand-traced inner edge of each drawn, swept-open curtain (image px)
            var LEFT = [
                [398, 240],
                [390, 270],
                [372, 330],
                [342, 390],
                [306, 450],
                [262, 500],
                [218, 532],
                [190, 552],
                [186, 585],
                [198, 640],
                [214, 700],
                [234, 760],
                [256, 830],
                [258, 860],
            ]
            var RIGHT = [
                [660, 240],
                [670, 270],
                [690, 335],
                [720, 400],
                [760, 460],
                [808, 508],
                [848, 542],
                [866, 562],
                [862, 600],
                [850, 660],
                [832, 720],
                [814, 775],
                [800, 830],
                [798, 860],
            ]
            function edgeAt(pts, y) {
                if (y <= pts[0][1]) return pts[0][0]
                for (var i = 1; i < pts.length; i++) {
                    if (y <= pts[i][1]) {
                        var a = pts[i - 1]
                        var b = pts[i]
                        return (
                            a[0] + (b[0] - a[0]) * ((y - a[1]) / (b[1] - a[1]))
                        )
                    }
                }
                return pts[pts.length - 1][0]
            }
            function clamp01(x) {
                return x < 0 ? 0 : x > 1 ? 1 : x
            }
            function ease(x) {
                return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
            }

            function startGl() {
                var canvas = document.getElementById('curtainGl')
                var gl = null
                try {
                    gl = canvas.getContext('webgl', {
                        premultipliedAlpha: true,
                        alpha: true,
                        antialias: true,
                    })
                } catch (e) {}
                if (!gl) return null
                var IW = 1056
                var IH = 1014
                var PW = 427
                var PH = 662
                var TOP = 190
                var TIE = 552
                var NU = 28
                var NV = 56
                function size() {
                    var r = canvas.getBoundingClientRect()
                    var dpr = Math.min(window.devicePixelRatio || 1, 2)
                    canvas.width = Math.max(1, Math.round(r.width * dpr))
                    canvas.height = Math.max(1, Math.round(r.height * dpr))
                    gl.viewport(0, 0, canvas.width, canvas.height)
                }
                var vsrc =
                    'attribute vec2 p;attribute vec2 t;attribute float s;varying vec2 vt;varying float vs;' +
                    'void main(){vt=t;vs=s;gl_Position=vec4(p.x/' +
                    IW +
                    '.0*2.0-1.0,1.0-p.y/' +
                    IH +
                    '.0*2.0,0.0,1.0);}'
                var fsrc =
                    'precision mediump float;uniform sampler2D tex;uniform float a;varying vec2 vt;varying float vs;' +
                    'void main(){vec4 c=texture2D(tex,vt);gl_FragColor=vec4(c.rgb*vs,c.a)*a;}'
                function sh(type, src) {
                    var o = gl.createShader(type)
                    gl.shaderSource(o, src)
                    gl.compileShader(o)
                    return o
                }
                var prog = gl.createProgram()
                gl.attachShader(prog, sh(gl.VERTEX_SHADER, vsrc))
                gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fsrc))
                gl.linkProgram(prog)
                if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
                gl.useProgram(prog)
                var locP = gl.getAttribLocation(prog, 'p')
                var locT = gl.getAttribLocation(prog, 't')
                var locS = gl.getAttribLocation(prog, 's')
                var locA = gl.getUniformLocation(prog, 'a')
                gl.enable(gl.BLEND)
                gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
                function texFrom(img) {
                    var tx = gl.createTexture()
                    gl.bindTexture(gl.TEXTURE_2D, tx)
                    gl.texImage2D(
                        gl.TEXTURE_2D,
                        0,
                        gl.RGBA,
                        gl.RGBA,
                        gl.UNSIGNED_BYTE,
                        img
                    )
                    gl.texParameteri(
                        gl.TEXTURE_2D,
                        gl.TEXTURE_MIN_FILTER,
                        gl.LINEAR
                    )
                    gl.texParameteri(
                        gl.TEXTURE_2D,
                        gl.TEXTURE_MAG_FILTER,
                        gl.LINEAR
                    )
                    gl.texParameteri(
                        gl.TEXTURE_2D,
                        gl.TEXTURE_WRAP_S,
                        gl.CLAMP_TO_EDGE
                    )
                    gl.texParameteri(
                        gl.TEXTURE_2D,
                        gl.TEXTURE_WRAP_T,
                        gl.CLAMP_TO_EDGE
                    )
                    return tx
                }
                var panels = [
                    {
                        tex: texFrom(curtains.querySelector('.curtain-left')),
                        left: true,
                    },
                    {
                        tex: texFrom(curtains.querySelector('.curtain-right')),
                        left: false,
                    },
                ]
                var idx = []
                for (var j = 0; j < NV; j++) {
                    for (var i = 0; i < NU; i++) {
                        var q = j * (NU + 1) + i
                        idx.push(
                            q,
                            q + 1,
                            q + NU + 1,
                            q + 1,
                            q + NU + 2,
                            q + NU + 1
                        )
                    }
                }
                var ib = gl.createBuffer()
                gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
                gl.bufferData(
                    gl.ELEMENT_ARRAY_BUFFER,
                    new Uint16Array(idx),
                    gl.STATIC_DRAW
                )
                var nVert = (NU + 1) * (NV + 1)
                var pos = new Float32Array(nVert * 2)
                var uv = new Float32Array(nVert * 2)
                var shade = new Float32Array(nVert)
                var pb = gl.createBuffer()
                var tb = gl.createBuffer()
                var sb = gl.createBuffer()

                function frame(t, alpha) {
                    gl.clearColor(0, 0, 0, 0)
                    gl.clear(gl.COLOR_BUFFER_BIT)
                    gl.uniform1f(locA, alpha)
                    panels.forEach(function (pn) {
                        var n = 0
                        for (var j = 0; j <= NV; j++) {
                            var v = j / NV
                            var y = TOP + v * PH
                            // the pull starts at tieback height and spreads up and down
                            var d = Math.min(1, Math.abs(y - TIE) / 360)
                            var local = clamp01((t - 0.22 * d) / 0.78)
                            var e = ease(local)
                            // fabric trails behind, then swings into place
                            var swing =
                                Math.sin(local * Math.PI) *
                                (1 - local) *
                                18 *
                                (0.4 + d)
                            var outer = pn.left ? 116 : 940
                            var inner = edgeAt(pn.left ? LEFT : RIGHT, y)
                            var openW = Math.abs(inner - outer)
                            var widthNow = openW * e + PW * (1 - e)
                            var squeeze = clamp01(1 - widthNow / PW)
                            for (var i = 0; i <= NU; i++) {
                                var u = i / NU // 0 = outer edge, 1 = centre seam
                                var xClosed = pn.left
                                    ? 113 + u * PW
                                    : 943 - u * PW
                                var xOpen = outer + u * (inner - outer)
                                var x = xClosed + (xOpen - xClosed) * e
                                x += (pn.left ? 1 : -1) * swing * u
                                // a little ripple runs across the folds while it moves
                                x +=
                                    Math.sin(v * 9 + u * 5 + t * 14) *
                                    3 *
                                    Math.sin(local * Math.PI) *
                                    u
                                pos[n * 2] = x
                                pos[n * 2 + 1] = y
                                uv[n * 2] = pn.left ? u : 1 - u
                                uv[n * 2 + 1] = v
                                shade[n] =
                                    1 -
                                    0.16 *
                                        squeeze *
                                        (0.6 + 0.4 * Math.cos(u * 20))
                                n++
                            }
                        }
                        gl.bindTexture(gl.TEXTURE_2D, pn.tex)
                        gl.bindBuffer(gl.ARRAY_BUFFER, pb)
                        gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW)
                        gl.enableVertexAttribArray(locP)
                        gl.vertexAttribPointer(locP, 2, gl.FLOAT, false, 0, 0)
                        gl.bindBuffer(gl.ARRAY_BUFFER, tb)
                        gl.bufferData(gl.ARRAY_BUFFER, uv, gl.DYNAMIC_DRAW)
                        gl.enableVertexAttribArray(locT)
                        gl.vertexAttribPointer(locT, 2, gl.FLOAT, false, 0, 0)
                        gl.bindBuffer(gl.ARRAY_BUFFER, sb)
                        gl.bufferData(gl.ARRAY_BUFFER, shade, gl.DYNAMIC_DRAW)
                        gl.enableVertexAttribArray(locS)
                        gl.vertexAttribPointer(locS, 1, gl.FLOAT, false, 0, 0)
                        gl.drawElements(
                            gl.TRIANGLES,
                            idx.length,
                            gl.UNSIGNED_SHORT,
                            0
                        )
                    })
                }
                curtains.classList.add('gl')
                size()
                frame(0, 1)
                var lastT = 0
                // keep the drawn curtains crisp if the screen size changes
                window.addEventListener('resize', function () {
                    size()
                    frame(lastT, 1)
                })
                function setTie(p) {
                    var cut = ((1 - p) * 100).toFixed(2) + '%'
                    curtains.querySelector('.tie-left').style.clipPath =
                        'inset(0 ' + cut + ' 0 0)'
                    curtains.querySelector('.tie-right').style.clipPath =
                        'inset(0 0 0 ' + cut + ')'
                }
                // jump straight to the tied-back, open state and stay there
                settle = function () {
                    done = true
                    lastT = 1
                    frame(1, 1)
                    setTie(1)
                }

                return function play() {
                    var PULL = 2400
                    var TIE_AT = PULL * 0.78
                    var TIE = 520
                    var start = null
                    function step() {
                        if (done) return
                        var now = performance.now()
                        if (start === null) start = now
                        var ms = now - start
                        var t = Math.min(1, ms / PULL)
                        lastT = t
                        // the tieback wraps in from the pillar once the curtain is gathered
                        var tp = clamp01((ms - TIE_AT) / TIE)
                        setTie(1 - Math.pow(1 - tp, 3))
                        frame(t, 1)
                        if (t >= 1 && tp >= 1) return settle()
                        requestAnimationFrame(step)
                    }
                    requestAnimationFrame(step)
                }
            }
        })()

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
        dayOverlay.querySelectorAll('.reflection').forEach(fitBox)
    }
    function fitBox(box) {
        var w = box.offsetWidth,
            h = box.offsetHeight
        if (!w || !h) return
        box.querySelectorAll('.brush-border rect').forEach(function (r) {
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

        setStack(n === 2) // Day 2 has the volunteer card behind it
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

    // ---------- Stacked cards (Day 2) ----------
    var dayCards = document.getElementById('dayCards')
    var mainCard = dayCards.querySelector('.card-main')
    var altCard = document.getElementById('altCard')
    function setFront(front) {
        ;[mainCard, altCard].forEach(function (c) {
            var isFront = c === front
            c.classList.toggle('is-front', isFront)
            c.classList.toggle('is-back', !isFront)
            // the card behind can only be tapped to come forward
            c.querySelectorAll('.close, .card-scroll').forEach(function (x) {
                if (isFront) x.removeAttribute('inert')
                else x.setAttribute('inert', '')
            })
        })
    }
    function setStack(on) {
        altCard.hidden = !on
        dayCards.classList.toggle('stacked', on)
        setFront(mainCard)
        fit()
    }
    // Tapping the card behind: it slides out from behind the front card,
    // moves on top, then glides back into its own spot and stays in front.
    var swapping = false
    dayCards.addEventListener('click', function (e) {
        var sw = e.target.closest('.card-switch')
        if (!sw || swapping) return
        var card = sw.closest('.card')
        var other = card === mainCard ? altCard : mainCard
        var dir = card === mainCard ? -1 : 1
        var cs =
            parseFloat(
                getComputedStyle(document.documentElement).getPropertyValue(
                    '--cs'
                )
            ) || 1
        var reduce =
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        function done() {
            swapping = false
            card.querySelector('.card-scroll').scrollTop = 0
            fitBrushBorder()
            var c = card.querySelector('.close')
            if (c) c.focus({ preventScroll: true })
        }
        if (reduce || !card.animate) {
            setFront(card)
            return done()
        }
        swapping = true
        var base = 'scale(' + cs + ')'
        var out = 'translateX(' + dir * 150 * cs + 'px) scale(' + cs + ')'
        var nudge = 'translateX(' + -dir * 14 * cs + 'px) scale(' + cs + ')'
        // 1. slide out from behind (still underneath), the front card eases aside
        var anims = []
        var a1 = card.animate([{ transform: base }, { transform: out }], {
            duration: 260,
            easing: 'cubic-bezier(0.4, 0, 0.6, 1)',
            fill: 'forwards',
        })
        anims.push(a1)
        anims.push(
            other.animate([{ transform: base }, { transform: nudge }], {
                duration: 260,
                easing: 'cubic-bezier(0.4, 0, 0.6, 1)',
                fill: 'forwards',
            })
        )
        a1.onfinish = function () {
            // 2. now on top: glide back into place and stay
            setFront(card)
            var a2 = card.animate([{ transform: out }, { transform: base }], {
                duration: 340,
                easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
                fill: 'forwards',
            })
            anims.push(a2)
            anims.push(
                other.animate([{ transform: nudge }, { transform: base }], {
                    duration: 340,
                    easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
                    fill: 'forwards',
                })
            )
            a2.onfinish = function () {
                anims.forEach(function (x) {
                    x.cancel()
                })
                done()
            }
        }
    })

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
