#!/usr/bin/env node
/**
 * scripts/mailbox_cli.mjs - 🪄 游戏魔法师（Antigravity）专用「魔法传声屋」云端收发工具
 *
 * 用法：
 *   1. 绑定线上工坊网址与可选管理密钥（只需一次）：
 *      node scripts/mailbox_cli.mjs set-url https://chuan.52shuxue.cc
 *      node scripts/mailbox_cli.mjs set-token <STUDIO_ADMIN_TOKEN>
 *   2. 拉取查看川川最新语音/文字留言（可加 --pending 仅查看待处理新留言）：
 *      node scripts/mailbox_cli.mjs pull [--pending] [--url https://...]
 *   3. 查看或切换网页与云端「魔法值守开关」：
 *      node scripts/mailbox_cli.mjs guard [on|off|status]
 *   4. 零 Token WebSocket 实时值守（平时休眠零 HTTP 轮询，仅值守开启且孩子打开页面时轻量兜底）：
 *      node scripts/mailbox_cli.mjs watch [--exit-on-guard-off] [--online-poll 15] [--test-connect]
 *   5. 标记纯闲聊留言已读：
 *      node scripts/mailbox_cli.mjs mark-read --id <wishId1,wishId2>
 *   6. 推送“愿望已实现”回信到云端：
 *      node scripts/mailbox_cli.mjs reply --to <wishId> --badge "🎉 愿望已实现！" --text "回信内容..."
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CONFIG_FILE = path.join(ROOT, ".mailbox-config.json");

function loadConfig() {
    try {
        if (fs.existsSync(CONFIG_FILE)) {
            return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
        }
    } catch (_) {}
    return { baseUrl: "" };
}

function saveConfig(cfg) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + "\n", "utf8");
}

function parseArgs(argv) {
    const out = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith("--")) {
            const key = a.slice(2);
            const next = argv[i + 1];
            if (next && !next.startsWith("--")) {
                out[key] = next;
                i++;
            } else {
                out[key] = true;
            }
        } else {
            out._.push(a);
        }
    }
    return out;
}

function normalizeUrl(u) {
    if (!u) return "";
    let s = String(u).trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    return s;
}

function nowTimeStr() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}/${dd} ${hh}:${mi}`;
}

function requireBaseUrl(args) {
    const cfg = loadConfig();
    const baseUrl = normalizeUrl(args.url || process.env.MAILBOX_URL || cfg.baseUrl);
    if (!baseUrl) {
        console.error("❌ 尚未配置线上工坊网址！请先运行：\n   node scripts/mailbox_cli.mjs set-url https://<你的线上网址>");
        process.exit(1);
    }
    if (args.url && baseUrl !== cfg.baseUrl) {
        saveConfig({ ...cfg, baseUrl });
    }
    return baseUrl;
}

function formatWishesList(wishes) {
    for (const w of wishes) {
        const statusTag = w.status === "fulfilled" ? "✅[已实现]" : (w.status === "read" ? "👀[已读]" : "🌟[新消息]");
        console.log(`${statusTag} [${w.createdStr}] ${w.kidAvatar || "🐸"} ${w.kidName || "川川"} (🎮 ${w.appLabel || ""}) [ID: ${w.id}]`);
        console.log(`   💬 川川说：“${w.text}”`);
        if (w.instantReplyText) {
            console.log(`   🪄 魔法师即时回应：“${w.instantReplyText}”`);
        }
        console.log("");
    }
}

function getAdminToken(args) {
    const cfg = loadConfig();
    return String(args.token || process.env.STUDIO_ADMIN_TOKEN || cfg.adminToken || "").trim();
}

function buildAuthHeaders(args, extra = {}) {
    const token = getAdminToken(args);
    const headers = { ...extra };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
        headers["X-Admin-Token"] = token;
    }
    return headers;
}

async function fetchMailboxSnapshot(baseUrl, args = {}) {
    const res = await fetch(`${baseUrl}/api/mailbox?t=${Date.now()}`, {
        headers: buildAuthHeaders(args, { Accept: "application/json", "Cache-Control": "no-store" })
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    const allWishes = Array.isArray(data.wishes) ? data.wishes : [];
    const pendingWishes = allWishes.filter((w) => !w.status || w.status === "pending");
    const replies = Array.isArray(data.replies) ? data.replies : [];
    return {
        allWishes,
        pendingWishes,
        pendingCount: pendingWishes.length,
        replies,
        presence: data.presence || null,
        guard: data.guard || null
    };
}

async function cmdPull(args) {
    const baseUrl = requireBaseUrl(args);
    const { allWishes, pendingWishes, pendingCount, replies, presence, guard } = await fetchMailboxSnapshot(baseUrl, args);
    const onlyPending = Boolean(args.pending);
    const wishes = onlyPending ? pendingWishes : allWishes;

    console.log(`\n🪄 云端魔法传声屋同步成功 (${baseUrl})`);
    console.log(`   全部留言 ${allWishes.length} 条 · 待处理新留言 ${pendingCount} 条 · 云端回信 ${replies.length} 封`);
    if (guard) {
        console.log(`   值守开关: ${guard.enabled ? "🟢 已开启" : "🌙 已休眠"} (来源: ${guard.updatedBy || "default"})`);
    }
    if (presence) {
        console.log(`   页面状态: ${presence.isOnline ? `🟢 孩子正在页面中 (活跃 ${presence.activeCount || 1})` : "⚪ 页面未打开"}`);
    }
    console.log(`PENDING_COUNT=${pendingCount}\n`);

    if (wishes.length === 0) {
        console.log(onlyPending ? "📭 目前没有待处理的新留言哦！" : "📭 目前还没有新的留言哦！");
        return;
    }

    formatWishesList(wishes);
}

async function cmdGuard(args) {
    const baseUrl = requireBaseUrl(args);
    const action = String(args._[1] || "status").trim().toLowerCase();

    if (action === "status" || action === "get") {
        const res = await fetch(`${baseUrl}/api/mailbox/guard?t=${Date.now()}`, {
            headers: buildAuthHeaders(args, { Accept: "application/json", "Cache-Control": "no-store" })
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        }
        const data = await res.json();
        const enabled = Boolean(data.guard && data.guard.enabled);
        const onlineCount = (data.presence && data.presence.activeCount) || 0;
        const pendingCount = Number(data.pendingCount || 0);
        console.log(`值守开关状态: ${enabled ? "🟢 已开启" : "🌙 已休眠"} (来源: ${(data.guard && data.guard.updatedBy) || "default"})`);
        console.log(`页面在线数: ${onlineCount} · 待处理新留言: ${pendingCount}`);
        console.log(`GUARD_ENABLED=${enabled}`);
        return;
    }

    let desired;
    if (["on", "1", "true", "start", "enable"].includes(action)) {
        desired = true;
    } else if (["off", "0", "false", "stop", "disable"].includes(action)) {
        desired = false;
    } else {
        console.error(`❌ 未知 guard 操作 "${action}"，请使用: on | off | status`);
        process.exit(1);
    }

    const res = await fetch(`${baseUrl}/api/mailbox/guard`, {
        method: "POST",
        headers: buildAuthHeaders(args, { "Content-Type": "application/json" }),
        body: JSON.stringify({ enabled: desired, updatedBy: "antigravity" })
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    const enabled = Boolean(data.guard && data.guard.enabled);
    console.log(enabled ? `🟢 已开启魔法值守！(${baseUrl})` : `🌙 已关闭魔法值守，进入零打扰休眠！(${baseUrl})`);
    console.log(`GUARD_ENABLED=${enabled}`);
}

function exitWithNewWishes(wishes, baseUrl) {
    console.log(`\n🔔 [NEW_WISH_TRIGGERED] 收到川川的新留言！(${baseUrl})`);
    console.log(`PENDING_COUNT=${wishes.length}\n`);
    formatWishesList(wishes);
    console.log("[ACTION] 请按 GEMINI.md 规则处理以上愿望（更新游戏/回信或 mark-read），完成后若网页仍处于开启值守状态，请重新启动 watch。");
    process.exit(0);
}

async function cmdWatch(args) {
    const baseUrl = requireBaseUrl(args);
    const exitOnGuardOff = Boolean(args["exit-on-guard-off"]);
    const testConnect = Boolean(args["test-connect"]);
    const onlinePollMs = Math.max(5, Number(args["online-poll"]) || 15) * 1000;
    const token = getAdminToken(args);
    let wsUrl = baseUrl.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://") + "/api/mailbox/ws";
    if (token) {
        wsUrl += `?token=${encodeURIComponent(token)}`;
    }

    if (!testConnect) {
        try {
            const initSnap = await fetchMailboxSnapshot(baseUrl, args);
            if (initSnap.pendingCount > 0) {
                exitWithNewWishes(initSnap.pendingWishes, baseUrl);
            }
            if (exitOnGuardOff && initSnap.guard && initSnap.guard.enabled === false) {
                console.log("🌙 [GUARD_OFF] 当前云端/网页端值为休眠状态，值守自动结束！");
                process.exit(0);
            }
        } catch (err) {
            console.error("⚠️ 初始拉取传声屋失败，将继续尝试 WebSocket 连接:", err.message || err);
        }
    }

    let ws = null;
    let pingTimer = null;
    let onlinePollTimer = null;
    let reconnectTimer = null;
    let guardEnabled = false;
    let childOnline = false;
    let backoffMs = 5000;
    let finished = false;
    let connectTimeout = null;

    function clearTimers() {
        if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
        }
        if (onlinePollTimer) {
            clearInterval(onlinePollTimer);
            onlinePollTimer = null;
        }
        if (connectTimeout) {
            clearTimeout(connectTimeout);
            connectTimeout = null;
        }
    }

    function shutdownAndExit(code = 0) {
        if (finished) return;
        finished = true;
        clearTimers();
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        try {
            if (ws) ws.close(1000, "done");
        } catch (_) {}
        process.exit(code);
    }

    function refreshOnlineSafetyPoll() {
        const shouldPoll = !testConnect && guardEnabled && childOnline;
        if (shouldPoll && !onlinePollTimer) {
            onlinePollTimer = setInterval(async () => {
                if (finished) return;
                try {
                    const snap = await fetchMailboxSnapshot(baseUrl, args);
                    if (snap.pendingCount > 0) {
                        clearTimers();
                        try { if (ws) ws.close(1000, "wish"); } catch (_) {}
                        finished = true;
                        exitWithNewWishes(snap.pendingWishes, baseUrl);
                    }
                    if (snap.guard && typeof snap.guard.enabled === "boolean") {
                        guardEnabled = snap.guard.enabled;
                        if (exitOnGuardOff && !guardEnabled) {
                            console.log("🌙 [GUARD_OFF] 网页端已点击收工休眠，本地值守已自动停止！");
                            shutdownAndExit(0);
                        }
                    }
                    if (snap.presence) {
                        childOnline = Boolean(snap.presence.isOnline);
                    }
                    if (!guardEnabled || !childOnline) {
                        refreshOnlineSafetyPoll();
                    }
                } catch (_) {}
            }, onlinePollMs);
        } else if (!shouldPoll && onlinePollTimer) {
            clearInterval(onlinePollTimer);
            onlinePollTimer = null;
        }
    }

    async function handlePendingDetected(fallbackWishes = []) {
        if (finished) return;
        let wishes = fallbackWishes;
        try {
            const snap = await fetchMailboxSnapshot(baseUrl, args);
            if (snap.pendingCount > 0) wishes = snap.pendingWishes;
        } catch (_) {}
        clearTimers();
        try { if (ws) ws.close(1000, "wish"); } catch (_) {}
        finished = true;
        exitWithNewWishes(wishes, baseUrl);
    }

    function connectWs() {
        if (finished) return;
        try {
            ws = new WebSocket(wsUrl);
        } catch (err) {
            if (testConnect) {
                console.error("❌ WebSocket 初始化失败:", err.message || err);
                shutdownAndExit(1);
            }
            scheduleReconnect();
            return;
        }

        if (testConnect) {
            connectTimeout = setTimeout(() => {
                console.error("❌ WebSocket 握手超时（未收到 hello）");
                shutdownAndExit(1);
            }, 10000);
        }

        ws.addEventListener("open", () => {
            backoffMs = 5000;
            if (pingTimer) clearInterval(pingTimer);
            pingTimer = setInterval(() => {
                try {
                    if (ws && ws.readyState === WebSocket.OPEN) {
                        ws.send("ping");
                    }
                } catch (_) {}
            }, 45000);
        });

        ws.addEventListener("message", async (ev) => {
            if (finished) return;
            const raw = typeof ev.data === "string" ? ev.data : "";
            if (!raw || raw === "pong") return;
            let msg;
            try { msg = JSON.parse(raw); } catch (_) { return; }

            if (testConnect && msg.type === "hello") {
                const gOn = Boolean(msg.guard && msg.guard.enabled);
                const pOn = Boolean(msg.presence && msg.presence.isOnline);
                const pCnt = Number(msg.pendingCount || 0);
                console.log(`WS_OK guardEnabled=${gOn} isOnline=${pOn} pendingCount=${pCnt}`);
                shutdownAndExit(0);
                return;
            }

            if (msg.guard && typeof msg.guard.enabled === "boolean") {
                guardEnabled = msg.guard.enabled;
                if (exitOnGuardOff && !guardEnabled) {
                    console.log("🌙 [GUARD_OFF] 网页端已点击收工休眠，本地值守已自动停止！");
                    shutdownAndExit(0);
                    return;
                }
            }
            if (msg.presence) {
                childOnline = Boolean(msg.presence.isOnline);
            }
            refreshOnlineSafetyPoll();

            if (Number(msg.pendingCount || 0) > 0) {
                await handlePendingDetected(Array.isArray(msg.pendingWishes) ? msg.pendingWishes : []);
            }
        });

        ws.addEventListener("close", () => {
            clearTimers();
            if (finished) return;
            if (testConnect) {
                console.error("❌ WebSocket 连接被关闭（未收到 hello）");
                shutdownAndExit(1);
                return;
            }
            scheduleReconnect();
        });

        ws.addEventListener("error", () => {
            if (testConnect) {
                console.error("❌ WebSocket 连接失败");
                shutdownAndExit(1);
            }
        });
    }

    function scheduleReconnect() {
        if (finished || reconnectTimer) return;
        const waitMs = backoffMs;
        backoffMs = Math.min(60000, backoffMs * 2);
        reconnectTimer = setTimeout(async () => {
            reconnectTimer = null;
            if (finished) return;
            try {
                const snap = await fetchMailboxSnapshot(baseUrl, args);
                if (snap.pendingCount > 0) {
                    clearTimers();
                    finished = true;
                    exitWithNewWishes(snap.pendingWishes, baseUrl);
                    return;
                }
                if (snap.guard && typeof snap.guard.enabled === "boolean") {
                    guardEnabled = snap.guard.enabled;
                    if (exitOnGuardOff && !guardEnabled) {
                        console.log("🌙 [GUARD_OFF] 网页端已点击收工休眠，本地值守已自动停止！");
                        shutdownAndExit(0);
                        return;
                    }
                }
                if (snap.presence) childOnline = Boolean(snap.presence.isOnline);
                refreshOnlineSafetyPoll();
            } catch (_) {}
            connectWs();
        }, waitMs);
    }

    connectWs();
}

async function cmdReply(args) {
    const text = String(args.text || "").trim();
    if (!text) {
        console.error('❌ 请提供 --text "回信内容"');
        process.exit(1);
    }
    const baseUrl = requireBaseUrl(args);

    const id = args.id || `reply_${Date.now()}`;
    const replyToId = String(args.to || "");
    const targetKid = String(args.kid || "chuan");
    const badgeTitle = String(args.badge || "🎉 愿望已实现！");
    const createdStr = nowTimeStr();

    const entry = {
        id,
        replyToId,
        targetKid,
        senderName: "游戏魔法师",
        badgeTitle,
        createdAt: Date.now(),
        createdStr,
        audioUrl: "",
        text
    };

    const res = await fetch(`${baseUrl}/api/mailbox/reply`, {
        method: "POST",
        headers: buildAuthHeaders(args, { "Content-Type": "application/json" }),
        body: JSON.stringify(entry)
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    console.log(`☁️ 已推送回信到云端魔法传声屋 (${baseUrl}) [ID: ${id}]，前端将自动用真人语音朗读！`);
}

async function cmdMarkRead(args) {
    const rawIds = String(args.id || args.ids || "").trim();
    const ids = rawIds.split(",").map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) {
        console.error("❌ 请提供 --id <wishId[,wishId2]>");
        process.exit(1);
    }
    const baseUrl = requireBaseUrl(args);
    const status = String(args.status || "read").trim();
    const res = await fetch(`${baseUrl}/api/mailbox/status`, {
        method: "POST",
        headers: buildAuthHeaders(args, { "Content-Type": "application/json" }),
        body: JSON.stringify({ ids, status })
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    console.log(`✅ 已将 ${ids.length} 条留言标记为 ${status} (${ids.join(", ")})`);
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cmd = args._[0] || "pull";

    if (cmd === "set-url") {
        const url = normalizeUrl(args._[1] || args.url);
        if (!url) {
            console.error("❌ 用法: node scripts/mailbox_cli.mjs set-url https://...");
            process.exit(1);
        }
        const cfg = loadConfig();
        saveConfig({ ...cfg, baseUrl: url });
        console.log(`✅ 已保存线上工坊网址: ${url}`);
        return;
    }

    if (cmd === "set-token") {
        const token = String(args._[1] || args.token || "").trim();
        if (!token) {
            console.error("❌ 用法: node scripts/mailbox_cli.mjs set-token <STUDIO_ADMIN_TOKEN>");
            process.exit(1);
        }
        const cfg = loadConfig();
        saveConfig({ ...cfg, adminToken: token });
        console.log("✅ 已保存管理鉴权密钥到 .mailbox-config.json");
        return;
    }

    if (cmd === "pull") {
        await cmdPull(args);
        return;
    }

    if (cmd === "guard") {
        await cmdGuard(args);
        return;
    }

    if (cmd === "watch") {
        await cmdWatch(args);
        return;
    }

    if (cmd === "mark-read") {
        await cmdMarkRead(args);
        return;
    }

    if (cmd === "reply") {
        await cmdReply(args);
        return;
    }

    console.log("支持的命令: set-url | set-token | pull | guard | watch | mark-read | reply");
}

main().catch((err) => {
    console.error("❌ 执行出错:", err.message || err);
    process.exit(1);
});
