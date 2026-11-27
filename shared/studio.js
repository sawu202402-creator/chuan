/**
 * shared/studio.js - 《🐸 川川游戏造梦工坊》前端核心控制器
 * 职责：
 * 1. 每 3 秒后台静默轮询 version.json，发现更新后双缓冲无感热刷新右侧游戏画布；
 * 2. 通过 /api/tts 实时神经网络真人语音播报更新内容（针对 iPadOS Safari 手势解锁与音频缓存深度优化，离线降级浏览器语音）；
 * 3. 多游戏卡带架（games/manifest.json）切换与高分显示；
 * 4. 版本时光机（快照试玩与回到最新版）。
 */
(function () {
    "use strict";

    const DEFAULT_POLL_MS = 3000;
    const ROLE_STORAGE_KEY = "chuan_studio_voice_role_v1";
    const MUTE_STORAGE_KEY = "chuan_studio_muted_v1";

    const dom = {
        shelfToggleBtn: document.getElementById("shelfToggleBtn"),
        activeGameIcon: document.getElementById("activeGameIcon"),
        activeGameTitle: document.getElementById("activeGameTitle"),
        versionBtn: document.getElementById("versionBtn"),
        versionLabel: document.getElementById("versionLabel"),
        voiceToggleBtn: document.getElementById("voiceToggleBtn"),
        reloadBtn: document.getElementById("reloadBtn"),
        rollbackBanner: document.getElementById("rollbackBanner"),
        rollbackBannerText: document.getElementById("rollbackBannerText"),
        exitRollbackBtn: document.getElementById("exitRollbackBtn"),
        stageContainer: document.getElementById("stageContainer"),
        gameFrame: document.getElementById("gameFrame"),
        updateToast: document.getElementById("updateToast"),
        updateToastBadge: document.getElementById("updateToastBadge"),
        updateToastMsg: document.getElementById("updateToastMsg"),
        replayVoiceBtn: document.getElementById("replayVoiceBtn"),
        toastTapHint: document.getElementById("toastTapHint"),
        dismissToastBtn: document.getElementById("dismissToastBtn"),
        drawerBackdrop: document.getElementById("drawerBackdrop"),
        shelfDrawer: document.getElementById("shelfDrawer"),
        closeShelfBtn: document.getElementById("closeShelfBtn"),
        cartridgeGrid: document.getElementById("cartridgeGrid"),
        historyDrawer: document.getElementById("historyDrawer"),
        closeHistoryBtn: document.getElementById("closeHistoryBtn"),
        voiceRolePicker: document.getElementById("voiceRolePicker"),
        snapshotList: document.getElementById("snapshotList"),
        historyList: document.getElementById("historyList")
    };

    const state = {
        manifest: { studioTitle: "川川游戏造梦工坊", defaultGameId: "frog-star-blaster", games: [] },
        versionData: null,
        currentVersion: "",
        currentBuild: null,
        activeGameId: "",
        pinnedSnapshot: null, // { gameId, version, label, entry }
        muted: false,
        preferredRole: "",
        lastAnnouncement: "",
        lastAnnouncementRole: "magician",
        pendingSpeech: null,
        toastTimer: null,
        pollTimer: null
    };

    // ================= 1. 真人神经网络语音引擎 (iPadOS Safari 深度兼容) =================
    const tts = {
        audioCtx: null,
        sharedHtmlAudio: null,
        sharedUnlocked: false,
        activeSource: null,
        activeHtmlAudio: null,
        cache: new Map(),
        inflight: new Map(),
        speakToken: 0,
        cloudUnavailable: false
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

    function unlockAudio() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
                if (!tts.audioCtx) tts.audioCtx = new Ctx();
                if (tts.audioCtx.state === "suspended") {
                    tts.audioCtx.resume().catch(() => {});
                }
                const buf = tts.audioCtx.createBuffer(1, 1, 22050);
                const src = tts.audioCtx.createBufferSource();
                src.buffer = buf;
                src.connect(tts.audioCtx.destination);
                src.start(0);
            }
        } catch (_) {}

        try {
            if (!tts.sharedUnlocked && typeof Audio !== "undefined") {
                if (!tts.sharedHtmlAudio) {
                    tts.sharedHtmlAudio = new Audio();
                    tts.sharedHtmlAudio.preload = "auto";
                    tts.sharedHtmlAudio.setAttribute("playsinline", "true");
                }
                if (!tts.activeHtmlAudio) {
                    tts.sharedHtmlAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
                    const p = tts.sharedHtmlAudio.play();
                    if (p && typeof p.then === "function") {
                        p.then(() => {
                            tts.sharedUnlocked = true;
                            if (!tts.activeHtmlAudio) {
                                try { tts.sharedHtmlAudio.pause(); } catch (_) {}
                            }
                        }).catch(() => {});
                    }
                }
            }
        } catch (_) {}

        if (state.pendingSpeech && !state.muted) {
            const pending = state.pendingSpeech;
            state.pendingSpeech = null;
            if (dom.toastTapHint) dom.toastTapHint.classList.add("is-hidden");
            speakAnnouncement(pending.text, pending.role);
        }
    }

    function stopSpeech() {
        tts.speakToken++;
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
    }

    async function fetchNeuralMp3Base64(text, role) {
        if (!text || tts.cloudUnavailable) return "";
        const key = `${role}::${text}`;
        if (tts.cache.has(key)) return tts.cache.get(key);
        if (tts.inflight.has(key)) return tts.inflight.get(key);

        const promise = (async () => {
            try {
                const res = await fetch("/api/tts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ text, role })
                });
                if (res.status === 404 || res.status === 405) {
                    tts.cloudUnavailable = true;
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

    async function playBase64Audio(b64, token) {
        if (!b64 || token !== tts.speakToken || state.muted) return false;

        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
                if (!tts.audioCtx) tts.audioCtx = new Ctx();
                if (tts.audioCtx.state === "suspended") {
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
                        stopSpeech();
                        const src = tts.audioCtx.createBufferSource();
                        src.buffer = decoded;
                        src.connect(tts.audioCtx.destination);
                        tts.activeSource = src;
                        src.onended = () => {
                            if (tts.activeSource === src) tts.activeSource = null;
                        };
                        src.start(0);
                        return true;
                    }
                }
            }
        } catch (_) {}

        try {
            const audio = tts.sharedHtmlAudio || (typeof Audio !== "undefined" ? new Audio() : null);
            if (audio && token === tts.speakToken && !state.muted) {
                audio.setAttribute("playsinline", "true");
                audio.src = `data:${audioMimeFromBase64(b64)};base64,${b64}`;
                tts.activeHtmlAudio = audio;
                audio.onended = () => {
                    if (tts.activeHtmlAudio === audio) tts.activeHtmlAudio = null;
                };
                audio.onerror = () => {
                    if (tts.activeHtmlAudio === audio) tts.activeHtmlAudio = null;
                };
                await audio.play();
                return true;
            }
        } catch (_) {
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

    async function speakAnnouncement(rawText, roleOverride) {
        const text = String(rawText || "").trim();
        if (!text) return;
        const role = roleOverride || state.preferredRole || (state.versionData && state.versionData.ttsRole) || "magician";
        state.lastAnnouncement = text;
        state.lastAnnouncementRole = role;
        if (state.muted) return;

        const token = ++tts.speakToken;
        const b64 = await fetchNeuralMp3Base64(text, role);
        if (token !== tts.speakToken || state.muted) return;

        let played = false;
        if (b64) {
            played = await playBase64Audio(b64, token);
        }
        if (!played && token === tts.speakToken && !state.muted) {
            played = speakFallbackBrowser(text);
            if (!played) {
                state.pendingSpeech = { text, role };
                if (dom.toastTapHint) dom.toastTapHint.classList.remove("is-hidden");
            }
        }
    }

    // ================= 2. 辅助工具与游戏画布热更新 =================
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

    function loadGameInFrame(entryPath, { seamless = false } = {}) {
        if (!entryPath) return;
        const targetUrl = buildCacheBustedEntry(entryPath);
        const oldFrame = dom.gameFrame;

        if (!seamless || !oldFrame || oldFrame.getAttribute("src") === "about:blank") {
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

            setTimeout(() => {
                try { oldFrame.src = "about:blank"; } catch (_) {}
                oldFrame.remove();
            }, 250);
        };

        nextFrame.addEventListener("load", finishSwap, { once: true });
        setTimeout(finishSwap, 4000);

        dom.stageContainer.insertBefore(nextFrame, dom.updateToast);
        nextFrame.src = targetUrl;
    }

    function syncTopBarAndBanner() {
        const game = getGameById(state.activeGameId);
        if (game) {
            dom.activeGameIcon.textContent = game.icon || "🎮";
            dom.activeGameTitle.textContent = game.title || game.id;
        }
        const ver = state.currentVersion || "1.0.0";
        dom.versionLabel.textContent = ver.startsWith("v") ? ver : `v${ver}`;

        if (state.pinnedSnapshot) {
            dom.rollbackBanner.classList.remove("is-hidden");
            dom.rollbackBannerText.textContent = `🕰️ 时光机：正在试玩 ${state.pinnedSnapshot.label || state.pinnedSnapshot.version}`;
        } else {
            dom.rollbackBanner.classList.add("is-hidden");
        }
    }

    function selectGame(gameId, { seamless = false } = {}) {
        const game = getGameById(gameId);
        if (!game) return;
        state.activeGameId = game.id;
        state.pinnedSnapshot = null;
        syncTopBarAndBanner();
        loadGameInFrame(game.entry, { seamless });
        renderCartridgeShelf();
        renderHistoryDrawer();
    }

    function previewSnapshot(gameId, snap) {
        if (!snap || !snap.entry) return;
        state.activeGameId = gameId;
        state.pinnedSnapshot = { gameId, ...snap };
        syncTopBarAndBanner();
        loadGameInFrame(snap.entry, { seamless: true });
        closeDrawers();
        renderHistoryDrawer();
    }

    function exitSnapshotPreview() {
        const game = getGameById(state.activeGameId);
        state.pinnedSnapshot = null;
        syncTopBarAndBanner();
        if (game) {
            loadGameInFrame(game.entry, { seamless: true });
        }
        renderHistoryDrawer();
    }

    function showUpdateToast(version, announcementText) {
        dom.updateToastBadge.textContent = `✨ 新版本 v${version} 已热更新！`;
        dom.updateToastMsg.textContent = announcementText || "游戏刚刚变身升级啦，快试玩看看吧！";
        dom.updateToast.classList.remove("is-hidden");
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => {
            dom.updateToast.classList.add("is-hidden");
        }, 12000);
    }

    // ================= 3. 多游戏卡带架 & 时光机渲染 =================
    function renderCartridgeShelf() {
        const games = state.manifest.games || [];
        dom.cartridgeGrid.innerHTML = "";

        games.forEach((game) => {
            const isActive = game.id === state.activeGameId && !state.pinnedSnapshot;
            const highScore = readGameHighScore(game.id);
            const card = document.createElement("button");
            card.type = "button";
            card.className = `cartridge-card${isActive ? " is-active" : ""}`;
            card.setAttribute("data-game-id", game.id);
            card.style.borderColor = isActive ? (game.accent || "#4ade80") : "";

            const coverUrl = game.cover
                ? (game.cover.startsWith("/") ? game.cover : `/${game.cover}`)
                : "";
            const coverHtml = coverUrl
                ? `<img class="cartridge-cover" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(game.title || game.id)}" />`
                : "";
            const tagsHtml = (game.tags || []).slice(0, 3).map((t) => `<span class="cartridge-tag">${escapeHtml(t)}</span>`).join("");
            card.innerHTML = `
                ${coverHtml}
                <div class="cartridge-top">
                    <span class="cartridge-icon">${escapeHtml(game.icon || "🎮")}</span>
                    <span class="cartridge-badge">${isActive ? "正在游玩" : `v${escapeHtml(game.activeVersion || "1.0.0")}`}</span>
                </div>
                <h3 class="cartridge-title">${escapeHtml(game.title || game.id)}</h3>
                <p class="cartridge-sub">${escapeHtml(game.subtitle || "")}</p>
                <div class="cartridge-tags">${tagsHtml}</div>
                <div class="cartridge-meta">
                    <span>🏆 最高分: ${highScore}</span>
                    <span>▶ 切换</span>
                </div>
            `;
            card.addEventListener("click", () => {
                unlockAudio();
                selectGame(game.id, { seamless: true });
                closeDrawers();
            });
            dom.cartridgeGrid.appendChild(card);
        });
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
                    unlockAudio();
                    speakAnnouncement(textToSpeak);
                });
                dom.historyList.appendChild(row);
            });
        }
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function openDrawer(drawerEl) {
        closeDrawers();
        dom.drawerBackdrop.classList.remove("is-hidden");
        drawerEl.classList.remove("is-hidden");
    }

    function closeDrawers() {
        dom.drawerBackdrop.classList.add("is-hidden");
        dom.shelfDrawer.classList.add("is-hidden");
        dom.historyDrawer.classList.add("is-hidden");
        const mailboxEl = document.getElementById("mailboxDrawer");
        if (mailboxEl) mailboxEl.classList.add("is-hidden");
    }

    // ================= 4. 每 3 秒后台静默轮询 version.json =================
    async function fetchJsonNoStore(url) {
        const sep = url.includes("?") ? "&" : "?";
        const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`http_${res.status}`);
        return res.json();
    }

    async function pollVersionOnce() {
        try {
            const nextVer = await fetchJsonNoStore("/version.json");
            if (!nextVer || typeof nextVer !== "object") return;

            const isChanged =
                state.currentBuild !== null &&
                (nextVer.build !== state.currentBuild || nextVer.version !== state.currentVersion);

            if (isChanged) {
                try {
                    const freshManifest = await fetchJsonNoStore("/games/manifest.json");
                    if (freshManifest && Array.isArray(freshManifest.games)) {
                        state.manifest = freshManifest;
                    }
                } catch (_) {}

                state.versionData = nextVer;
                state.currentVersion = String(nextVer.version || "1.0.0");
                state.currentBuild = Number(nextVer.build || 1);
                state.pinnedSnapshot = null;

                const targetGameId = nextVer.activeGameId || state.activeGameId || state.manifest.defaultGameId;
                const targetGame = getGameById(targetGameId);
                if (targetGame) {
                    state.activeGameId = targetGame.id;
                    syncTopBarAndBanner();
                    loadGameInFrame(targetGame.entry, { seamless: true });
                }

                renderCartridgeShelf();
                renderHistoryDrawer();

                const msg = nextVer.announcement || "魔法工坊刚刚更新完毕，快来玩吧！";
                showUpdateToast(state.currentVersion, msg);
                speakAnnouncement(msg, state.preferredRole || nextVer.ttsRole || "magician");
            }
        } catch (_) {
            // 网络暂时抖动时静默忽略，等待下一个 3 秒周期
        }
    }

    function scheduleNextPoll() {
        const interval = Math.max(400, Number(window.__CHUAN_POLL_INTERVAL_MS) || DEFAULT_POLL_MS);
        state.pollTimer = setTimeout(async () => {
            await pollVersionOnce();
            scheduleNextPoll();
        }, interval);
    }

    // ================= 5. 初始化与事件绑定 =================
    function syncMuteUi() {
        dom.voiceToggleBtn.textContent = state.muted ? "🔇" : "🔊";
        dom.voiceToggleBtn.classList.toggle("is-muted", state.muted);
        if (state.muted) {
            stopSpeech();
        }
        try {
            if (dom.gameFrame && dom.gameFrame.contentWindow) {
                dom.gameFrame.contentWindow.postMessage({ type: "chuan:mute", muted: state.muted }, "*");
            }
        } catch (_) {}
    }

    function bindEvents() {
        const gestureUnlock = () => unlockAudio();
        window.addEventListener("pointerdown", gestureUnlock, { capture: true, passive: true });
        window.addEventListener("touchstart", gestureUnlock, { capture: true, passive: true });
        window.addEventListener("keydown", gestureUnlock, { capture: true, passive: true });

        dom.shelfToggleBtn.addEventListener("click", () => {
            renderCartridgeShelf();
            openDrawer(dom.shelfDrawer);
        });
        dom.closeShelfBtn.addEventListener("click", closeDrawers);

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
            if (!state.muted) {
                unlockAudio();
            }
        });

        dom.reloadBtn.addEventListener("click", () => {
            unlockAudio();
            const entry = state.pinnedSnapshot
                ? state.pinnedSnapshot.entry
                : (getGameById(state.activeGameId) || {}).entry;
            if (entry) {
                loadGameInFrame(entry, { seamless: true });
            }
        });

        dom.exitRollbackBtn.addEventListener("click", () => {
            unlockAudio();
            exitSnapshotPreview();
        });

        dom.replayVoiceBtn.addEventListener("click", () => {
            unlockAudio();
            if (state.lastAnnouncement) {
                speakAnnouncement(state.lastAnnouncement, state.lastAnnouncementRole);
            }
        });

        dom.dismissToastBtn.addEventListener("click", () => {
            dom.updateToast.classList.add("is-hidden");
        });

        dom.voiceRolePicker.querySelectorAll(".role-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                unlockAudio();
                const role = btn.getAttribute("data-role") || "magician";
                state.preferredRole = role;
                try { window.localStorage.setItem(ROLE_STORAGE_KEY, role); } catch (_) {}
                renderHistoryDrawer();
                speakAnnouncement("你好呀川川！我是你的专属游戏语音小助手，准备出发啦！", role);
            });
        });

        window.addEventListener("message", (event) => {
            const data = event && event.data;
            if (!data || typeof data !== "object") return;
            if (data.type === "chuan:score-update") {
                renderCartridgeShelf();
            } else if (data.type === "chuan:ready") {
                syncMuteUi();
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
            state.currentVersion = String(versionRes.value.version || "1.0.0");
            state.currentBuild = Number(versionRes.value.build || 1);
            state.lastAnnouncement = versionRes.value.announcement || "";
            state.lastAnnouncementRole = versionRes.value.ttsRole || "magician";
        } else {
            state.currentVersion = "1.0.0";
            state.currentBuild = 1;
        }

        const initialGameId =
            (state.versionData && state.versionData.activeGameId) ||
            state.manifest.defaultGameId ||
            ((state.manifest.games && state.manifest.games[0] && state.manifest.games[0].id) || "");

        selectGame(initialGameId, { seamless: false });
        scheduleNextPoll();
    }

    window.ChuanStudio = {
        unlockAudio,
        speak: speakAnnouncement,
        stopSpeech,
        async playAudioBase64(b64) {
            if (!b64 || state.muted) return false;
            const token = ++tts.speakToken;
            return playBase64Audio(b64, token);
        },
        openDrawer,
        closeDrawers,
        getActiveGame: () => getGameById(state.activeGameId),
        getMuted: () => state.muted,
        pollNow: pollVersionOnce,
        getState: () => ({
            version: state.currentVersion,
            build: state.currentBuild,
            activeGameId: state.activeGameId,
            pinnedSnapshot: state.pinnedSnapshot
        })
    };

    bootstrap();
})();
