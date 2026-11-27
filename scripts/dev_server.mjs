/**
 * scripts/dev_server.mjs - 本地零依赖预览服务器
 * 提示：若需本地真实测试 Cloudflare Worker + /api/tts 神经网络语音，请运行：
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
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav"
};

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

const server = http.createServer((req, res) => {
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
        res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        });
        res.end(JSON.stringify({
            ok: true,
            mode: "static_dev_server",
            ttsNote: "Run `npx wrangler dev` for live Edge Neural TTS",
            timestamp: Date.now()
        }));
        return;
    }

    if (pathname === "/api/tts") {
        res.writeHead(503, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        });
        res.end(JSON.stringify({
            ok: false,
            error: "dev_server_tts_disabled_use_wrangler_dev"
        }));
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
    console.log(`   提示: 若需体验完整真人神经网络 /api/tts，请运行 npx wrangler dev --ip 0.0.0.0 --port ${PORT}`);
});
