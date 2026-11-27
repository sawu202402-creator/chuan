/**
 * worker.js - 《🐸 川川游戏造梦工坊》Cloudflare Worker
 * 职责：
 * 1. POST /api/tts：复用 Edge Neural TTS 引擎实时合成真人语音 MP3 Base64；
 * 2. GET /api/health：健康检查与可用音色列表；
 * 3. 其余静态资源交由 Cloudflare Assets 分发，并对 /version.json 与 /games/manifest.json 强制禁止缓存。
 */
import { synthesizeNeuralMp3Base64, ROLE_NEURAL_VOICES } from "./edgeTtsMod.js";

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store, no-cache, must-revalidate",
            ...CORS_HEADERS
        }
    });
}

function cleanStr(val, maxLen = 600) {
    if (val === undefined || val === null) return "";
    return String(val).trim().slice(0, maxLen);
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.pathname.startsWith("/api/") && request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        if (url.pathname === "/api/health" && request.method === "GET") {
            return jsonResponse({
                ok: true,
                service: "chuan-game-studio",
                roles: Object.keys(ROLE_NEURAL_VOICES),
                timestamp: Date.now()
            });
        }

        if (url.pathname === "/api/tts") {
            if (request.method !== "POST") {
                return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
            }
            try {
                const body = await request.json().catch(() => ({}));
                const text = cleanStr(body.text, 600);
                const rawRole = cleanStr(body.role, 32) || "magician";
                const role = Object.prototype.hasOwnProperty.call(ROLE_NEURAL_VOICES, rawRole)
                    ? rawRole
                    : "magician";

                if (!text) {
                    return jsonResponse({ ok: false, error: "empty_text" }, 400);
                }

                const audioBase64 = await synthesizeNeuralMp3Base64(text, role);
                return jsonResponse({ ok: true, audioBase64, role });
            } catch (err) {
                return jsonResponse({
                    ok: false,
                    error: String(err && err.message ? err.message : err)
                }, 503);
            }
        }

        if (env && env.ASSETS) {
            const assetResp = await env.ASSETS.fetch(request);
            if (url.pathname === "/version.json" || url.pathname === "/games/manifest.json") {
                const headers = new Headers(assetResp.headers);
                headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
                return new Response(assetResp.body, {
                    status: assetResp.status,
                    statusText: assetResp.statusText,
                    headers
                });
            }
            return assetResp;
        }

        return new Response("Not Found", { status: 404 });
    }
};
