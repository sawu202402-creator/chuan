/**
 * shared/chuanGameKit.js - 《🐸 川川游戏造梦工坊》iPad 触屏友好通用游戏底座
 * 提供：
 * 1. createAudio() - WebAudio 合成游戏音效 + 自动手势解锁（同步唤醒外层工坊真人语音）
 * 2. createStorage(gameId) - localStorage 最高分与存档管理（自动通知外层卡带架更新高分）
 * 3. createTouchControls(container, options) - 多点触控虚拟摇杆 + 大号技能键 + 冷却/充能环 + 键盘兼容
 * 4. createCanvasStage(canvas, options) - 高清 DPR 自适应画布、rAF 帧循环与屏幕震动
 * 5. createStudioBridge(gameId, audio) - 与工坊外壳通信（静音同步、触发真人播报）
 */
(function (global) {
    "use strict";

    function createAudio() {
        let ctx = null;
        let muted = false;
        let unlocked = false;
        let parentUnlocked = false;
        let noiseBuffer = null;
        let noiseSampleRate = 0;
        let activeVoices = 0;
        const MAX_ACTIVE_VOICES = 14;
        const lastChannelAt = new Map();
        const MIN_GAP_MS = {
            shoot: 55,
            hit: 50,
            explosion: 75,
            pickup: 45,
            laser: 110,
            hurt: 90,
            shield: 90,
            button: 35
        };

        function canPlayChannel(channel) {
            if (muted || activeVoices >= MAX_ACTIVE_VOICES) return false;
            if (!channel) return true;
            const gap = MIN_GAP_MS[channel] || 0;
            const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (gap > 0 && nowMs - (lastChannelAt.get(channel) || -1e9) < gap) {
                return false;
            }
            lastChannelAt.set(channel, nowMs);
            return true;
        }

        function ensureContext() {
            if (typeof window === "undefined") return null;
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            if (!ctx || ctx.state === "closed") {
                try {
                    ctx = new Ctx();
                    noiseBuffer = null;
                } catch (_) {
                    return null;
                }
            }
            if (ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
                ctx.resume().catch(() => {});
            }
            return ctx;
        }

        function getNoiseBuffer(c) {
            const rate = c.sampleRate || 22050;
            if (noiseBuffer && noiseSampleRate === rate) return noiseBuffer;
            const length = Math.max(1024, Math.floor(rate * 0.5));
            const buffer = c.createBuffer(1, length, rate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < length; i++) {
                data[i] = (Math.random() * 2 - 1) * (1 - i / length);
            }
            noiseBuffer = buffer;
            noiseSampleRate = rate;
            return buffer;
        }

        function unlockParentStudioAudio() {
            if (parentUnlocked) return;
            try {
                if (window.parent && window.parent !== window && window.parent.ChuanStudio && typeof window.parent.ChuanStudio.unlockAudio === "function") {
                    window.parent.ChuanStudio.unlockAudio();
                    parentUnlocked = true;
                }
            } catch (_) {}
        }

        function unlock() {
            unlockParentStudioAudio();
            const c = ensureContext();
            if (!c) return;
            try {
                if (!unlocked) {
                    const buf = c.createBuffer(1, 1, 22050);
                    const src = c.createBufferSource();
                    src.buffer = buf;
                    src.connect(c.destination);
                    src.onended = () => {
                        try { src.disconnect(); } catch (_) {}
                    };
                    src.start(0);
                    unlocked = true;
                }
            } catch (_) {}
        }

        const gestureHandler = () => {
            if (unlocked && parentUnlocked && ctx && ctx.state === "running") return;
            unlock();
        };
        if (typeof window !== "undefined") {
            window.addEventListener("pointerdown", gestureHandler, { capture: true, passive: true });
            window.addEventListener("touchstart", gestureHandler, { capture: true, passive: true });
            window.addEventListener("keydown", gestureHandler, { capture: true, passive: true });
        }

        function playTone(freq, duration = 0.1, type = "sine", volume = 0.14, endFreq = null, delay = 0) {
            if (muted || activeVoices >= MAX_ACTIVE_VOICES) return;
            const c = ensureContext();
            if (!c) return;
            try {
                const now = c.currentTime + Math.max(0, delay);
                const osc = c.createOscillator();
                const gain = c.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(Math.max(40, freq), now);
                if (endFreq !== null && endFreq > 0) {
                    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
                }
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), now + Math.min(0.015, duration * 0.25));
                gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
                osc.connect(gain);
                gain.connect(c.destination);
                activeVoices += 1;
                osc.onended = () => {
                    activeVoices = Math.max(0, activeVoices - 1);
                    try { osc.disconnect(); } catch (_) {}
                    try { gain.disconnect(); } catch (_) {}
                };
                osc.start(now);
                osc.stop(now + duration + 0.02);
            } catch (_) {}
        }

        function playNoiseBurst(duration = 0.18, volume = 0.15, filterFreq = 900) {
            if (muted || activeVoices >= MAX_ACTIVE_VOICES) return;
            const c = ensureContext();
            if (!c) return;
            try {
                const dur = Math.max(0.04, Math.min(0.48, duration));
                const now = c.currentTime;
                const src = c.createBufferSource();
                src.buffer = getNoiseBuffer(c);

                const filter = c.createBiquadFilter();
                filter.type = "lowpass";
                filter.frequency.setValueAtTime(filterFreq, now);

                const gain = c.createGain();
                gain.gain.setValueAtTime(volume, now);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

                src.connect(filter);
                filter.connect(gain);
                gain.connect(c.destination);
                activeVoices += 1;
                src.onended = () => {
                    activeVoices = Math.max(0, activeVoices - 1);
                    try { src.disconnect(); } catch (_) {}
                    try { filter.disconnect(); } catch (_) {}
                    try { gain.disconnect(); } catch (_) {}
                };
                src.start(now);
                src.stop(now + dur + 0.02);
            } catch (_) {}
        }

        return {
            unlock,
            setMuted(flag) {
                muted = Boolean(flag);
            },
            isMuted() {
                return muted;
            },
            close() {
                if (typeof window !== "undefined") {
                    window.removeEventListener("pointerdown", gestureHandler, true);
                    window.removeEventListener("touchstart", gestureHandler, true);
                    window.removeEventListener("keydown", gestureHandler, true);
                }
                if (ctx && ctx.state !== "closed") {
                    ctx.close().catch(() => {});
                }
                ctx = null;
                noiseBuffer = null;
                unlocked = false;
                parentUnlocked = false;
                activeVoices = 0;
                lastChannelAt.clear();
            },
            playTone,
            playShoot() {
                if (!canPlayChannel("shoot")) return;
                playTone(760, 0.08, "triangle", 0.09, 280);
            },
            playBigLaser() {
                if (!canPlayChannel("laser")) return;
                playTone(320, 0.16, "sawtooth", 0.12, 960, 0);
                playTone(640, 0.28, "triangle", 0.13, 1280, 0.05);
                playTone(980, 0.32, "sine", 0.1, 440, 0.14);
            },
            playHit() {
                if (!canPlayChannel("hit")) return;
                playTone(260, 0.07, "square", 0.07, 130);
            },
            playExplosion(big = false) {
                if (!canPlayChannel("explosion")) return;
                if (big) {
                    playNoiseBurst(0.36, 0.22, 720);
                    playTone(170, 0.34, "sawtooth", 0.14, 48);
                } else {
                    playNoiseBurst(0.16, 0.14, 1100);
                    playTone(220, 0.14, "triangle", 0.1, 75);
                }
            },
            playPickup() {
                if (!canPlayChannel("pickup")) return;
                playTone(587.33, 0.09, "sine", 0.12, 783.99, 0);
                playTone(880, 0.14, "sine", 0.12, 1174.66, 0.07);
            },
            playShield() {
                if (!canPlayChannel("shield")) return;
                playTone(392, 0.12, "sine", 0.11, 587, 0);
                playTone(587, 0.18, "triangle", 0.12, 987, 0.06);
            },
            playHurt() {
                if (!canPlayChannel("hurt")) return;
                playTone(240, 0.18, "sawtooth", 0.14, 95, 0);
                playNoiseBurst(0.14, 0.12, 600);
            },
            playLevelUp() {
                if (!canPlayChannel("levelup")) return;
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((n, idx) => playTone(n, 0.16, "triangle", 0.12, n * 1.02, idx * 0.08));
            },
            playGameOver() {
                if (!canPlayChannel("gameover")) return;
                const notes = [440, 392, 349.23, 261.63];
                notes.forEach((n, idx) => playTone(n, 0.22, "triangle", 0.12, n * 0.94, idx * 0.14));
            },
            playButton() {
                if (!canPlayChannel("button")) return;
                playTone(620, 0.06, "sine", 0.09, 860);
            }
        };
    }

    function createStorage(gameId) {
        const key = `chuan_game_save_v1::${String(gameId || "default")}`;
        let memFallback = {};

        function readRaw() {
            try {
                const raw = window.localStorage.getItem(key);
                if (!raw) return {};
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === "object" ? parsed : {};
            } catch (_) {
                return { ...memFallback };
            }
        }

        function writeRaw(obj) {
            memFallback = { ...obj };
            try {
                window.localStorage.setItem(key, JSON.stringify(obj));
            } catch (_) {}
        }

        function getHighScore() {
            const data = readRaw();
            const v = Number(data.highScore || 0);
            return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
        }

        function submitScore(score) {
            const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
            const current = readRaw();
            const prevHigh = Number(current.highScore || 0) || 0;
            const isNewRecord = cleanScore > prevHigh;
            const highScore = isNewRecord ? cleanScore : prevHigh;
            writeRaw({
                ...current,
                highScore,
                lastScore: cleanScore,
                updatedAt: Date.now()
            });
            try {
                if (window.parent && window.parent !== window) {
                    window.parent.postMessage({
                        type: "chuan:score-update",
                        gameId,
                        score: cleanScore,
                        highScore
                    }, "*");
                }
            } catch (_) {}
            return { score: cleanScore, highScore, isNewRecord };
        }

        function getData(defaults = {}) {
            return { ...defaults, ...readRaw() };
        }

        function saveData(patch = {}) {
            const next = { ...readRaw(), ...patch, updatedAt: Date.now() };
            writeRaw(next);
            return next;
        }

        function reset() {
            memFallback = {};
            try {
                window.localStorage.removeItem(key);
            } catch (_) {}
        }

        return { getHighScore, submitScore, getData, saveData, reset };
    }

    function ensureControlStyles() {
        if (typeof document === "undefined" || document.getElementById("chuan-kit-controls-style")) return;
        const style = document.createElement("style");
        style.id = "chuan-kit-controls-style";
        style.textContent = `
.ck-controls-root {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 20;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: none;
}
.ck-controls-root.is-hidden {
    display: none;
}
.ck-joystick-zone {
    position: absolute;
    left: 0;
    bottom: 0;
    width: min(46%, 240px);
    height: min(52%, 260px);
    pointer-events: auto;
    touch-action: none;
    display: block;
}
.ck-joystick-base {
    position: absolute;
    left: 18px;
    bottom: max(20px, env(safe-area-inset-bottom, 20px));
    width: 124px;
    height: 124px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, rgba(255,255,255,0.22), rgba(15,23,42,0.58));
    border: 2.5px solid rgba(148, 163, 184, 0.48);
    box-shadow: inset 0 0 24px rgba(56, 189, 248, 0.16), 0 8px 24px rgba(2, 6, 23, 0.45);
    transition: border-color 0.15s ease, transform 0.15s ease;
}
.ck-joystick-zone.is-active .ck-joystick-base {
    border-color: rgba(74, 222, 128, 0.85);
    box-shadow: inset 0 0 28px rgba(74, 222, 128, 0.28), 0 0 22px rgba(74, 222, 128, 0.25);
}
.ck-joystick-cross {
    position: absolute;
    inset: 16px;
    border-radius: 50%;
    border: 1px dashed rgba(226, 232, 240, 0.22);
    pointer-events: none;
}
.ck-joystick-knob {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 54px;
    height: 54px;
    margin-left: -27px;
    margin-top: -27px;
    border-radius: 50%;
    background: radial-gradient(circle at 32% 28%, #bbf7d0, #22c55e 65%, #15803d);
    border: 2.5px solid rgba(255, 255, 255, 0.85);
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45), 0 0 14px rgba(74, 222, 128, 0.45);
    transform: translate3d(0, 0, 0);
    pointer-events: none;
}
.ck-buttons-cluster {
    position: absolute;
    right: 16px;
    bottom: max(18px, env(safe-area-inset-bottom, 18px));
    display: flex;
    align-items: flex-end;
    gap: 12px;
    pointer-events: none;
}
.ck-buttons-side {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: center;
}
.ck-skill-btn {
    position: relative;
    border: none;
    border-radius: 50%;
    pointer-events: auto;
    touch-action: none;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
    font-weight: 800;
    padding: 0;
    outline: none;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.08s ease, filter 0.15s ease, box-shadow 0.2s ease;
    box-shadow: 0 8px 22px rgba(2, 6, 23, 0.55), inset 0 2px 6px rgba(255, 255, 255, 0.4);
}
.ck-skill-btn.size-lg {
    width: 88px;
    height: 88px;
}
.ck-skill-btn.size-md {
    width: 70px;
    height: 70px;
}
.ck-skill-btn.size-sm {
    width: 58px;
    height: 58px;
}
.ck-skill-btn.is-pressed {
    transform: scale(0.91);
    filter: brightness(1.16);
}
.ck-skill-btn.is-cooldown {
    filter: grayscale(0.55) brightness(0.75);
}
.ck-skill-btn.is-ready {
    animation: ckPulseGlow 1.3s ease-in-out infinite;
}
@keyframes ckPulseGlow {
    0%, 100% { box-shadow: 0 0 0 0 rgba(250, 204, 21, 0.55), 0 8px 20px rgba(2, 6, 23, 0.5); }
    50% { box-shadow: 0 0 0 8px rgba(250, 204, 21, 0), 0 0 26px rgba(250, 204, 21, 0.75); }
}
.ck-btn-ring {
    position: absolute;
    inset: -3px;
    width: calc(100% + 6px);
    height: calc(100% + 6px);
    transform: rotate(-90deg);
    pointer-events: none;
}
.ck-btn-ring-bg {
    fill: none;
    stroke: rgba(255, 255, 255, 0.2);
    stroke-width: 4;
}
.ck-btn-ring-fg {
    fill: none;
    stroke: #fef08a;
    stroke-width: 4.5;
    stroke-linecap: round;
    transition: stroke-dashoffset 0.08s linear;
}
.ck-btn-icon {
    font-size: 26px;
    line-height: 1;
    z-index: 1;
    filter: drop-shadow(0 2px 3px rgba(0,0,0,0.4));
}
.ck-skill-btn.size-md .ck-btn-icon { font-size: 21px; }
.ck-skill-btn.size-sm .ck-btn-icon { font-size: 18px; }
.ck-btn-label {
    font-size: 11px;
    line-height: 1.1;
    margin-top: 2px;
    z-index: 1;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
}
.ck-btn-cd {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: rgba(15, 23, 42, 0.62);
    display: none;
    align-items: center;
    justify-content: center;
    font-size: 17px;
    font-weight: 900;
    color: #fff;
    z-index: 2;
}
.ck-skill-btn.is-cooldown .ck-btn-cd {
    display: flex;
}
@media (max-width: 620px) {
    .ck-joystick-zone {
        left: 0;
        bottom: 0;
        width: 48%;
        height: min(50%, 220px);
    }
    .ck-joystick-base {
        left: 12px;
        bottom: max(14px, env(safe-area-inset-bottom, 14px));
        width: 108px;
        height: 108px;
    }
    .ck-joystick-knob {
        width: 48px;
        height: 48px;
        margin-left: -24px;
        margin-top: -24px;
    }
    .ck-buttons-cluster {
        right: 10px;
        bottom: max(12px, env(safe-area-inset-bottom, 12px));
        gap: 9px;
    }
    .ck-skill-btn.size-lg {
        width: 78px;
        height: 78px;
    }
    .ck-skill-btn.size-md {
        width: 62px;
        height: 62px;
    }
    .ck-btn-icon { font-size: 23px; }
    .ck-skill-btn.size-md .ck-btn-icon { font-size: 19px; }
}
`;
        document.head.appendChild(style);
    }

    function createTouchControls(container, options = {}) {
        ensureControlStyles();
        const root = document.createElement("div");
        root.className = "ck-controls-root";

        const joystickEnabled = options.joystick !== false;
        const deadzone = typeof options.deadzone === "number" ? options.deadzone : 0.12;
        const buttonsCfg = Array.isArray(options.buttons) ? options.buttons : [];

        const joyState = {
            pointerId: null,
            originX: 0,
            originY: 0,
            maxRadius: 42,
            x: 0,
            y: 0,
            active: false,
            lastActiveAt: 0
        };

        const keyState = {
            up: false,
            down: false,
            left: false,
            right: false
        };

        let joyZone = null;
        let joyBase = null;
        let joyKnob = null;
        let resetJoystick = () => {};

        if (joystickEnabled) {
            joyZone = document.createElement("div");
            joyZone.className = "ck-joystick-zone";
            joyZone.id = "ck-joystick";

            joyBase = document.createElement("div");
            joyBase.className = "ck-joystick-base";

            const cross = document.createElement("div");
            cross.className = "ck-joystick-cross";
            joyBase.appendChild(cross);

            joyKnob = document.createElement("div");
            joyKnob.className = "ck-joystick-knob";
            joyBase.appendChild(joyKnob);

            joyZone.appendChild(joyBase);
            root.appendChild(joyZone);

            const updateJoyFromPoint = (clientX, clientY) => {
                const dx = clientX - joyState.originX;
                const dy = clientY - joyState.originY;
                const dist = Math.hypot(dx, dy);
                const maxR = joyState.maxRadius;
                const clamped = Math.min(dist, maxR);
                const angle = Math.atan2(dy, dx);
                const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
                const ky = dist > 0 ? Math.sin(angle) * clamped : 0;

                joyKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

                const normMag = clamped / maxR;
                if (normMag < deadzone) {
                    joyState.x = 0;
                    joyState.y = 0;
                } else {
                    const scaled = (normMag - deadzone) / (1 - deadzone);
                    joyState.x = Math.cos(angle) * scaled;
                    joyState.y = Math.sin(angle) * scaled;
                }
                joyState.lastActiveAt = Date.now();
            };

            resetJoystick = () => {
                joyState.pointerId = null;
                joyState.x = 0;
                joyState.y = 0;
                joyState.active = false;
                joyZone.classList.remove("is-active");
                joyKnob.style.transform = "translate3d(0, 0, 0)";
                joyBase.style.left = "";
                joyBase.style.top = "";
                joyBase.style.bottom = "";
            };

            joyZone.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                if (joyState.pointerId !== null) {
                    if (Date.now() - joyState.lastActiveAt > 3000) {
                        resetJoystick();
                    } else {
                        return;
                    }
                }
                joyState.pointerId = e.pointerId;
                joyState.active = true;
                joyState.lastActiveAt = Date.now();
                joyZone.classList.add("is-active");
                const zoneRect = joyZone.getBoundingClientRect();
                const baseSize = joyBase.offsetWidth || 116;
                const half = baseSize * 0.5;
                const rawX = e.clientX - zoneRect.left;
                const rawY = e.clientY - zoneRect.top;
                const clampedX = Math.max(half + 6, Math.min(Math.max(half + 6, zoneRect.width - half - 6), rawX));
                const clampedY = Math.max(half + 6, Math.min(Math.max(half + 6, zoneRect.height - half - 6), rawY));
                joyBase.style.left = `${(clampedX - half).toFixed(1)}px`;
                joyBase.style.top = `${(clampedY - half).toFixed(1)}px`;
                joyBase.style.bottom = "auto";
                joyState.originX = zoneRect.left + clampedX;
                joyState.originY = zoneRect.top + clampedY;
                joyState.maxRadius = Math.max(30, baseSize * 0.38);
                try { joyZone.setPointerCapture(e.pointerId); } catch (_) {}
                updateJoyFromPoint(e.clientX, e.clientY);
            });

            joyZone.addEventListener("pointermove", (e) => {
                if (e.pointerId !== joyState.pointerId) return;
                e.preventDefault();
                updateJoyFromPoint(e.clientX, e.clientY);
            });

            const onJoyEnd = (e) => {
                if (e.pointerId !== joyState.pointerId) return;
                e.preventDefault();
                resetJoystick();
            };

            joyZone.addEventListener("pointerup", onJoyEnd);
            joyZone.addEventListener("pointercancel", onJoyEnd);
            joyZone.addEventListener("lostpointercapture", onJoyEnd);
        }

        const btnCluster = document.createElement("div");
        btnCluster.className = "ck-buttons-cluster";

        const btnMap = new Map();
        const keyMap = new Map();
        const pressHandlers = new Map();
        const releaseHandlers = new Map();

        const sideWrap = document.createElement("div");
        sideWrap.className = "ck-buttons-side";
        let primaryBtnEl = null;

        const RING_R = 44;
        const RING_C = 2 * Math.PI * RING_R;

        buttonsCfg.forEach((cfg) => {
            const id = String(cfg.id);
            const size = cfg.size || "md";
            const bgColor = cfg.color || "#22c55e";

            const el = document.createElement("button");
            el.type = "button";
            el.id = `btn-${id}`;
            el.setAttribute("data-btn-id", id);
            el.setAttribute("aria-label", cfg.label || id);
            el.className = `ck-skill-btn size-${size}`;
            el.style.background = `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.42), ${bgColor} 58%, rgba(15,23,42,0.85) 140%)`;

            el.innerHTML = `
                <svg class="ck-btn-ring" viewBox="0 0 100 100" aria-hidden="true">
                    <circle class="ck-btn-ring-bg" cx="50" cy="50" r="${RING_R}"></circle>
                    <circle class="ck-btn-ring-fg" cx="50" cy="50" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${RING_C.toFixed(2)}"></circle>
                </svg>
                <span class="ck-btn-icon">${cfg.icon || "⚡"}</span>
                <span class="ck-btn-label">${cfg.label || id}</span>
                <span class="ck-btn-cd"></span>
            `;

            const ringFg = el.querySelector(".ck-btn-ring-fg");
            const cdEl = el.querySelector(".ck-btn-cd");

            const rec = {
                id,
                cfg,
                el,
                ringFg,
                cdEl,
                pressed: false,
                pointerIds: new Set(),
                lastCdFlag: null,
                lastCdText: null,
                lastDashOffset: null,
                lastStroke: null,
                lastReadyFlag: null
            };
            btnMap.set(id, rec);
            if (cfg.key) {
                keyMap.set(cfg.key, id);
            }

            const triggerPress = () => {
                if (!rec.pressed) {
                    rec.pressed = true;
                    el.classList.add("is-pressed");
                    const list = pressHandlers.get(id) || [];
                    list.forEach((fn) => {
                        try { fn(id); } catch (_) {}
                    });
                }
            };

            const triggerRelease = () => {
                if (rec.pressed) {
                    rec.pressed = false;
                    el.classList.remove("is-pressed");
                    const list = releaseHandlers.get(id) || [];
                    list.forEach((fn) => {
                        try { fn(id); } catch (_) {}
                    });
                }
            };

            rec.triggerPress = triggerPress;
            rec.triggerRelease = triggerRelease;

            el.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                rec.pointerIds.add(e.pointerId);
                try { el.setPointerCapture(e.pointerId); } catch (_) {}
                triggerPress();
            });

            const onBtnEnd = (e) => {
                if (!rec.pointerIds.has(e.pointerId)) return;
                e.preventDefault();
                rec.pointerIds.delete(e.pointerId);
                if (rec.pointerIds.size === 0) {
                    triggerRelease();
                }
            };
            el.addEventListener("pointerup", onBtnEnd);
            el.addEventListener("pointercancel", onBtnEnd);
            el.addEventListener("lostpointercapture", () => {
                if (rec.pointerIds.size > 0) {
                    rec.pointerIds.clear();
                    triggerRelease();
                }
            });

            if (size === "lg" && !primaryBtnEl) {
                primaryBtnEl = el;
            } else {
                sideWrap.appendChild(el);
            }
        });

        if (sideWrap.children.length > 0) {
            btnCluster.appendChild(sideWrap);
        }
        if (primaryBtnEl) {
            btnCluster.appendChild(primaryBtnEl);
        }
        root.appendChild(btnCluster);
        container.appendChild(root);

        const onKeyDown = (e) => {
            if (e.code === "ArrowUp" || e.code === "KeyW") keyState.up = true;
            if (e.code === "ArrowDown" || e.code === "KeyS") keyState.down = true;
            if (e.code === "ArrowLeft" || e.code === "KeyA") keyState.left = true;
            if (e.code === "ArrowRight" || e.code === "KeyD") keyState.right = true;
            const mappedBtn = keyMap.get(e.code);
            if (mappedBtn && btnMap.has(mappedBtn)) {
                e.preventDefault();
                btnMap.get(mappedBtn).triggerPress();
            }
        };

        const onKeyUp = (e) => {
            if (e.code === "ArrowUp" || e.code === "KeyW") keyState.up = false;
            if (e.code === "ArrowDown" || e.code === "KeyS") keyState.down = false;
            if (e.code === "ArrowLeft" || e.code === "KeyA") keyState.left = false;
            if (e.code === "ArrowRight" || e.code === "KeyD") keyState.right = false;
            const mappedBtn = keyMap.get(e.code);
            if (mappedBtn && btnMap.has(mappedBtn)) {
                btnMap.get(mappedBtn).triggerRelease();
            }
        };

        function resetAllControls() {
            resetJoystick();
            keyState.up = false;
            keyState.down = false;
            keyState.left = false;
            keyState.right = false;
            btnMap.forEach((rec) => {
                rec.pointerIds.clear();
                rec.triggerRelease();
            });
        }

        const onWindowBlur = () => resetAllControls();
        const onVisHidden = () => {
            if (document.hidden) resetAllControls();
        };

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", onWindowBlur);
        document.addEventListener("visibilitychange", onVisHidden);

        return {
            getVector() {
                let x = joyState.x;
                let y = joyState.y;
                const kx = (keyState.right ? 1 : 0) - (keyState.left ? 1 : 0);
                const ky = (keyState.down ? 1 : 0) - (keyState.up ? 1 : 0);
                if (kx !== 0 || ky !== 0) {
                    const kLen = Math.hypot(kx, ky) || 1;
                    x = kx / kLen;
                    y = ky / kLen;
                }
                const magnitude = Math.min(1, Math.hypot(x, y));
                return {
                    x,
                    y,
                    magnitude,
                    angle: magnitude > 0 ? Math.atan2(y, x) : 0,
                    active: joyState.active || kx !== 0 || ky !== 0
                };
            },
            isPressed(id) {
                const rec = btnMap.get(id);
                return Boolean(rec && rec.pressed);
            },
            setCooldown(id, remaining, total) {
                const rec = btnMap.get(id);
                if (!rec) return;
                const rem = Math.max(0, Number(remaining) || 0);
                const tot = Math.max(0.001, Number(total) || 1);
                const onCd = rem > 0.05;
                if (rec.lastCdFlag !== onCd) {
                    rec.lastCdFlag = onCd;
                    rec.el.classList.toggle("is-cooldown", onCd);
                }
                if (onCd) {
                    const txt = rem >= 1 ? `${Math.ceil(rem)}s` : `${rem.toFixed(1)}`;
                    if (rec.lastCdText !== txt) {
                        rec.lastCdText = txt;
                        rec.cdEl.textContent = txt;
                    }
                    const progress = Math.max(0, Math.min(1, 1 - rem / tot));
                    const offset = (RING_C * (1 - progress)).toFixed(2);
                    if (rec.lastDashOffset !== offset) {
                        rec.lastDashOffset = offset;
                        rec.ringFg.style.strokeDashoffset = offset;
                    }
                    if (rec.lastStroke !== "#38bdf8") {
                        rec.lastStroke = "#38bdf8";
                        rec.ringFg.style.stroke = "#38bdf8";
                    }
                } else {
                    if (rec.lastCdText !== "") {
                        rec.lastCdText = "";
                        rec.cdEl.textContent = "";
                    }
                    if (rec.lastDashOffset !== "0") {
                        rec.lastDashOffset = "0";
                        rec.ringFg.style.strokeDashoffset = "0";
                    }
                    if (rec.lastStroke !== "#7dd3fc") {
                        rec.lastStroke = "#7dd3fc";
                        rec.ringFg.style.stroke = "#7dd3fc";
                    }
                }
            },
            setCharge(id, ratio01) {
                const rec = btnMap.get(id);
                if (!rec) return;
                const ratio = Math.max(0, Math.min(1, Number(ratio01) || 0));
                const offset = (RING_C * (1 - ratio)).toFixed(2);
                if (rec.lastDashOffset !== offset) {
                    rec.lastDashOffset = offset;
                    rec.ringFg.style.strokeDashoffset = offset;
                }
                const ready = ratio >= 0.999;
                if (rec.lastReadyFlag !== ready) {
                    rec.lastReadyFlag = ready;
                    rec.el.classList.toggle("is-ready", ready);
                    if (ready) {
                        rec.el.classList.remove("is-cooldown");
                        rec.lastCdFlag = false;
                    }
                }
                const strokeCol = ready ? "#fde047" : "#fbbf24";
                if (rec.lastStroke !== strokeCol) {
                    rec.lastStroke = strokeCol;
                    rec.ringFg.style.stroke = strokeCol;
                }
            },
            onButtonPress(id, cb) {
                if (typeof cb !== "function") return;
                if (!pressHandlers.has(id)) pressHandlers.set(id, []);
                pressHandlers.get(id).push(cb);
            },
            onButtonRelease(id, cb) {
                if (typeof cb !== "function") return;
                if (!releaseHandlers.has(id)) releaseHandlers.set(id, []);
                releaseHandlers.get(id).push(cb);
            },
            setVisible(flag) {
                root.classList.toggle("is-hidden", !flag);
            },
            destroy() {
                resetAllControls();
                window.removeEventListener("keydown", onKeyDown);
                window.removeEventListener("keyup", onKeyUp);
                window.removeEventListener("blur", onWindowBlur);
                document.removeEventListener("visibilitychange", onVisHidden);
                root.remove();
            }
        };
    }

    function createCanvasStage(canvas, options = {}) {
        const ctx = canvas.getContext("2d", { alpha: false });
        const rawMaxDpr = typeof options.maxDpr === "number" ? options.maxDpr : 2;
        const isTouchDevice =
            typeof navigator !== "undefined" &&
            ((navigator.maxTouchPoints || 0) > 0 || (typeof window !== "undefined" && "ontouchstart" in window));
        const maxDpr = isTouchDevice ? Math.min(rawMaxDpr, 1.5) : rawMaxDpr;
        let width = 320;
        let height = 240;
        let dpr = 1;
        let running = false;
        let paused = false;
        let disposed = false;
        let pausedNeedsDraw = true;
        let rafId = 0;
        let lastTs = 0;
        let updateCb = null;
        let renderCb = null;

        let shakeTime = 0;
        let shakeDuration = 0;
        let shakeIntensity = 0;

        function resize() {
            if (disposed) return;
            const parent = canvas.parentElement || document.body;
            const rect = parent.getBoundingClientRect();
            const nextW = Math.max(160, Math.floor(rect.width || window.innerWidth));
            const nextH = Math.max(160, Math.floor(rect.height || window.innerHeight));
            const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
            const nextPixelW = Math.floor(nextW * nextDpr);
            const nextPixelH = Math.floor(nextH * nextDpr);
            if (
                nextW === width &&
                nextH === height &&
                nextDpr === dpr &&
                canvas.width === nextPixelW &&
                canvas.height === nextPixelH
            ) {
                return;
            }
            width = nextW;
            height = nextH;
            dpr = nextDpr;
            canvas.width = nextPixelW;
            canvas.height = nextPixelH;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            pausedNeedsDraw = true;
            if (typeof options.onResize === "function") {
                options.onResize({ width, height, dpr });
            }
        }

        resize();
        let ro = null;
        if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
            ro = new ResizeObserver(() => resize());
            ro.observe(canvas.parentElement);
        }
        window.addEventListener("resize", resize);

        const onVisChange = () => {
            if (!document.hidden) {
                lastTs = performance.now();
                pausedNeedsDraw = true;
            }
        };
        document.addEventListener("visibilitychange", onVisChange);

        function loop(now) {
            if (!running || disposed) return;
            rafId = window.requestAnimationFrame(loop);
            if (document.hidden) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
            lastTs = now;

            if (!paused) {
                if (shakeTime > 0) {
                    shakeTime = Math.max(0, shakeTime - dt);
                }
                if (typeof updateCb === "function") {
                    updateCb(dt, { width, height, dpr });
                }
                if (typeof renderCb === "function") {
                    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    renderCb(ctx, { width, height, dpr });
                }
                pausedNeedsDraw = true;
            } else if (pausedNeedsDraw && typeof renderCb === "function") {
                pausedNeedsDraw = false;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                renderCb(ctx, { width, height, dpr });
            }
        }

        function stopLoopAndListeners() {
            running = false;
            if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
            }
            window.removeEventListener("resize", resize);
            document.removeEventListener("visibilitychange", onVisChange);
            if (ro) {
                ro.disconnect();
                ro = null;
            }
        }

        return {
            ctx,
            resize,
            getSize() {
                return { width, height, dpr };
            },
            triggerShake(intensity = 8, duration = 0.22) {
                shakeIntensity = Math.max(shakeIntensity, intensity);
                shakeDuration = Math.max(0.05, duration);
                shakeTime = duration;
            },
            getShakeOffset() {
                if (shakeTime <= 0 || shakeDuration <= 0) return { x: 0, y: 0 };
                const decay = shakeTime / shakeDuration;
                const mag = shakeIntensity * decay;
                if (shakeTime <= 0.01) shakeIntensity = 0;
                return {
                    x: (Math.random() * 2 - 1) * mag,
                    y: (Math.random() * 2 - 1) * mag
                };
            },
            start(onUpdate, onRender) {
                if (disposed) return;
                updateCb = onUpdate;
                renderCb = onRender;
                pausedNeedsDraw = true;
                if (!running) {
                    running = true;
                    lastTs = performance.now();
                    rafId = window.requestAnimationFrame(loop);
                }
            },
            stop: stopLoopAndListeners,
            dispose() {
                if (disposed) return;
                disposed = true;
                stopLoopAndListeners();
                updateCb = null;
                renderCb = null;
                try {
                    canvas.width = 0;
                    canvas.height = 0;
                } catch (_) {}
            },
            pause() {
                paused = true;
                pausedNeedsDraw = true;
            },
            resume() {
                paused = false;
                pausedNeedsDraw = true;
                lastTs = performance.now();
            },
            isPaused() {
                return paused;
            }
        };
    }

    function createStudioBridge(gameId, audio, stage = null, options = {}) {
        let disposed = false;

        function disposeAll() {
            if (disposed) return;
            disposed = true;
            try {
                if (stage && typeof stage.dispose === "function") stage.dispose();
                else if (stage && typeof stage.stop === "function") stage.stop();
            } catch (_) {}
            try {
                if (audio && typeof audio.close === "function") audio.close();
            } catch (_) {}
        }

        try {
            if (window.parent && window.parent !== window && window.parent.ChuanStudio && typeof window.parent.ChuanStudio.getMuted === "function") {
                const initMuted = Boolean(window.parent.ChuanStudio.getMuted());
                if (audio && typeof audio.setMuted === "function") {
                    audio.setMuted(initMuted);
                }
            }
        } catch (_) {}

        window.addEventListener("message", (event) => {
            const msg = event && event.data;
            if (!msg || typeof msg !== "object") return;
            if (msg.type === "chuan:mute" && audio && typeof audio.setMuted === "function") {
                audio.setMuted(Boolean(msg.muted));
            } else if (msg.type === "chuan:pause") {
                const shouldPause = Boolean(msg.paused);
                if (typeof options.onExternalPause === "function") {
                    options.onExternalPause(shouldPause);
                } else if (stage) {
                    if (shouldPause && typeof stage.pause === "function") stage.pause();
                    else if (!shouldPause && typeof stage.resume === "function") stage.resume();
                }
            } else if (msg.type === "chuan:dispose") {
                disposeAll();
            }
        });

        window.addEventListener("pagehide", disposeAll, { once: true });

        try {
            if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: "chuan:ready", gameId }, "*");
            }
        } catch (_) {}

        return {
            dispose: disposeAll,
            speak(text, role = "magician") {
                try {
                    if (window.parent && window.parent !== window && window.parent.ChuanStudio && typeof window.parent.ChuanStudio.speak === "function") {
                        window.parent.ChuanStudio.speak(text, role);
                        return true;
                    }
                } catch (_) {}
                return false;
            }
        };
    }

    function createAssetLoader(assetMap = {}) {
        const images = new Map();
        const flashes = new Map();
        const entries = Object.entries(assetMap || {});
        let loadedCount = 0;

        function makeSilhouette(img, color = "#ffffff") {
            try {
                const c = document.createElement("canvas");
                c.width = img.naturalWidth || img.width || 64;
                c.height = img.naturalHeight || img.height || 64;
                const ctx = c.getContext("2d");
                if (!ctx) return null;
                ctx.drawImage(img, 0, 0);
                ctx.globalCompositeOperation = "source-in";
                ctx.fillStyle = color;
                ctx.fillRect(0, 0, c.width, c.height);
                return c;
            } catch (_) {
                return null;
            }
        }

        function loadOne(key, src) {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    images.set(key, img);
                    loadedCount += 1;
                    resolve(img);
                };
                img.onerror = () => resolve(null);
                img.src = src;
            });
        }

        const ready = Promise.all(entries.map(([k, src]) => loadOne(k, src))).then(() => ({
            total: entries.length,
            loaded: loadedCount
        }));

        return {
            ready,
            get(key) {
                return images.get(key) || null;
            },
            getFlash(key) {
                if (flashes.has(key)) return flashes.get(key);
                const img = images.get(key);
                if (!img) return null;
                const sil = makeSilhouette(img, "#ffffff");
                if (sil) flashes.set(key, sil);
                return sil;
            },
            getStats() {
                return { total: entries.length, loaded: loadedCount };
            }
        };
    }

    global.ChuanGameKit = {
        version: "1.1.0",
        createAudio,
        createStorage,
        createTouchControls,
        createCanvasStage,
        createStudioBridge,
        createAssetLoader
    };
})(typeof window !== "undefined" ? window : globalThis);
