/**
 * shared/studio.js - 《🐸 川川游戏造梦工坊》前端核心控制器
 * 职责：
 * 1. 自动检测 iPad 主屏幕 Standalone 模式并启用顶部安全区避让；
 * 2. 管理「游戏大厅分类菜单 (shelf)」与「沉浸游玩舞台 (play)」双视图；
 * 3. 每 3 秒后台静默轮询 version.json，发现更新后热刷新或标亮新游戏，并用 /api/tts 真人语音播报；
 * 4. 版本时光机（快照试玩与回到最新版）。
 */
(function () {
    "use strict";

    const DEFAULT_POLL_MS = 3000;
    const DEFAULT_BROADCAST_DEDUPE_MS = 180000;
    const ROLE_STORAGE_KEY = "chuan_studio_voice_role_v1";
    const MUTE_STORAGE_KEY = "chuan_studio_muted_v1";

    // iPadOS 主屏幕 Standalone 模式安全区检测（避免顶部被系统状态栏或 ••• 遮挡）
    try {
        const isStandalone =
            window.navigator.standalone === true ||
            (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
        if (isStandalone) {
            document.documentElement.classList.add("is-standalone");
        }
    } catch (_) {}

    const dom = {
        studioApp: document.getElementById("studioApp"),
        backToMenuBtn: document.getElementById("backToMenuBtn"),
        activeGameSubtitle: document.getElementById("activeGameSubtitle"),
        versionBtn: document.getElementById("versionBtn"),
        versionLabel: document.getElementById("versionLabel"),
        voiceToggleBtn: document.getElementById("voiceToggleBtn"),
        reloadBtn: document.getElementById("reloadBtn"),
        rollbackBanner: document.getElementById("rollbackBanner"),
        rollbackBannerText: document.getElementById("rollbackBannerText"),
        exitRollbackBtn: document.getElementById("exitRollbackBtn"),
        updateToast: document.getElementById("updateToast"),
        updateToastBadge: document.getElementById("updateToastBadge"),
        updateToastMsg: document.getElementById("updateToastMsg"),
        toastPlayNowBtn: document.getElementById("toastPlayNowBtn"),
        replayVoiceBtn: document.getElementById("replayVoiceBtn"),
        toastTapHint: document.getElementById("toastTapHint"),
        dismissToastBtn: document.getElementById("dismissToastBtn"),
        gameMenuView: document.getElementById("gameMenuView"),
        menuCountBadge: document.getElementById("menuCountBadge"),
        heroMailboxBtn: document.getElementById("heroMailboxBtn"),
        categoryMenuBar: document.getElementById("categoryMenuBar"),
        gameMenuGrid: document.getElementById("gameMenuGrid"),
        stageContainer: document.getElementById("stageContainer"),
        gameFrame: document.getElementById("gameFrame"),
        drawerBackdrop: document.getElementById("drawerBackdrop"),
        historyDrawer: document.getElementById("historyDrawer"),
        closeHistoryBtn: document.getElementById("closeHistoryBtn"),
        voiceRolePicker: document.getElementById("voiceRolePicker"),
        snapshotList: document.getElementById("snapshotList"),
        historyList: document.getElementById("historyList")
    };

    const state = {
        view: "shelf", // "shelf" | "play"
        activeCategory: "all",
        freshGameId: "",
        manifest: {
            studioTitle: "川川游戏造梦工坊",
            defaultGameId: "frog-star-blaster",
            categories: [
                { id: "all", label: "全部游戏", icon: "🌟" },
                { id: "adventure", label: "冒险闯关", icon: "🧭" },
                { id: "shooter", label: "动作射击", icon: "🎯" },
                { id: "puzzle", label: "益智解谜", icon: "🧩" },
                { id: "creative", label: "竞速奇趣", icon: "🏎️" }
            ],
            games: []
        },
        versionData: null,
        currentVersion: "",
        currentBuild: null,
        activeGameId: "",
        pinnedSnapshot: null,
        muted: false,
        preferredRole: "",
        lastAnnouncement: "",
        lastAnnouncementRole: "magician",
        toastTargetGameId: "",
        toastMode: "update",
        pendingSpeech: null,
        toastTimer: null,
        pollTimer: null,
        guardEnabled: false,
        isPollingVersion: false,
        announcedBuilds: new Set()
    };

    // ================= 1. 真人神经网络语音引擎 (iPadOS Safari 深度兼容) =================
    const tts = {
        audioCtx: null,
        ctxUnlocked: false,
        sharedHtmlAudio: null,
        sharedUnlocked: false,
        sharedUnlocking: false,
        activeSource: null,
        activeHtmlAudio: null,
        isPlaying: false,
        playingKey: "",
        playingStartedAt: 0,
        lastSpokenKey: "",
        lastSpokenAt: 0,
        spokenKeys: new Set(),
        lastAutoBroadcastAt: 0,
        lastAutoBroadcastSource: "",
        cache: new Map(),
        inflight: new Map(),
        speakToken: 0,
        cloudRetryAfter: 0
    };

    function base64ToArrayBuffer(b64) {
        const clean = String(b64 || "").replace(/^data:audio\/[^;]+;base64,/, "");
        const bin = atob(clean);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
        }
        return bytes.buffer;
    }

    function stopPlaybackOnly() {
        if (tts.activeSource) {
            try {
                tts.activeSource.onended = null;
                tts.activeSource.stop(0);
                tts.activeSource.disconnect();
            } catch (_) {}
            tts.activeSource = null;
        }
        if (tts.activeHtmlAudio) {
            try {
                tts.activeHtmlAudio.onended = null;
                tts.activeHtmlAudio.onerror = null;
                tts.activeHtmlAudio.pause();
            } catch (_) {}
            tts.activeHtmlAudio = null;
        }
        if ("speechSynthesis" in window) {
            try { window.speechSynthesis.cancel(); } catch (_) {}
        }
        tts.isPlaying = false;
        tts.playingKey = "";
    }

    function unlockAudio({ consumePending = true } = {}) {
        if (
            tts.ctxUnlocked &&
            tts.sharedUnlocked &&
            (!tts.audioCtx || tts.audioCtx.state === "running") &&
            (!consumePending || !state.pendingSpeech || state.muted)
        ) {
            return;
        }
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
                if (!tts.audioCtx) tts.audioCtx = new Ctx();
                if (tts.audioCtx.state === "suspended" || tts.audioCtx.state === "interrupted") {
                    tts.audioCtx.resume().catch(() => {});
                }
                if (!tts.ctxUnlocked) {
                    tts.ctxUnlocked = true;
                    const buf = tts.audioCtx.createBuffer(1, 1, 22050);
                    const src = tts.audioCtx.createBufferSource();
                    src.buffer = buf;
                    src.connect(tts.audioCtx.destination);
                    src.start(0);
                }
            }
        } catch (_) {}

        try {
            if (!tts.sharedUnlocked && !tts.sharedUnlocking && !tts.activeHtmlAudio && typeof Audio !== "undefined") {
                if (!tts.sharedHtmlAudio) {
                    tts.sharedHtmlAudio = new Audio();
                    tts.sharedHtmlAudio.preload = "auto";
                    tts.sharedHtmlAudio.setAttribute("playsinline", "true");
                }
                tts.sharedUnlocking = true;
                tts.sharedHtmlAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
                const p = tts.sharedHtmlAudio.play();
                if (p && typeof p.then === "function") {
                    p.then(() => {
                        tts.sharedUnlocked = true;
                        tts.sharedUnlocking = false;
                        if (!tts.activeHtmlAudio && tts.sharedHtmlAudio && String(tts.sharedHtmlAudio.src || "").includes("UklGRigAAABXQVZF")) {
                            try { tts.sharedHtmlAudio.pause(); } catch (_) {}
                        }
                    }).catch(() => {
                        tts.sharedUnlocking = false;
                    });
                } else {
                    tts.sharedUnlocking = false;
                }
            }
        } catch (_) {
            tts.sharedUnlocking = false;
        }

        if (consumePending && state.pendingSpeech && !state.muted) {
            const pending = state.pendingSpeech;
            state.pendingSpeech = null;
            if (dom.toastTapHint) dom.toastTapHint.classList.add("is-hidden");
            speakAnnouncement(pending.text, pending.role, {
                source: "pending",
                preloadedB64: pending.b64 || "",
                dedupeKey: pending.dedupeKey || ""
            });
        }
    }

    function stopSpeech() {
        tts.speakToken++;
        state.pendingSpeech = null;
        stopPlaybackOnly();
    }

    async function fetchNeuralMp3Base64(text, role) {
        if (!text || Date.now() < tts.cloudRetryAfter) return "";
        const key = `${role}::${text}`;
        if (tts.cache.has(key)) return tts.cache.get(key);
        if (tts.inflight.has(key)) return tts.inflight.get(key);

        const promise = (async () => {
            const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
            try {
                const res = await fetch("/api/tts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ text, role }),
                    signal: ctrl ? ctrl.signal : undefined
                });
                if (res.status === 404 || res.status === 405) {
                    tts.cloudRetryAfter = Date.now() + 60000;
                    return "";
                }
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.ok && data.audioBase64) {
                        if (tts.cache.size >= 40) {
                            const oldest = tts.cache.keys().next().value;
                            if (oldest !== undefined) tts.cache.delete(oldest);
                        }
                        tts.cache.set(key, data.audioBase64);
                        return data.audioBase64;
                    }
                }
            } catch (_) {}
            finally {
                if (timer) clearTimeout(timer);
            }
            return "";
        })();

        tts.inflight.set(key, promise);
        try {
            return await promise;
        } finally {
            tts.inflight.delete(key);
        }
    }

    function audioMimeFromBase64(b64) {
        if (String(b64).startsWith("UklGR")) return "audio/wav";
        return "audio/mpeg";
    }

    async function playBase64Audio(b64, token, key = "") {
        if (!b64 || token !== tts.speakToken || state.muted) return false;

        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
                if (!tts.audioCtx) tts.audioCtx = new Ctx();
                if (tts.audioCtx.state === "suspended" || tts.audioCtx.state === "interrupted") {
                    await Promise.race([
                        tts.audioCtx.resume().catch(() => {}),
                        new Promise((r) => setTimeout(r, 180))
                    ]);
                }
                if (tts.audioCtx.state === "running") {
                    const ab = base64ToArrayBuffer(b64);
                    if (ab && ab.byteLength > 44 && token === tts.speakToken) {
                        const decoded = await tts.audioCtx.decodeAudioData(ab.slice(0));
                        if (token !== tts.speakToken || state.muted) return true;
                        stopPlaybackOnly();
                        const src = tts.audioCtx.createBufferSource();
                        src.buffer = decoded;
                        src.connect(tts.audioCtx.destination);
                        tts.activeSource = src;
                        tts.isPlaying = true;
                        tts.playingKey = key;
                        tts.playingStartedAt = Date.now();
                        src.onended = () => {
                            if (tts.activeSource === src) {
                                tts.activeSource = null;
                                tts.isPlaying = false;
                                tts.playingKey = "";
                            }
                        };
                        src.start(0);
                        return true;
                    }
                }
            }
        } catch (_) {}

        let audio = null;
        try {
            audio = tts.sharedHtmlAudio || (typeof Audio !== "undefined" ? new Audio() : null);
            if (audio && token === tts.speakToken && !state.muted) {
                stopPlaybackOnly();
                audio.setAttribute("playsinline", "true");
                audio.src = `data:${audioMimeFromBase64(b64)};base64,${b64}`;
                tts.activeHtmlAudio = audio;
                tts.isPlaying = true;
                tts.playingKey = key;
                tts.playingStartedAt = Date.now();
                audio.onended = () => {
                    if (tts.activeHtmlAudio === audio) {
                        tts.activeHtmlAudio = null;
                        tts.isPlaying = false;
                        tts.playingKey = "";
                    }
                };
                audio.onerror = () => {
                    if (tts.activeHtmlAudio === audio) {
                        tts.activeHtmlAudio = null;
                        tts.isPlaying = false;
                        tts.playingKey = "";
                    }
                };
                await audio.play();
                return true;
            }
        } catch (_) {
            if (audio && tts.activeHtmlAudio === audio) {
                tts.activeHtmlAudio = null;
            }
            tts.isPlaying = false;
            tts.playingKey = "";
            return false;
        }
        return false;
    }

    function speakFallbackBrowser(text) {
        if (!("speechSynthesis" in window) || state.muted) return false;
        try {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance(text);
            const voices = window.speechSynthesis.getVoices() || [];
            const zhVoice = voices.find((v) => v.lang && /^zh[-_]CN/i.test(v.lang)) || voices.find((v) => v.lang && /^zh/i.test(v.lang));
            if (zhVoice) utt.voice = zhVoice;
            utt.lang = "zh-CN";
            utt.rate = 1.02;
            utt.pitch = 1.08;
            window.speechSynthesis.speak(utt);
            return true;
        } catch (_) {
            return false;
        }
    }

    async function speakAnnouncement(rawText, roleOverride, options = {}) {
        const text = String(rawText || "").trim();
        if (!text) return;
        const role = roleOverride || state.preferredRole || (state.versionData && state.versionData.ttsRole) || "magician";
        const source = options.source || "manual";
        const dedupeKey = String(options.dedupeKey || "").trim();
        const preloadedB64 = String(options.preloadedB64 || "");

        state.lastAnnouncement = text;
        state.lastAnnouncementRole = role;
        if (state.muted) return;

        const now = Date.now();
        const broadcastWindow =
            typeof window.__CHUAN_BROADCAST_DEDUPE_MS === "number" && window.__CHUAN_BROADCAST_DEDUPE_MS >= 0
                ? window.__CHUAN_BROADCAST_DEDUPE_MS
                : DEFAULT_BROADCAST_DEDUPE_MS;

        if (
            (source === "reply" || source === "version") &&
            broadcastWindow > 0 &&
            tts.lastAutoBroadcastSource &&
            tts.lastAutoBroadcastSource !== source &&
            (now - tts.lastAutoBroadcastAt) < broadcastWindow
        ) {
            return;
        }

        if (source !== "manual" && dedupeKey && tts.spokenKeys.has(dedupeKey)) {
            return;
        }

        const key = `${role}::${text}`;
        if (source === "manual") {
            if (tts.lastSpokenKey === key && (now - tts.lastSpokenAt) < 700) {
                return;
            }
        } else if (
            (tts.isPlaying && tts.playingKey === key) ||
            (tts.lastSpokenKey === key && (now - tts.lastSpokenAt) < 5000)
        ) {
            return;
        }

        state.pendingSpeech = null;
        if (dom.toastTapHint) dom.toastTapHint.classList.add("is-hidden");
        stopPlaybackOnly();
        tts.lastSpokenKey = key;
        tts.lastSpokenAt = now;

        if (source !== "manual" && dedupeKey) {
            if (tts.spokenKeys.size >= 100) {
                const oldestKey = tts.spokenKeys.values().next().value;
                if (oldestKey !== undefined) tts.spokenKeys.delete(oldestKey);
            }
            tts.spokenKeys.add(dedupeKey);
        }

        if (source === "version" || source === "reply") {
            tts.lastAutoBroadcastAt = now;
            tts.lastAutoBroadcastSource = source;
        }

        const token = ++tts.speakToken;
        const b64 = preloadedB64 || (await fetchNeuralMp3Base64(text, role));
        if (token !== tts.speakToken || state.muted) return;

        if (b64) {
            const played = await playBase64Audio(b64, token, key);
            if (!played && token === tts.speakToken && !state.muted) {
                if (source !== "manual" && dedupeKey) {
                    tts.spokenKeys.delete(dedupeKey);
                }
                state.pendingSpeech = { text, role, b64, source, dedupeKey };
                if (dom.toastTapHint) dom.toastTapHint.classList.remove("is-hidden");
            }
        } else if (token === tts.speakToken && !state.muted) {
            const played = speakFallbackBrowser(text);
            if (!played) {
                state.pendingSpeech = { text, role, b64: "", source, dedupeKey };
                if (dom.toastTapHint) dom.toastTapHint.classList.remove("is-hidden");
            }
        }
    }

    // ================= 2. 视图切换与画布热更新 =================
    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function getGameById(gameId) {
        const list = state.manifest.games || [];
        return list.find((g) => g.id === gameId) || list[0] || null;
    }

    function readGameHighScore(gameId) {
        try {
            const raw = window.localStorage.getItem(`chuan_game_save_v1::${gameId}`);
            if (!raw) return 0;
            const parsed = JSON.parse(raw);
            return Math.max(0, Math.floor(Number(parsed && parsed.highScore) || 0));
        } catch (_) {
            return 0;
        }
    }

    function buildCacheBustedEntry(entryPath) {
        const sep = entryPath.includes("?") ? "&" : "?";
        const v = encodeURIComponent(state.currentVersion || "1.0.0");
        const b = encodeURIComponent(String(state.currentBuild || 1));
        return `${entryPath}${sep}v=${v}&b=${b}&t=${Date.now()}`;
    }

    function disposeFrameResources(frameEl) {
        if (!frameEl) return;
        try {
            if (frameEl.contentWindow) {
                frameEl.contentWindow.postMessage({ type: "chuan:dispose" }, "*");
            }
        } catch (_) {}
    }

    function loadGameInFrame(entryPath, { seamless = false } = {}) {
        if (!entryPath) return;
        const targetUrl = buildCacheBustedEntry(entryPath);
        const oldFrame = dom.gameFrame;

        if (!seamless || !oldFrame || oldFrame.getAttribute("src") === "about:blank") {
            if (oldFrame && oldFrame.getAttribute("src") !== "about:blank") {
                disposeFrameResources(oldFrame);
            }
            oldFrame.src = targetUrl;
            return;
        }

        const nextFrame = document.createElement("iframe");
        nextFrame.className = "game-frame";
        nextFrame.title = "川川游戏画布";
        nextFrame.setAttribute("allow", "autoplay");
        nextFrame.style.opacity = "0";
        nextFrame.style.pointerEvents = "none";

        let swapped = false;
        const finishSwap = () => {
            if (swapped) return;
            swapped = true;
            nextFrame.id = "gameFrame";
            nextFrame.style.pointerEvents = "auto";
            nextFrame.style.opacity = "1";
            oldFrame.removeAttribute("id");
            oldFrame.style.opacity = "0";
            dom.gameFrame = nextFrame;

            disposeFrameResources(oldFrame);
            setTimeout(() => {
                try { oldFrame.src = "about:blank"; } catch (_) {}
                oldFrame.remove();
            }, 250);
        };

        nextFrame.addEventListener("load", finishSwap, { once: true });
        setTimeout(finishSwap, 4000);

        dom.stageContainer.appendChild(nextFrame);
        nextFrame.src = targetUrl;
    }

    function syncTopBarAndViews() {
        const inPlay = state.view === "play";
        if (dom.studioApp) dom.studioApp.setAttribute("data-view", state.view);

        dom.gameMenuView.classList.toggle("is-hidden", inPlay);
        dom.stageContainer.classList.toggle("is-hidden", !inPlay);
        dom.backToMenuBtn.classList.toggle("is-hidden", !inPlay);
        dom.reloadBtn.classList.toggle("is-hidden", !inPlay);

        const game = getGameById(state.activeGameId);
        if (inPlay && game) {
            dom.activeGameSubtitle.textContent = `${game.icon || "🎮"} ${game.title}`;
            dom.activeGameSubtitle.classList.remove("is-hidden");
        } else {
            dom.activeGameSubtitle.textContent = "";
            dom.activeGameSubtitle.classList.add("is-hidden");
        }

        const ver = state.currentVersion || "1.1.1";
        dom.versionLabel.textContent = ver.startsWith("v") ? ver : `v${ver}`;

        if (inPlay && state.pinnedSnapshot) {
            dom.rollbackBanner.classList.remove("is-hidden");
            dom.rollbackBannerText.textContent = `🕰️ 时光机：正在试玩 ${state.pinnedSnapshot.label || state.pinnedSnapshot.version}`;
        } else {
            dom.rollbackBanner.classList.add("is-hidden");
        }
    }

    function openGame(gameId, { seamless = false } = {}) {
        const game = getGameById(gameId);
        if (!game) return;
        state.activeGameId = game.id;
        state.view = "play";
        state.pinnedSnapshot = null;
        if (state.freshGameId === game.id) state.freshGameId = "";
        syncTopBarAndViews();
        loadGameInFrame(game.entry, { seamless });
        renderHistoryDrawer();
        if (window.ChuanMailbox && typeof window.ChuanMailbox.getGuardEnabled === "function" && window.ChuanMailbox.getGuardEnabled()) {
            window.ChuanMailbox.reportPresence(true);
        }
    }

    function goToMenu() {
        state.view = "shelf";
        state.pinnedSnapshot = null;
        syncTopBarAndViews();
        try {
            if (dom.gameFrame) {
                disposeFrameResources(dom.gameFrame);
                dom.gameFrame.src = "about:blank";
            }
        } catch (_) {}
        renderCategoryBar();
        renderGameMenu();
        renderHistoryDrawer();
        if (window.ChuanMailbox && typeof window.ChuanMailbox.getGuardEnabled === "function" && window.ChuanMailbox.getGuardEnabled()) {
            window.ChuanMailbox.reportPresence(true);
        }
    }

    function previewSnapshot(gameId, snap) {
        if (!snap || !snap.entry) return;
        state.activeGameId = gameId;
        state.view = "play";
        state.pinnedSnapshot = { gameId, ...snap };
        syncTopBarAndViews();
        loadGameInFrame(snap.entry, { seamless: true });
        closeDrawers();
        renderHistoryDrawer();
    }

    function exitSnapshotPreview() {
        const game = getGameById(state.activeGameId);
        state.pinnedSnapshot = null;
        state.view = "play";
        syncTopBarAndViews();
        if (game) {
            loadGameInFrame(game.entry, { seamless: true });
        }
        renderHistoryDrawer();
    }

    function showUpdateToast(version, announcementText, targetGameId = "") {
        state.toastMode = "update";
        state.toastTargetGameId = targetGameId || state.activeGameId;
        dom.updateToastBadge.textContent = `✨ 新版本 v${version} 已热更新！`;
        dom.updateToastMsg.textContent = announcementText || "魔法工坊刚刚更新完毕，快来试玩看看吧！";
        dom.toastPlayNowBtn.textContent = "马上试玩 👉";
        dom.toastPlayNowBtn.classList.toggle("is-hidden", state.view === "play");
        dom.updateToast.classList.remove("is-hidden");
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => {
            dom.updateToast.classList.add("is-hidden");
        }, 12000);
    }

    function showReplyNotice(title, text) {
        state.toastMode = "reply";
        dom.updateToastBadge.textContent = title || "🎉 愿望已实现！";
        dom.updateToastMsg.textContent = text || "魔法师给你发来新回信啦，点开传声屋看看吧！";
        dom.toastPlayNowBtn.textContent = "打开传声屋 🪄";
        dom.toastPlayNowBtn.classList.remove("is-hidden");
        dom.updateToast.classList.remove("is-hidden");
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => {
            dom.updateToast.classList.add("is-hidden");
        }, 14000);
    }

    // ================= 3. 游戏大厅分类菜单 & 时光机渲染 =================
    function getCategoriesList() {
        const cats = Array.isArray(state.manifest.categories) && state.manifest.categories.length > 0
            ? state.manifest.categories
            : [
                { id: "all", label: "全部游戏", icon: "🌟" },
                { id: "adventure", label: "冒险闯关", icon: "🧭" },
                { id: "shooter", label: "动作射击", icon: "🎯" },
                { id: "puzzle", label: "益智解谜", icon: "🧩" },
                { id: "creative", label: "竞速奇趣", icon: "🏎️" }
            ];
        return cats;
    }

    function renderCategoryBar() {
        if (!dom.categoryMenuBar) return;
        const games = state.manifest.games || [];
        const cats = getCategoriesList();
        dom.categoryMenuBar.innerHTML = "";

        cats.forEach((cat) => {
            const count = cat.id === "all"
                ? games.length
                : games.filter((g) => g.category === cat.id).length;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `category-tab${state.activeCategory === cat.id ? " is-active" : ""}`;
            btn.setAttribute("data-category", cat.id);
            btn.innerHTML = `<span>${escapeHtml(cat.icon || "🎮")}</span><span>${escapeHtml(cat.label)}</span><span class="category-tab-count">${count}</span>`;
            btn.addEventListener("click", () => {
                unlockAudio();
                state.activeCategory = cat.id;
                renderCategoryBar();
                renderGameMenu();
            });
            dom.categoryMenuBar.appendChild(btn);
        });
    }

    function renderGameMenu() {
        if (!dom.gameMenuGrid) return;
        const allGames = state.manifest.games || [];
        if (dom.menuCountBadge) {
            dom.menuCountBadge.textContent = `🎮 共 ${allGames.length} 款专属游戏`;
        }

        const filtered = state.activeCategory === "all"
            ? allGames
            : allGames.filter((g) => g.category === state.activeCategory);

        dom.gameMenuGrid.innerHTML = "";

        if (filtered.length === 0) {
            const catObj = getCategoriesList().find((c) => c.id === state.activeCategory);
            const catLabel = (catObj && catObj.label) || "这个分类";
            const emptyBox = document.createElement("div");
            emptyBox.className = "empty-category-card";
            emptyBox.innerHTML = `
                <h3>${escapeHtml((catObj && catObj.icon) || "✨")} 「${escapeHtml(catLabel)}」分类还在准备中哟！</h3>
                <p>川川想要什么样的${escapeHtml(catLabel)}游戏？直接告诉魔法师姐姐，马上就能帮你做进这个分类里！</p>
                <button type="button" class="hero-mailbox-btn">🎙️ 跟魔法师定制${escapeHtml(catLabel)}游戏</button>
            `;
            emptyBox.querySelector("button").addEventListener("click", () => {
                unlockAudio();
                if (window.ChuanMailbox) {
                    window.ChuanMailbox.open(`魔法师姐姐，我想做一个好玩的${catLabel}新游戏：`);
                }
            });
            dom.gameMenuGrid.appendChild(emptyBox);
            return;
        }

        filtered.forEach((game) => {
            const highScore = readGameHighScore(game.id);
            const isFresh = state.freshGameId && state.freshGameId === game.id;
            const coverUrl = game.cover
                ? (game.cover.startsWith("/") ? game.cover : `/${game.cover}`)
                : "/apple-touch-icon.png";
            const tagsHtml = (game.tags || []).slice(0, 3).map((t) => `<span class="cartridge-tag">${escapeHtml(t)}</span>`).join("");

            const card = document.createElement("article");
            card.className = `game-menu-card${isFresh ? " is-fresh" : ""}`;
            card.setAttribute("data-game-id", game.id);
            card.setAttribute("tabindex", "0");
            card.setAttribute("role", "button");
            card.setAttribute("aria-label", `开始游玩 ${game.title}`);
            card.innerHTML = `
                ${isFresh ? '<div class="fresh-ribbon">✨ 刚刚上新</div>' : ""}
                <div class="game-cover-wrap">
                    <img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(game.title || game.id)}" class="game-cover-img" />
                </div>
                <div class="game-card-body">
                    <h2 class="game-card-title">${escapeHtml(game.icon || "🎮")} ${escapeHtml(game.title || game.id)}</h2>
                    <p class="game-card-sub">${escapeHtml(game.subtitle || "")}</p>
                    <div class="game-card-meta">
                        <span class="score-pill">🏆 最高分: ${highScore}</span>
                        <span class="cat-pill">${escapeHtml(game.categoryLabel || "精品游戏")}</span>
                    </div>
                    <div class="game-card-tags">${tagsHtml}</div>
                    <div class="game-play-cta">▶ 开始游玩</div>
                </div>
            `;
            const launch = () => {
                unlockAudio();
                openGame(game.id, { seamless: false });
            };
            card.addEventListener("click", launch);
            card.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    launch();
                }
            });
            dom.gameMenuGrid.appendChild(card);
        });

        const magicCard = document.createElement("button");
        magicCard.type = "button";
        magicCard.id = "menuOpenMailboxBtn";
        magicCard.className = "game-magic-card";
        magicCard.innerHTML = `
            <img src="/shared/assets/magician_avatar.webp" alt="魔法师大姐姐" class="magic-card-avatar" />
            <h3>🪄 想要更多新游戏吗？</h3>
            <p>点这里用语音说出你的奇思妙想，做好的新游戏绝不覆盖旧游戏，都会摆在菜单里哦！</p>
            <span class="magic-card-cta">🎙️ 跟魔法师聊新点子</span>
        `;
        magicCard.addEventListener("click", () => {
            unlockAudio();
            if (window.ChuanMailbox) {
                window.ChuanMailbox.open();
            }
        });
        dom.gameMenuGrid.appendChild(magicCard);
    }

    function renderHistoryDrawer() {
        const activeRole = state.preferredRole || (state.versionData && state.versionData.ttsRole) || "magician";
        dom.voiceRolePicker.querySelectorAll(".role-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-role") === activeRole);
        });

        const game = getGameById(state.activeGameId);
        const versions = (game && Array.isArray(game.versions)) ? game.versions : [];
        dom.snapshotList.innerHTML = "";

        if (!versions.length) {
            dom.snapshotList.innerHTML = `<div class="item-note">当前游戏还没有保存历史快照哦～</div>`;
        } else {
            versions.forEach((snap) => {
                const isPinnedThis = state.pinnedSnapshot && state.pinnedSnapshot.version === snap.version && state.pinnedSnapshot.gameId === game.id;
                const row = document.createElement("div");
                row.className = "snapshot-item";
                row.innerHTML = `
                    <div class="item-main">
                        <div class="item-title">${escapeHtml(snap.label || `v${snap.version}`)}</div>
                        <div class="item-note">${escapeHtml(snap.note || "")}</div>
                    </div>
                    <button type="button" class="item-action-btn${isPinnedThis ? " is-current" : ""}">
                        ${isPinnedThis ? "🚀 回到最新版" : "⏪ 试玩此版本"}
                    </button>
                `;
                row.querySelector("button").addEventListener("click", () => {
                    unlockAudio();
                    if (isPinnedThis) {
                        exitSnapshotPreview();
                        closeDrawers();
                    } else {
                        previewSnapshot(game.id, snap);
                    }
                });
                dom.snapshotList.appendChild(row);
            });
        }

        const history = (state.versionData && Array.isArray(state.versionData.history)) ? state.versionData.history : [];
        dom.historyList.innerHTML = "";
        if (!history.length) {
            dom.historyList.innerHTML = `<div class="item-note">暂无更新记录</div>`;
        } else {
            history.slice(0, 12).forEach((entry) => {
                const row = document.createElement("div");
                row.className = "history-item";
                const textToSpeak = entry.announcement || entry.summary || "";
                row.innerHTML = `
                    <div class="item-main">
                        <div class="item-title">v${escapeHtml(entry.version || "1.0.0")} · ${escapeHtml(entry.summary || "更新")}</div>
                        <div class="item-note">${escapeHtml(textToSpeak)}</div>
                    </div>
                    <button type="button" class="item-action-btn">🔊 听播报</button>
                `;
                row.querySelector("button").addEventListener("click", () => {
                    unlockAudio({ consumePending: false });
                    speakAnnouncement(textToSpeak, undefined, { source: "manual" });
                });
                dom.historyList.appendChild(row);
            });
        }
    }

    function postGamePause(paused) {
        try {
            if (dom.gameFrame && dom.gameFrame.contentWindow) {
                dom.gameFrame.contentWindow.postMessage({ type: "chuan:pause", paused: Boolean(paused) }, "*");
            }
        } catch (_) {}
    }

    function openDrawer(drawerEl) {
        dom.drawerBackdrop.classList.remove("is-hidden");
        dom.historyDrawer.classList.add("is-hidden");
        const mailboxEl = document.getElementById("mailboxDrawer");
        if (mailboxEl) mailboxEl.classList.add("is-hidden");
        drawerEl.classList.remove("is-hidden");
        postGamePause(true);
    }

    function closeDrawers() {
        dom.drawerBackdrop.classList.add("is-hidden");
        dom.historyDrawer.classList.add("is-hidden");
        const mailboxEl = document.getElementById("mailboxDrawer");
        if (mailboxEl) mailboxEl.classList.add("is-hidden");
        postGamePause(false);
    }

    // ================= 4. 每 3 秒后台静默轮询 version.json =================
    async function fetchJsonNoStore(url) {
        const sep = url.includes("?") ? "&" : "?";
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
        try {
            const res = await fetch(`${url}${sep}t=${Date.now()}`, {
                cache: "no-store",
                signal: ctrl ? ctrl.signal : undefined
            });
            if (!res.ok) throw new Error(`http_${res.status}`);
            return res.json();
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    async function pollVersionOnce() {
        if (state.isPollingVersion) return;
        state.isPollingVersion = true;
        try {
            const nextVer = await fetchJsonNoStore("/version.json");
            if (!nextVer || typeof nextVer !== "object") return;

            const nextBuildNum = Number(nextVer.build || 1);
            const nextVersionStr = String(nextVer.version || "1.1.1");
            const isChanged =
                state.currentBuild !== null &&
                (nextBuildNum !== state.currentBuild || nextVersionStr !== state.currentVersion);

            if (isChanged) {
                const isSilent = nextVer.silent === true || !String(nextVer.announcement || "").trim();
                state.currentVersion = nextVersionStr;
                state.currentBuild = nextBuildNum;
                state.versionData = nextVer;
                state.pinnedSnapshot = null;

                try {
                    const freshManifest = await fetchJsonNoStore("/games/manifest.json");
                    if (freshManifest && Array.isArray(freshManifest.games)) {
                        state.manifest = freshManifest;
                    }
                } catch (_) {}

                const targetGameId = nextVer.activeGameId || state.activeGameId || state.manifest.defaultGameId;
                const targetGame = getGameById(targetGameId);
                if (!isSilent) {
                    state.freshGameId = targetGameId;
                    if (targetGame) {
                        state.activeGameId = targetGame.id;
                        syncTopBarAndViews();
                        if (state.view === "play") {
                            loadGameInFrame(targetGame.entry, { seamless: true });
                        }
                    }
                } else {
                    syncTopBarAndViews();
                }

                renderCategoryBar();
                renderGameMenu();
                renderHistoryDrawer();

                if (!isSilent && !state.announcedBuilds.has(nextBuildNum)) {
                    state.announcedBuilds.add(nextBuildNum);
                    const msg = nextVer.announcement || "魔法工坊刚刚更新完毕，快来玩吧！";
                    showUpdateToast(state.currentVersion, msg, targetGameId);
                    speakAnnouncement(msg, state.preferredRole || nextVer.ttsRole || "magician", {
                        source: "version",
                        dedupeKey: `build:${nextBuildNum}`
                    });
                }
            }
        } catch (_) {}
        finally {
            state.isPollingVersion = false;
        }
    }

    function scheduleNextPoll() {
        if (state.pollTimer) {
            clearTimeout(state.pollTimer);
            state.pollTimer = null;
        }
        if (!state.guardEnabled) return;
        const interval = Math.max(400, Number(window.__CHUAN_POLL_INTERVAL_MS) || DEFAULT_POLL_MS);
        state.pollTimer = setTimeout(async () => {
            if (state.guardEnabled && document.visibilityState !== "hidden") {
                await pollVersionOnce();
            }
            if (state.guardEnabled) {
                scheduleNextPoll();
            }
        }, interval);
    }

    function setGuardEnabled(enabled, { deferPoll = false } = {}) {
        state.guardEnabled = Boolean(enabled);
        if (dom.versionBtn) {
            dom.versionBtn.classList.toggle("is-idle", !state.guardEnabled);
        }
        if (state.pollTimer) {
            clearTimeout(state.pollTimer);
            state.pollTimer = null;
        }
        if (state.guardEnabled) {
            if (!deferPoll) {
                pollVersionOnce();
            }
            scheduleNextPoll();
        }
    }

    // ================= 5. 初始化与事件绑定 =================
    function syncMuteUi() {
        dom.voiceToggleBtn.textContent = state.muted ? "🔇" : "🔊";
        dom.voiceToggleBtn.classList.toggle("is-muted", state.muted);
        if (state.muted) stopSpeech();
        try {
            if (dom.gameFrame && dom.gameFrame.contentWindow) {
                dom.gameFrame.contentWindow.postMessage({ type: "chuan:mute", muted: state.muted }, "*");
            }
        } catch (_) {}
    }

    function bindEvents() {
        const gestureUnlock = (e) => {
            const target = e && e.target;
            const onSpeakControl = Boolean(
                target &&
                typeof target.closest === "function" &&
                target.closest(".mm-speak-btn, #replayVoiceBtn, #mailboxSendBtn, #mailboxMicBtn, .role-chip, .item-action-btn")
            );
            unlockAudio({ consumePending: !onSpeakControl });
        };
        window.addEventListener("pointerdown", gestureUnlock, { capture: true, passive: true });
        window.addEventListener("touchstart", gestureUnlock, { capture: true, passive: true });
        window.addEventListener("keydown", gestureUnlock, { capture: true, passive: true });

        dom.backToMenuBtn.addEventListener("click", () => {
            unlockAudio();
            goToMenu();
        });

        if (dom.heroMailboxBtn) {
            dom.heroMailboxBtn.addEventListener("click", () => {
                unlockAudio();
                if (window.ChuanMailbox) window.ChuanMailbox.open();
            });
        }

        dom.versionBtn.addEventListener("click", () => {
            renderHistoryDrawer();
            openDrawer(dom.historyDrawer);
        });
        dom.closeHistoryBtn.addEventListener("click", closeDrawers);
        dom.drawerBackdrop.addEventListener("click", closeDrawers);

        dom.voiceToggleBtn.addEventListener("click", () => {
            state.muted = !state.muted;
            try { window.localStorage.setItem(MUTE_STORAGE_KEY, state.muted ? "1" : "0"); } catch (_) {}
            syncMuteUi();
            if (!state.muted) unlockAudio();
        });

        dom.reloadBtn.addEventListener("click", () => {
            unlockAudio();
            if (state.view !== "play") return;
            const entry = state.pinnedSnapshot
                ? state.pinnedSnapshot.entry
                : (getGameById(state.activeGameId) || {}).entry;
            if (entry) loadGameInFrame(entry, { seamless: true });
        });

        dom.exitRollbackBtn.addEventListener("click", () => {
            unlockAudio();
            exitSnapshotPreview();
        });

        dom.toastPlayNowBtn.addEventListener("click", () => {
            unlockAudio();
            dom.updateToast.classList.add("is-hidden");
            if (state.toastMode === "reply") {
                if (window.ChuanMailbox && typeof window.ChuanMailbox.open === "function") {
                    window.ChuanMailbox.open();
                }
                return;
            }
            openGame(state.toastTargetGameId || state.activeGameId, { seamless: false });
        });

        dom.replayVoiceBtn.addEventListener("click", () => {
            unlockAudio({ consumePending: false });
            if (state.lastAnnouncement) {
                speakAnnouncement(state.lastAnnouncement, state.lastAnnouncementRole, { source: "manual" });
            }
        });

        dom.dismissToastBtn.addEventListener("click", () => {
            dom.updateToast.classList.add("is-hidden");
        });

        dom.voiceRolePicker.querySelectorAll(".role-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                unlockAudio({ consumePending: false });
                const role = btn.getAttribute("data-role") || "magician";
                state.preferredRole = role;
                try { window.localStorage.setItem(ROLE_STORAGE_KEY, role); } catch (_) {}
                renderHistoryDrawer();
                speakAnnouncement("你好呀川川！我是你的专属游戏语音小助手，准备出发啦！", role, { source: "manual" });
            });
        });

        function updateMenuCardScore(gameId, explicitHighScore) {
            if (!dom.gameMenuGrid || !gameId) return;
            const cleanId = String(gameId).replace(/["\\]/g, "");
            const pill = dom.gameMenuGrid.querySelector(`.game-menu-card[data-game-id="${cleanId}"] .score-pill`);
            if (!pill) return;
            const localBest = readGameHighScore(cleanId);
            const best = typeof explicitHighScore === "number" && Number.isFinite(explicitHighScore)
                ? Math.max(localBest, Math.floor(explicitHighScore))
                : localBest;
            pill.textContent = `🏆 最高分: ${best}`;
        }

        window.addEventListener("message", (event) => {
            const data = event && event.data;
            if (!data || typeof data !== "object") return;
            if (data.type === "chuan:score-update") {
                updateMenuCardScore(data.gameId, data.highScore);
            } else if (data.type === "chuan:ready") {
                syncMuteUi();
            }
        });

        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible" && state.guardEnabled) {
                pollVersionOnce();
            }
        });
    }

    async function bootstrap() {
        try {
            state.preferredRole = window.localStorage.getItem(ROLE_STORAGE_KEY) || "";
            state.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
        } catch (_) {}

        bindEvents();
        syncMuteUi();

        const [manifestRes, versionRes] = await Promise.allSettled([
            fetchJsonNoStore("/games/manifest.json"),
            fetchJsonNoStore("/version.json")
        ]);

        if (manifestRes.status === "fulfilled" && manifestRes.value) {
            state.manifest = manifestRes.value;
        }
        if (versionRes.status === "fulfilled" && versionRes.value) {
            state.versionData = versionRes.value;
            state.currentVersion = String(versionRes.value.version || "1.1.1");
            state.currentBuild = Number(versionRes.value.build || 1);
            state.lastAnnouncement = versionRes.value.announcement || "";
            state.lastAnnouncementRole = versionRes.value.ttsRole || "magician";
        } else {
            state.currentVersion = "1.1.1";
            state.currentBuild = 1;
        }

        const initialGameId =
            (state.versionData && state.versionData.activeGameId) ||
            state.manifest.defaultGameId ||
            ((state.manifest.games && state.manifest.games[0] && state.manifest.games[0].id) || "");
        state.activeGameId = initialGameId;

        const playParam = new URLSearchParams(window.location.search).get("play");
        if (playParam) {
            openGame(playParam, { seamless: false });
        } else {
            state.view = "shelf";
            syncTopBarAndViews();
            renderCategoryBar();
            renderGameMenu();
            renderHistoryDrawer();
        }
        const guardFromMailbox =
            window.ChuanMailbox &&
            typeof window.ChuanMailbox.getGuardEnabled === "function" &&
            window.ChuanMailbox.getGuardEnabled();
        setGuardEnabled(Boolean(guardFromMailbox || state.guardEnabled));
    }

    window.ChuanStudio = {
        unlockAudio,
        speak: speakAnnouncement,
        stopSpeech,
        showReplyNotice,
        async playAudioBase64(b64) {
            if (!b64 || state.muted) return false;
            stopPlaybackOnly();
            const token = ++tts.speakToken;
            return playBase64Audio(b64, token, "");
        },
        openDrawer,
        closeDrawers,
        openGame,
        goToMenu,
        setGuardEnabled,
        getActiveGame: () => getGameById(state.activeGameId),
        getMuted: () => state.muted,
        pollNow: pollVersionOnce,
        getState: () => ({
            view: state.view,
            version: state.currentVersion,
            build: state.currentBuild,
            activeGameId: state.activeGameId,
            activeCategory: state.activeCategory,
            pinnedSnapshot: state.pinnedSnapshot,
            guardEnabled: state.guardEnabled
        })
    };

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("/sw.js").catch(() => {});
        });
    }

    bootstrap();
})();
