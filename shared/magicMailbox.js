/**
 * shared/magicMailbox.js - 《🐸 川川游戏造梦工坊》🪄 魔法传声屋
 * 让小朋友川川随时点击顶栏「🪄 传声屋」用语音或文字直接与游戏魔法师沟通：
 * 1. 录音转文字（优先 MediaRecorder / 16kHz WAV -> /api/mailbox/transcribe，降级浏览器 SpeechRecognition）；
 * 2. AI 实时陪聊回复 + 持久化存入 Cloudflare SQLite Durable Object（离线自动 localStorage 兜底）；
 * 3. 自动用魔法师真人语音播放回复，并定时轮询接收 Antigravity 推送的「🎉 愿望已实现！」回信。
 */
(function () {
    "use strict";

    const STORAGE_KEY = "chuan_studio_mailbox_v1";
    const SYNC_INTERVAL_MS = 30000;
    const PRESENCE_HEARTBEAT_MS = 60000;
    const SESSION_ID = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const INSPIRATION_CHIPS = [
        { icon: "🎮", label: "做新游戏", prefix: "我想做一个全新的游戏，主题是：" },
        { icon: "🦖", label: "恐龙/动物", prefix: "我想做一个关于恐龙或小动物的游戏：" },
        { icon: "🏎️", label: "赛车/闯关", prefix: "我想做一个超好玩的赛车或迷宫闯关游戏：" },
        { icon: "✨", label: "加新角色道具", prefix: "我想给现在的游戏加上新角色或新道具：" },
        { icon: "🔧", label: "改难度玩法", prefix: "我觉得现在的游戏可以这样改：" },
        { icon: "💡", label: "问为什么", prefix: "魔法师姐姐，我想问你：" }
    ];

    const dom = {
        toggleBtn: document.getElementById("mailboxToggleBtn"),
        unreadBadge: document.getElementById("mailboxUnreadBadge"),
        drawer: document.getElementById("mailboxDrawer"),
        closeBtn: document.getElementById("closeMailboxBtn"),
        guardToggleBtn: document.getElementById("guardToggleBtn"),
        guardToggleLabel: document.getElementById("guardToggleLabel"),
        mailboxGuardBar: document.getElementById("mailboxGuardBar"),
        mailboxGuardStatus: document.getElementById("mailboxGuardStatus"),
        mailboxGuardToggleBtn: document.getElementById("mailboxGuardToggleBtn"),
        timeline: document.getElementById("mailboxTimeline"),
        chips: document.getElementById("mailboxChips"),
        statusHint: document.getElementById("mailboxStatusHint"),
        input: document.getElementById("mailboxInput"),
        micBtn: document.getElementById("mailboxMicBtn"),
        micIcon: document.getElementById("mailboxMicIcon"),
        micText: document.getElementById("mailboxMicText"),
        copyBtn: document.getElementById("mailboxCopyBtn"),
        sendBtn: document.getElementById("mailboxSendBtn")
    };

    if (!dom.toggleBtn || !dom.drawer) return;

    const state = {
        wishes: [],
        replies: [],
        seenReplyIds: [],
        knownReplyIds: [],
        hadStoredData: false,
        hasHydratedReplies: false,
        lastSyncAt: 0,
        isSyncingOffline: false,
        isSyncingMailbox: false,
        guardEnabled: false,
        isTogglingGuard: false,
        syncTimer: null,
        presenceTimer: null,
        isRecording: false,
        isTranscribing: false,
        isSending: false,
        recorder: null,
        recTimer: null,
        recSeconds: 0,
        browserRec: null
    };

    function nowTimeStr() {
        const d = new Date();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        const hh = String(d.getHours()).padStart(2, "0");
        const mi = String(d.getMinutes()).padStart(2, "0");
        return `${mm}/${dd} ${hh}:${mi}`;
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function loadLocal() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            state.hadStoredData = true;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.wishes)) state.wishes = parsed.wishes;
            if (Array.isArray(parsed.replies)) state.replies = parsed.replies;
            if (Array.isArray(parsed.seenReplyIds)) state.seenReplyIds = parsed.seenReplyIds;
            if (Array.isArray(parsed.knownReplyIds)) {
                state.knownReplyIds = parsed.knownReplyIds;
            } else {
                state.knownReplyIds = state.replies.map((r) => r && r.id).filter(Boolean);
            }
        } catch (_) {}
    }

    function syncKnownReplyIdsFromStorage() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.seenReplyIds)) {
                state.seenReplyIds = Array.from(new Set([...state.seenReplyIds, ...parsed.seenReplyIds])).filter(Boolean);
            }
            if (Array.isArray(parsed.knownReplyIds)) {
                state.knownReplyIds = Array.from(new Set([...state.knownReplyIds, ...parsed.knownReplyIds])).filter(Boolean);
            }
        } catch (_) {}
    }

    function saveLocal() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                wishes: state.wishes.slice(-100),
                replies: state.replies.slice(-100),
                seenReplyIds: state.seenReplyIds.slice(-200),
                knownReplyIds: state.knownReplyIds.slice(-200)
            }));
        } catch (_) {}
    }

    function mergeById(existing, incoming) {
        const map = new Map();
        existing.forEach((item) => {
            if (item && item.id) map.set(item.id, item);
        });
        incoming.forEach((item) => {
            if (item && item.id) {
                const prev = map.get(item.id) || {};
                map.set(item.id, { ...prev, ...item });
            }
        });
        return Array.from(map.values()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    }

    function updateUnreadBadge() {
        const seen = new Set(state.seenReplyIds);
        const unreadCount = state.replies.filter((r) => r && r.id && !seen.has(r.id)).length;
        if (unreadCount > 0) {
            dom.unreadBadge.textContent = String(unreadCount);
            dom.unreadBadge.classList.remove("is-hidden");
        } else {
            dom.unreadBadge.classList.add("is-hidden");
        }
    }

    function markAllRepliesSeen() {
        const ids = state.replies.map((r) => r && r.id).filter(Boolean);
        state.seenReplyIds = Array.from(new Set([...state.seenReplyIds, ...ids]));
        saveLocal();
        updateUnreadBadge();
    }

    function speakText(text, audioBase64 = "", options = {}) {
        const studio = window.ChuanStudio;
        if (!studio || typeof studio.speak !== "function") return;
        studio.speak(text, "magician", {
            ...options,
            preloadedB64: audioBase64 || ""
        });
    }

    function renderTimeline() {
        const events = [];
        state.wishes.forEach((w) => events.push({ kind: "wish", time: w.createdAt || 0, data: w }));
        state.replies.forEach((r) => events.push({ kind: "reply", time: r.createdAt || 0, data: r }));
        events.sort((a, b) => a.time - b.time);

        dom.timeline.innerHTML = "";

        const welcome = document.createElement("div");
        welcome.className = "mm-msg-card mm-msg-magician";
        welcome.innerHTML = `
            <div class="mm-msg-meta">
                <span>🧙‍♀️ 游戏魔法师大姐姐</span>
                <span>随时欢迎</span>
            </div>
            <div>川川你好呀！不管是想做恐龙跑酷、动物迷宫、赛车切水果，还是想给现在的小游戏加新角色、改难度，任何天马行空的点子都可以直接用语音告诉我哟！</div>
        `;
        dom.timeline.appendChild(welcome);

        events.forEach((ev) => {
            if (ev.kind === "wish") {
                const w = ev.data;
                const kidCard = document.createElement("div");
                kidCard.className = "mm-msg-card mm-msg-kid";
                const done = w.status === "fulfilled";
                kidCard.innerHTML = `
                    <div class="mm-msg-meta">
                        <span>${escapeHtml(w.kidAvatar || "🐸")} ${escapeHtml(w.kidName || "川川")} · 🎮 ${escapeHtml(w.appLabel || "")}</span>
                        <span class="mm-status-pill${done ? " is-done" : ""}">${done ? "🎉 愿望已实现" : "🌟 已记入许愿本"}</span>
                    </div>
                    <div>${escapeHtml(w.text)}</div>
                `;
                dom.timeline.appendChild(kidCard);

                if (w.instantReplyText) {
                    const aiCard = document.createElement("div");
                    aiCard.className = "mm-msg-card mm-msg-magician";
                    aiCard.innerHTML = `
                        <div class="mm-msg-meta">
                            <span>🧙‍♀️ 魔法师即时回应</span>
                            <span>${escapeHtml(w.createdStr || "")}</span>
                        </div>
                        <div>${escapeHtml(w.instantReplyText)}</div>
                        <button type="button" class="mm-speak-btn">🔊 听魔法师说</button>
                    `;
                    aiCard.querySelector(".mm-speak-btn").addEventListener("click", () => {
                        if (window.ChuanStudio) window.ChuanStudio.unlockAudio({ consumePending: false });
                        speakText(w.instantReplyText, "", { source: "manual" });
                    });
                    dom.timeline.appendChild(aiCard);
                }
            } else {
                const r = ev.data;
                const repCard = document.createElement("div");
                repCard.className = "mm-msg-card mm-msg-reply";
                repCard.innerHTML = `
                    <div class="mm-msg-meta">
                        <span>${escapeHtml(r.badgeTitle || "🎉 愿望已实现！")}</span>
                        <span>${escapeHtml(r.createdStr || "")}</span>
                    </div>
                    <div>${escapeHtml(r.text)}</div>
                    <button type="button" class="mm-speak-btn">🔊 听魔法师报喜</button>
                `;
                repCard.querySelector(".mm-speak-btn").addEventListener("click", () => {
                    if (window.ChuanStudio) window.ChuanStudio.unlockAudio({ consumePending: false });
                    speakText(r.text, "", { source: "manual" });
                });
                dom.timeline.appendChild(repCard);
            }
        });

        dom.timeline.parentElement.scrollTop = dom.timeline.parentElement.scrollHeight;
    }

    function renderChips() {
        dom.chips.innerHTML = "";
        INSPIRATION_CHIPS.forEach((c) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "mailbox-chip";
            btn.textContent = `${c.icon} ${c.label}`;
            btn.addEventListener("click", () => {
                dom.input.value = c.prefix;
                dom.input.focus();
                dom.statusHint.textContent = "✨ 补全你的奇思妙想，然后点「🚀 发给魔法师」吧！";
            });
            dom.chips.appendChild(btn);
        });
    }

    function encodeWav16kBase64(chunks, srcSampleRate = 48000) {
        let totalLen = 0;
        for (const c of chunks) totalLen += c.length;
        if (totalLen === 0) return "";
        const merged = new Float32Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
            merged.set(c, offset);
            offset += c.length;
        }
        const targetRate = 16000;
        const ratio = srcSampleRate > targetRate ? srcSampleRate / targetRate : 1;
        const outSamples = Math.max(1, Math.floor(totalLen / ratio));
        const wavBytes = new ArrayBuffer(44 + outSamples * 2);
        const view = new DataView(wavBytes);
        const writeAscii = (pos, str) => {
            for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
        };
        writeAscii(0, "RIFF");
        view.setUint32(4, 36 + outSamples * 2, true);
        writeAscii(8, "WAVE");
        writeAscii(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, targetRate, true);
        view.setUint32(28, targetRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeAscii(36, "data");
        view.setUint32(40, outSamples * 2, true);
        for (let i = 0; i < outSamples; i++) {
            const sample = Math.max(-1, Math.min(1, merged[Math.min(totalLen - 1, Math.floor(i * ratio))]));
            view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        }
        const u8 = new Uint8Array(wavBytes);
        let bin = "";
        for (let i = 0; i < u8.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        }
        return btoa(bin);
    }

    function syncMicUi() {
        dom.micBtn.classList.toggle("is-recording", state.isRecording);
        if (state.isRecording) {
            dom.micIcon.textContent = "⏹️";
            dom.micText.textContent = `说完点我 (${state.recSeconds}s)`;
        } else if (state.isTranscribing) {
            dom.micIcon.textContent = "⏳";
            dom.micText.textContent = "极速识别中…";
        } else {
            dom.micIcon.textContent = "🎙️";
            dom.micText.textContent = "点我说话";
        }
    }

    async function startVoiceInput() {
        if (state.isRecording || state.isTranscribing) return;
        if (!state.guardEnabled) {
            setGuardOnServer(true, { silentHint: true });
        }
        if (window.ChuanStudio && typeof window.ChuanStudio.stopSpeech === "function") {
            window.ChuanStudio.stopSpeech();
        }

        if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
            try {
                dom.statusHint.textContent = "🎙️ 正在开启麦克风，请允许录音后大声说出你的点子～";
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true }
                });
                if (typeof MediaRecorder !== "undefined") {
                    const mimes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
                    const mime = typeof MediaRecorder.isTypeSupported === "function"
                        ? (mimes.find((m) => MediaRecorder.isTypeSupported(m)) || "")
                        : "";
                    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
                    const parts = [];
                    mr.ondataavailable = (ev) => {
                        if (ev.data && ev.data.size > 0) parts.push(ev.data);
                    };
                    mr.start();
                    state.recorder = { mode: "mr", stream, mr, parts, startedAt: Date.now() };
                } else {
                    const Ctx = window.AudioContext || window.webkitAudioContext;
                    const recCtx = new Ctx();
                    if (recCtx.state === "suspended") await recCtx.resume();
                    const src = recCtx.createMediaStreamSource(stream);
                    const proc = recCtx.createScriptProcessor(4096, 1, 1);
                    const zero = recCtx.createGain();
                    zero.gain.value = 0;
                    const chunks = [];
                    proc.onaudioprocess = (ev) => {
                        if (state.isRecording) chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
                    };
                    src.connect(proc);
                    proc.connect(zero);
                    zero.connect(recCtx.destination);
                    state.recorder = { mode: "pcm", stream, recCtx, src, proc, zero, chunks, startedAt: Date.now() };
                }
                state.isRecording = true;
                state.recSeconds = 0;
                dom.statusHint.textContent = "🎙️ 正在听川川说话！说完点红色「⏹️ 说完点我」转文字～";
                syncMicUi();
                state.recTimer = setInterval(() => {
                    if (!state.isRecording) return;
                    state.recSeconds += 1;
                    syncMicUi();
                    if (state.recSeconds >= 25) stopVoiceInput({ transcribeNow: true });
                }, 1000);
                return;
            } catch (_) {
                // 麦克风不可用或拒绝时平滑降级浏览器语音识别
            }
        }

        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            dom.statusHint.textContent = "💡 请点击输入框后按 iPad 键盘左下角 🎤 语音听写，或直接打字发给魔法师哦！";
            dom.input.focus();
            return;
        }
        try {
            const rec = new SpeechRec();
            rec.lang = "zh-CN";
            rec.continuous = true;
            rec.interimResults = true;
            const base = dom.input.value.trim();
            rec.onstart = () => {
                state.isRecording = true;
                syncMicUi();
                dom.statusHint.textContent = "🎙️ 正在听川川说话…";
            };
            rec.onresult = (ev) => {
                let txt = "";
                for (let i = 0; i < ev.results.length; i++) {
                    txt += ev.results[i][0] ? ev.results[i][0].transcript : "";
                }
                dom.input.value = (base ? `${base}，${txt}` : txt).slice(0, 500);
            };
            rec.onend = () => {
                state.isRecording = false;
                state.browserRec = null;
                syncMicUi();
            };
            state.browserRec = rec;
            rec.start();
        } catch (_) {
            dom.statusHint.textContent = "💡 请直接点击输入框用 iPad 键盘 🎤 说话输入吧！";
            dom.input.focus();
        }
    }

    async function stopVoiceInput({ transcribeNow = true } = {}) {
        if (state.recTimer) {
            clearInterval(state.recTimer);
            state.recTimer = null;
        }
        if (state.browserRec) {
            try { state.browserRec.stop(); } catch (_) {}
            state.browserRec = null;
            state.isRecording = false;
            syncMicUi();
            return;
        }
        if (!state.recorder) return;

        const rec = state.recorder;
        state.recorder = null;
        state.isRecording = false;

        let body = null;
        let ctype = "application/octet-stream";
        const elapsed = (Date.now() - (rec.startedAt || Date.now())) / 1000;

        if (rec.mode === "mr" && rec.mr) {
            await new Promise((resolve) => {
                if (rec.mr.state === "inactive") return resolve();
                rec.mr.onstop = () => resolve();
                try { rec.mr.stop(); } catch (_) { resolve(); }
            });
            try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
            if (transcribeNow && rec.parts.length > 0 && elapsed >= 0.25) {
                const mime = rec.mr.mimeType || "audio/webm";
                const blob = new Blob(rec.parts, { type: mime });
                if (blob.size > 120) {
                    body = blob;
                    ctype = mime;
                }
            }
        } else {
            try { rec.proc.disconnect(); } catch (_) {}
            try { rec.src.disconnect(); } catch (_) {}
            try { rec.zero.disconnect(); } catch (_) {}
            try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
            try { rec.recCtx.close(); } catch (_) {}
            if (transcribeNow && elapsed >= 0.25) {
                const b64 = encodeWav16kBase64(rec.chunks, rec.recCtx.sampleRate || 48000);
                if (b64) {
                    body = JSON.stringify({ audioBase64: b64 });
                    ctype = "application/json";
                }
            }
        }

        if (!transcribeNow || !body) {
            syncMicUi();
            if (transcribeNow && !body) {
                dom.statusHint.textContent = "🎙️ 刚刚声音太短啦，再点一次「🎙️ 点我说话」大声说出来吧～";
            }
            return;
        }

        state.isTranscribing = true;
        syncMicUi();
        dom.statusHint.textContent = "⚡ 正在把川川的声音变成文字…";
        try {
            const res = await fetch("/api/mailbox/transcribe", {
                method: "POST",
                headers: { "Content-Type": ctype },
                body
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok && data.text) {
                    const prev = dom.input.value.trim();
                    dom.input.value = (prev ? `${prev}，${data.text}` : data.text).slice(0, 500);
                    dom.statusHint.textContent = "✅ 听清楚啦！点右下角绿色「🚀 发给魔法师」就发出去了！";
                } else {
                    dom.statusHint.textContent = "🎙️ 没太听清，靠近一点再说一次，或者直接打字吧～";
                }
            } else {
                dom.statusHint.textContent = "💡 离线模式请用 iPad 键盘 🎤 听写或打字发给魔法师哦～";
            }
        } catch (_) {
            dom.statusHint.textContent = "💡 当前网络较慢，可以用 iPad 键盘 🎤 听写或打字哦～";
        }
        state.isTranscribing = false;
        syncMicUi();
    }

    async function sendWish() {
        if (state.isSending) return;
        if (window.ChuanStudio) window.ChuanStudio.unlockAudio({ consumePending: false });

        if (state.isRecording) {
            await stopVoiceInput({ transcribeNow: true });
        }

        const text = dom.input.value.trim();
        if (!text) {
            dom.statusHint.textContent = "💬 先点话筒说句话，或者写下你的小点子再发送吧！";
            dom.input.focus();
            return;
        }

        const studioState = window.ChuanStudio && typeof window.ChuanStudio.getState === "function"
            ? window.ChuanStudio.getState()
            : null;
        const activeGame = window.ChuanStudio && typeof window.ChuanStudio.getActiveGame === "function"
            ? window.ChuanStudio.getActiveGame()
            : null;
        const inPlayView = studioState && studioState.view === "play" && activeGame;
        const appSource = inPlayView ? activeGame.id : "studio-hall";
        const appLabel = inPlayView ? activeGame.title : "游戏造梦大厅";

        const wish = {
            id: `wish_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sessionId: SESSION_ID,
            kidId: "child_chuan",
            kidName: "川川",
            kidAvatar: "🐸",
            appSource,
            appLabel,
            text,
            instantReplyKey: "pending",
            instantReplyText: "",
            status: "pending",
            createdAt: Date.now(),
            createdStr: nowTimeStr()
        };

        state.isSending = true;
        dom.sendBtn.disabled = true;
        dom.input.value = "";
        dom.statusHint.textContent = "🪄 魔法师大姐姐正在收信回复中…";

        if (!state.guardEnabled) {
            applyGuardState(true, { reportOnline: true, deferVersionPoll: true });
        }

        state.wishes = mergeById(state.wishes, [wish]);
        saveLocal();
        renderTimeline();

        let replyText = "";
        let audioBase64 = "";

        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 18000);
            const res = await fetch("/api/mailbox/wish", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...wish, skipTts: true }),
                signal: ctrl.signal
            });
            clearTimeout(timer);

            if (res.ok) {
                const data = await res.json();
                replyText = data.replyText || "";
                audioBase64 = data.audioBase64 || "";
                if (data.guard && typeof data.guard.enabled === "boolean") {
                    applyGuardState(data.guard.enabled, { reportOnline: false });
                }
                if (Array.isArray(data.wishes)) state.wishes = mergeById(state.wishes, data.wishes);
                if (Array.isArray(data.replies)) state.replies = mergeById(state.replies, data.replies);
            }
        } catch (_) {}

        if (!replyText) {
            replyText = appSource === "studio-hall"
                ? "哇，川川的这个点子太酷啦！魔法姐姐已经用羽毛笔记在许愿本里，马上帮你变进造梦工坊里！"
                : `哇，川川的这个点子太酷啦！魔法姐姐已经用羽毛笔记在许愿本里，马上帮你变进《${appLabel}》里！`;
            state.wishes = state.wishes.map((w) => (
                w.id === wish.id ? { ...w, instantReplyKey: "offline", instantReplyText: replyText } : w
            ));
        }

        saveLocal();
        renderTimeline();
        dom.statusHint.textContent = "✨ 魔法师已经收到啦！你可以继续说新点子，也可以关掉弹窗继续玩游戏！";
        state.isSending = false;
        dom.sendBtn.disabled = false;

        speakText(replyText, audioBase64, { source: "chat", dedupeKey: `wish:${wish.id}` });
    }

    function reportPresence(active, { useBeacon = false } = {}) {
        const activeGame = window.ChuanStudio && typeof window.ChuanStudio.getActiveGame === "function"
            ? window.ChuanStudio.getActiveGame()
            : null;
        const studioState = window.ChuanStudio && typeof window.ChuanStudio.getState === "function"
            ? window.ChuanStudio.getState()
            : null;
        const payload = {
            sessionId: SESSION_ID,
            active: Boolean(active),
            gameId: (activeGame && activeGame.id) || "",
            view: (studioState && studioState.view) || "shelf"
        };
        const bodyStr = JSON.stringify(payload);
        if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
            try {
                const ok = navigator.sendBeacon("/api/mailbox/presence", new Blob([bodyStr], { type: "application/json" }));
                if (ok) return;
            } catch (_) {}
        }
        try {
            const fetchOpts = {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: bodyStr
            };
            if (useBeacon) {
                fetchOpts.keepalive = true;
            }
            fetch("/api/mailbox/presence", fetchOpts)
                .then((res) => (res && typeof res.text === "function" ? res.text() : ""))
                .catch(() => {});
        } catch (_) {}
    }

    function syncGuardUi() {
        const on = state.guardEnabled;
        if (dom.guardToggleBtn) {
            dom.guardToggleBtn.classList.toggle("is-on", on);
            dom.guardToggleBtn.setAttribute("aria-pressed", on ? "true" : "false");
        }
        if (dom.guardToggleLabel) {
            dom.guardToggleLabel.textContent = on ? "🟢 魔法值守中" : "🌙 值守休眠";
        }
        if (dom.mailboxGuardBar) {
            dom.mailboxGuardBar.classList.toggle("is-on", on);
        }
        if (dom.mailboxGuardStatus) {
            dom.mailboxGuardStatus.textContent = on
                ? "🟢 魔法值守中 · 实时热更新与愿望同步已开启"
                : "🌙 值守休眠中 · 平时零后台打扰";
        }
        if (dom.mailboxGuardToggleBtn) {
            dom.mailboxGuardToggleBtn.classList.toggle("is-on", on);
            dom.mailboxGuardToggleBtn.setAttribute("aria-pressed", on ? "true" : "false");
            dom.mailboxGuardToggleBtn.textContent = on ? "收工休眠" : "开启值守";
        }
    }

    function applyGuardState(enabled, { reportOnline = false, deferVersionPoll = false } = {}) {
        state.guardEnabled = Boolean(enabled);
        syncGuardUi();

        if (state.syncTimer) {
            clearInterval(state.syncTimer);
            state.syncTimer = null;
        }
        if (state.presenceTimer) {
            clearInterval(state.presenceTimer);
            state.presenceTimer = null;
        }

        if (state.guardEnabled) {
            state.syncTimer = setInterval(() => {
                if (document.visibilityState === "visible") syncMailbox();
            }, SYNC_INTERVAL_MS);
            state.presenceTimer = setInterval(() => {
                if (document.visibilityState === "visible") reportPresence(true);
            }, PRESENCE_HEARTBEAT_MS);
            if (reportOnline && document.visibilityState !== "hidden") {
                reportPresence(true);
            }
        }

        if (window.ChuanStudio && typeof window.ChuanStudio.setGuardEnabled === "function") {
            window.ChuanStudio.setGuardEnabled(state.guardEnabled, { deferPoll: deferVersionPoll });
        }
    }

    async function setGuardOnServer(nextEnabled, { silentHint = false } = {}) {
        if (state.isTogglingGuard) return;
        const desired = Boolean(nextEnabled);
        state.isTogglingGuard = true;
        if (dom.guardToggleBtn) dom.guardToggleBtn.disabled = true;
        if (dom.mailboxGuardToggleBtn) dom.mailboxGuardToggleBtn.disabled = true;

        applyGuardState(desired, { reportOnline: desired });
        if (!desired) {
            reportPresence(false, { useBeacon: true });
        }

        try {
            const activeGame = window.ChuanStudio && typeof window.ChuanStudio.getActiveGame === "function"
                ? window.ChuanStudio.getActiveGame()
                : null;
            const studioState = window.ChuanStudio && typeof window.ChuanStudio.getState === "function"
                ? window.ChuanStudio.getState()
                : null;
            const res = await fetch("/api/mailbox/guard", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    enabled: desired,
                    updatedBy: "webpage",
                    sessionId: SESSION_ID,
                    gameId: (activeGame && activeGame.id) || "",
                    view: (studioState && studioState.view) || "shelf"
                })
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.guard && typeof data.guard.enabled === "boolean") {
                    applyGuardState(data.guard.enabled, { reportOnline: data.guard.enabled });
                }
            }
            if (!silentHint && dom.statusHint) {
                dom.statusHint.textContent = state.guardEnabled
                    ? "🟢 已开启魔法值守！在电脑端说「开始值守」即可自动帮你改游戏～"
                    : "🌙 已收工休眠，平时零后台零打扰，随时可再次点开哦～";
            }
        } catch (_) {}
        finally {
            state.isTogglingGuard = false;
            if (dom.guardToggleBtn) dom.guardToggleBtn.disabled = false;
            if (dom.mailboxGuardToggleBtn) dom.mailboxGuardToggleBtn.disabled = false;
        }
    }

    async function syncOfflineWishes() {
        if (state.isSyncingOffline) return;
        const offline = state.wishes.filter((w) => w && w.id && w.instantReplyKey === "offline");
        if (offline.length === 0) return;

        state.isSyncingOffline = true;
        try {
            const res = await fetch("/api/mailbox/sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ wishes: offline.slice(0, 50) })
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok) {
                    const offlineIds = new Set(offline.map((w) => w.id));
                    state.wishes = state.wishes.map((w) => (
                        offlineIds.has(w.id) ? { ...w, instantReplyKey: "synced" } : w
                    ));
                    if (Array.isArray(data.wishes)) state.wishes = mergeById(state.wishes, data.wishes);
                    if (Array.isArray(data.replies)) state.replies = mergeById(state.replies, data.replies);
                    saveLocal();
                    renderTimeline();
                }
            }
        } catch (_) {}
        finally {
            state.isSyncingOffline = false;
        }
    }

    async function syncMailbox() {
        if (state.isSyncingMailbox) return;
        state.isSyncingMailbox = true;
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
        try {
            state.lastSyncAt = Date.now();
            const res = await fetch(`/api/mailbox?t=${Date.now()}`, {
                cache: "no-store",
                signal: ctrl ? ctrl.signal : undefined
            });
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.ok) {
                const wasEnabled = state.guardEnabled;
                if (Array.isArray(data.wishes)) state.wishes = mergeById(state.wishes, data.wishes);

                syncKnownReplyIdsFromStorage();

                let freshReplies = [];
                if (Array.isArray(data.replies)) {
                    const knownSet = new Set(state.knownReplyIds);
                    const seenSet = new Set(state.seenReplyIds);
                    const canAnnounce = state.hasHydratedReplies || state.hadStoredData;
                    if (canAnnounce) {
                        freshReplies = data.replies.filter((r) => r && r.id && !knownSet.has(r.id) && !seenSet.has(r.id));
                    }
                    data.replies.forEach((r) => {
                        if (r && r.id) knownSet.add(r.id);
                    });
                    state.knownReplyIds = Array.from(knownSet);
                    state.replies = mergeById(state.replies, data.replies);
                }
                state.hasHydratedReplies = true;

                if (data.guard && typeof data.guard.enabled === "boolean") {
                    applyGuardState(data.guard.enabled, { reportOnline: data.guard.enabled && !wasEnabled });
                }
                saveLocal();
                updateUnreadBadge();
                if (!dom.drawer.classList.contains("is-hidden")) {
                    markAllRepliesSeen();
                    renderTimeline();
                }
                if (freshReplies.length > 0) {
                    const latestReply = freshReplies[freshReplies.length - 1];
                    if (window.ChuanStudio && typeof window.ChuanStudio.showReplyNotice === "function") {
                        window.ChuanStudio.showReplyNotice(
                            latestReply.badgeTitle || "🎉 愿望已实现！",
                            latestReply.text
                        );
                    }
                    speakText(latestReply.text, "", {
                        source: "reply",
                        dedupeKey: `reply:${latestReply.id}`
                    });
                }
                if (state.wishes.some((w) => w && w.instantReplyKey === "offline")) {
                    syncOfflineWishes();
                }
            }
        } catch (_) {}
        finally {
            if (timer) clearTimeout(timer);
            state.isSyncingMailbox = false;
        }
    }

    function openMailbox(prefillText = "") {
        if (window.ChuanStudio) {
            window.ChuanStudio.unlockAudio();
            window.ChuanStudio.openDrawer(dom.drawer);
        } else {
            dom.drawer.classList.remove("is-hidden");
        }
        markAllRepliesSeen();
        renderTimeline();
        syncMailbox();
        if (prefillText) {
            dom.input.value = String(prefillText);
            dom.statusHint.textContent = "✨ 补全你的奇思妙想，然后点「🚀 发给魔法师」吧！";
            setTimeout(() => {
                try { dom.input.focus(); } catch (_) {}
            }, 80);
        }
    }

    function bindEvents() {
        dom.toggleBtn.addEventListener("click", () => {
            openMailbox();
        });

        dom.closeBtn.addEventListener("click", () => {
            if (state.isRecording) stopVoiceInput({ transcribeNow: false });
            if (window.ChuanStudio) window.ChuanStudio.closeDrawers();
            else dom.drawer.classList.add("is-hidden");
        });

        const handleGuardToggle = () => {
            if (window.ChuanStudio) window.ChuanStudio.unlockAudio();
            setGuardOnServer(!state.guardEnabled);
        };
        if (dom.guardToggleBtn) {
            dom.guardToggleBtn.addEventListener("click", handleGuardToggle);
        }
        if (dom.mailboxGuardToggleBtn) {
            dom.mailboxGuardToggleBtn.addEventListener("click", handleGuardToggle);
        }

        dom.micBtn.addEventListener("click", () => {
            if (window.ChuanStudio) window.ChuanStudio.unlockAudio({ consumePending: false });
            if (state.isRecording) stopVoiceInput({ transcribeNow: true });
            else startVoiceInput();
        });

        dom.sendBtn.addEventListener("click", sendWish);
        dom.input.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                sendWish();
            }
        });

        dom.copyBtn.addEventListener("click", async () => {
            const latest = state.wishes[state.wishes.length - 1];
            const txt = dom.input.value.trim() || (latest ? latest.text : "");
            if (!txt) {
                dom.statusHint.textContent = "📋 还没有可以复制的留言哦！";
                return;
            }
            try {
                await navigator.clipboard.writeText(txt);
                dom.statusHint.textContent = "✅ 已复制留言内容，可以直接发给左屏的 Antigravity 哦！";
            } catch (_) {
                dom.statusHint.textContent = `💬 留言内容：${txt}`;
            }
        });
    }

    window.ChuanMailbox = {
        open: openMailbox,
        reportPresence,
        syncNow: syncMailbox,
        getGuardEnabled: () => state.guardEnabled,
        setGuardEnabled: setGuardOnServer
    };

    loadLocal();
    renderChips();
    renderTimeline();
    updateUnreadBadge();
    syncGuardUi();
    bindEvents();
    syncMailbox();
    window.addEventListener("storage", (e) => {
        if (e && e.key === STORAGE_KEY) {
            syncKnownReplyIdsFromStorage();
        }
    });
    window.addEventListener("online", () => {
        syncOfflineWishes();
        syncMailbox();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
            if (state.guardEnabled) reportPresence(true);
            if (state.guardEnabled || Date.now() - state.lastSyncAt >= 10000) {
                syncMailbox();
            }
        } else if (state.guardEnabled) {
            reportPresence(false, { useBeacon: true });
        }
    });
    window.addEventListener("pagehide", () => {
        if (state.guardEnabled) {
            reportPresence(false, { useBeacon: true });
        }
    });
})();
