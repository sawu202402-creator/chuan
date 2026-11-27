/**
 * scripts/dev_server.mjs - 本地零依赖预览服务器（含静态热更新 + 魔法传声屋本地模拟后端）
 * 提示：若需本地真实测试 Cloudflare Worker + Edge Neural TTS + Workers AI，请运行：
 *   npx wrangler dev --ip 0.0.0.0 --port 8787
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".jsonc": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav"
};

const memWishes = [];
const memReplies = [];
const memPresence = new Map();
let memGuard = { enabled: false, updatedAt: 0, updatedBy: "default" };

function getPresenceSummary() {
    const now = Date.now();
    let activeCount = 0;
    let lastSeenAt = 0;
    let activeGameId = "";
    let viewName = "";
    for (const [sid, rec] of memPresence.entries()) {
        if (now - rec.lastSeen > 300_000) {
            memPresence.delete(sid);
            continue;
        }
        if (rec.state === "active" && now - rec.lastSeen <= 120_000) {
            activeCount += 1;
            if (rec.lastSeen >= lastSeenAt) {
                lastSeenAt = rec.lastSeen;
                activeGameId = rec.gameId || "";
                viewName = rec.viewName || "";
            }
        }
    }
    return { isOnline: activeCount > 0, activeCount, lastSeenAt, activeGameId, viewName, serverTime: now };
}

function getLanIps() {
    const out = [];
    const nets = os.networkInterfaces();
    for (const list of Object.values(nets)) {
        for (const info of list || []) {
            if (info && info.family === "IPv4" && !info.internal) {
                out.push(info.address);
            }
        }
    }
    return out;
}

function readBody(req) {
    return new Promise((resolve) => {
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => resolve(Buffer.concat(chunks)));
    });
}

function sendJson(res, status, data) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate"
    });
    res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", "http://localhost");
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname.startsWith("/api/") && req.method === "OPTIONS") {
        res.writeHead(204, {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        });
        res.end();
        return;
    }

    if (pathname === "/api/health") {
        sendJson(res, 200, {
            ok: true,
            mode: "static_dev_server",
            ttsNote: "Run `npx wrangler dev` for live Edge Neural TTS & Workers AI",
            timestamp: Date.now()
        });
        return;
    }

    if (pathname === "/api/tts") {
        sendJson(res, 503, {
            ok: false,
            error: "dev_server_tts_disabled_use_wrangler_dev"
        });
        return;
    }

    if (pathname === "/api/mailbox" && req.method === "GET") {
        sendJson(res, 200, {
            ok: true,
            wishes: memWishes,
            replies: memReplies,
            presence: getPresenceSummary(),
            guard: memGuard,
            serverTime: Date.now()
        });
        return;
    }

    if (pathname === "/api/mailbox/guard" && req.method === "GET") {
        const pendingWishes = memWishes.filter((w) => !w.status || w.status === "pending");
        sendJson(res, 200, {
            ok: true,
            guard: memGuard,
            presence: getPresenceSummary(),
            pendingCount: pendingWishes.length,
            pendingWishes,
            serverTime: Date.now()
        });
        return;
    }

    if (pathname === "/api/mailbox/guard" && req.method === "POST") {
        const raw = await readBody(req);
        let body = {};
        try { body = JSON.parse(raw.toString("utf8") || "{}"); } catch (_) {}
        memGuard = {
            enabled: typeof body.enabled === "boolean" ? body.enabled : Boolean(body.enabled),
            updatedAt: Date.now(),
            updatedBy: String(body.updatedBy || "web")
        };
        if (!memGuard.enabled) {
            for (const rec of memPresence.values()) rec.state = "away";
        } else if (body.sessionId) {
            memPresence.set(String(body.sessionId), {
                state: "active",
                gameId: String(body.gameId || ""),
                viewName: String(body.view || "shelf"),
                lastSeen: Date.now()
            });
        }
        sendJson(res, 200, { ok: true, guard: memGuard, presence: getPresenceSummary(), serverTime: Date.now() });
        return;
    }

    if (pathname === "/api/mailbox/presence" && req.method === "GET") {
        const pendingWishes = memWishes.filter((w) => !w.status || w.status === "pending");
        sendJson(res, 200, {
            ok: true,
            guard: memGuard,
            presence: getPresenceSummary(),
            pendingCount: pendingWishes.length,
            pendingWishes,
            serverTime: Date.now()
        });
        return;
    }

    if (pathname === "/api/mailbox/presence" && req.method === "POST") {
        const raw = await readBody(req);
        let body = {};
        try { body = JSON.parse(raw.toString("utf8") || "{}"); } catch (_) {}
        const sid = String(body.sessionId || "default");
        memPresence.set(sid, {
            state: body.active === false ? "away" : "active",
            gameId: String(body.gameId || ""),
            viewName: String(body.view || "shelf"),
            lastSeen: Date.now()
        });
        sendJson(res, 200, { ok: true, presence: getPresenceSummary(), serverTime: Date.now() });
        return;
    }

    if (pathname === "/api/mailbox/transcribe" && req.method === "POST") {
        const buf = await readBody(req);
        const hasAudio = buf.length > 64;
        sendJson(res, 200, {
            ok: hasAudio,
            text: hasAudio ? "我想给青蛙飞船加上草莓味双倍彩虹炮！" : "",
            model: "local_dev_mock"
        });
        return;
    }

    if (pathname === "/api/mailbox/wish" && req.method === "POST") {
        const raw = await readBody(req);
        const body = JSON.parse(raw.toString("utf8") || "{}");
        const text = String(body.text || "").trim();
        if (!text) {
            sendJson(res, 400, { ok: false, error: "empty_text" });
            return;
        }
        const replyText = `哇，川川说的「${text}」太酷啦！魔法姐姐已经用羽毛笔记进许愿本啦，马上帮你变进《${body.appLabel || "青蛙舰长：星际打陨石"}》里！`;
        const entry = {
            ...body,
            id: body.id || `wish_${Date.now()}`,
            instantReplyKey: "local_mock",
            instantReplyText: replyText,
            status: "pending"
        };
        if (!memWishes.some((w) => w.id === entry.id)) {
            memWishes.push(entry);
        }
        if (!memGuard.enabled) {
            memGuard = { enabled: true, updatedAt: Date.now(), updatedBy: "chat_auto" };
        }
        sendJson(res, 200, {
            ok: true,
            aiGenerated: false,
            replyKey: "local_mock",
            replyText,
            audioBase64: "",
            guard: memGuard,
            wishes: memWishes,
            replies: memReplies,
            serverTime: Date.now()
        });
        return;
    }

    if (pathname === "/api/mailbox/sync" && req.method === "POST") {
        const raw = await readBody(req);
        const body = JSON.parse(raw.toString("utf8") || "{}");
        if (Array.isArray(body.wishes)) {
            for (const w of body.wishes) {
                if (w && w.id && !memWishes.some((x) => x.id === w.id)) {
                    memWishes.push(w);
                }
            }
        }
        sendJson(res, 200, { ok: true, wishes: memWishes, replies: memReplies, serverTime: Date.now() });
        return;
    }

    if (pathname === "/api/mailbox/status" && req.method === "POST") {
        const raw = await readBody(req);
        let body = {};
        try { body = JSON.parse(raw.toString("utf8") || "{}"); } catch (_) {}
        const status = String(body.status || "read");
        if (Array.isArray(body.ids) && ["pending", "read", "fulfilled"].includes(status)) {
            const setIds = new Set(body.ids.map(String));
            for (const w of memWishes) {
                if (setIds.has(w.id)) w.status = status;
            }
        }
        sendJson(res, 200, { ok: true, wishes: memWishes, replies: memReplies, serverTime: Date.now() });
        return;
    }

    if (pathname === "/api/mailbox/reply" && req.method === "POST") {
        const raw = await readBody(req);
        const body = JSON.parse(raw.toString("utf8") || "{}");
        memReplies.push(body);
        if (body.replyToId) {
            const ids = String(body.replyToId).split(",").map((s) => s.trim());
            for (const w of memWishes) {
                if (ids.includes(w.id)) w.status = "fulfilled";
            }
        }
        sendJson(res, 200, { ok: true, wishes: memWishes, replies: memReplies, serverTime: Date.now() });
        return;
    }

    if (pathname === "/api/mailbox/status" && req.method === "POST") {
        const raw = await readBody(req);
        let body = {};
        try { body = JSON.parse(raw.toString("utf8") || "{}"); } catch (_) {}
        const status = String(body.status || "read");
        if (Array.isArray(body.ids) && ["pending", "read", "fulfilled"].includes(status)) {
            const setIds = new Set(body.ids.map(String));
            for (const w of memWishes) {
                if (setIds.has(w.id)) w.status = status;
            }
        }
        sendJson(res, 200, { ok: true, wishes: memWishes, replies: memReplies, serverTime: Date.now() });
        return;
    }

    let relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const absPath = path.resolve(ROOT, relPath);
    if (!absPath.startsWith(ROOT)) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
    }

    let targetFile = absPath;
    if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
        targetFile = path.join(targetFile, "index.html");
    }

    if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not Found");
        return;
    }

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate"
    });
    fs.createReadStream(targetFile).pipe(res);
});

server.listen(PORT, HOST, () => {
    console.log(`🐸 川川游戏造梦工坊本地预览已启动:`);
    console.log(`   本机访问: http://127.0.0.1:${PORT}`);
    for (const ip of getLanIps()) {
        console.log(`   iPad 局域网访问: http://${ip}:${PORT}`);
    }
    console.log(`   提示: 若需体验完整真人神经网络 /api/tts 与 Workers AI，请运行 npx wrangler dev --ip 0.0.0.0 --port ${PORT}`);
});
