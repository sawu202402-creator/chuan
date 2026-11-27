/**
 * worker.js - 《🐸 川川游戏造梦工坊》Cloudflare Worker
 * 职责：
 * 1. POST /api/tts：复用 Edge Neural TTS 引擎实时合成真人语音 MP3 Base64；
 * 2. POST /api/mailbox/transcribe：Cloudflare Whisper / Deepgram Nova-3 极速中文语音转文字；
 * 3. /api/mailbox & /api/mailbox/wish & /api/mailbox/reply：
 *    Workers AI 实时陪伴川川聊天 + SQLite Durable Object 持久化存储想法与“愿望已实现”回信；
 * 4. GET /api/health：健康检查；
 * 5. 其余静态资源交由 Cloudflare Assets 分发，并对 *.json 强制禁用边缘缓存确保热更新秒级生效。
 */
import { DurableObject } from "cloudflare:workers";
import { synthesizeNeuralMp3Base64, ROLE_NEURAL_VOICES } from "./edgeTtsMod.js";

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
};

const AI_MODEL_CHAIN = [
    "@cf/qwen/qwen3-30b-a3b-fp8",
    "@cf/google/gemma-3-12b-it",
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct"
];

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

function sanitizeAiReplyText(raw) {
    if (!raw) return "";
    let s = String(raw)
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .replace(/<\/?think>/gi, "")
        .replace(/[*#`~_>]/g, "")
        .replace(/\n{2,}/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    if ((s.startsWith("“") && s.endsWith("”")) || (s.startsWith('"') && s.endsWith('"'))) {
        s = s.slice(1, -1).trim();
    }
    return s.slice(0, 260);
}

function extractModelContent(res) {
    if (!res) return "";
    if (typeof res === "string") return res;
    if (typeof res.response === "string" && res.response.trim()) return res.response;
    if (Array.isArray(res.choices) && res.choices[0]?.message?.content) {
        const c = res.choices[0].message.content;
        if (typeof c === "string") return c;
        if (Array.isArray(c)) return c.map((part) => part?.text || "").join("");
    }
    if (res.result && typeof res.result.response === "string") return res.result.response;
    return "";
}

function base64ToUint8Array(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

function uint8ToBase64(u8) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < u8.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

function cleanWhisperTranscript(raw) {
    if (!raw) return "";
    let s = String(raw).trim();
    if (!s) return "";
    if (/^(字幕|谢谢观看|感谢观看|请不吝点赞|订阅|简体中文普通话|Amara\.org|Subtitles by|Thank you for watching)/i.test(s) && s.length < 24) {
        return "";
    }
    s = s.replace(/穿穿/g, "川川");
    return s.slice(0, 500);
}

async function transcribeAudioFast(aiBinding, { rawBytes = null, audioBase64 = "", contentType = "audio/webm" } = {}) {
    if (!aiBinding || typeof aiBinding.run !== "function") {
        throw new Error("ai_binding_unavailable");
    }

    let bytes = rawBytes;
    let cleanB64 = String(audioBase64 || "").replace(/^data:audio\/[^;]+;base64,/i, "").trim();

    if (bytes && bytes.byteLength > 0) {
        if (bytes.byteLength > 3_500_000) throw new Error("audio_too_large");
        cleanB64 = uint8ToBase64(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    } else if (cleanB64) {
        if (cleanB64.length > 4_500_000) throw new Error("audio_too_large");
        bytes = base64ToUint8Array(cleanB64);
    }

    if (!cleanB64 || cleanB64.length < 64) {
        return { text: "", model: "empty" };
    }

    try {
        const res = await aiBinding.run("@cf/openai/whisper-large-v3-turbo", {
            audio: cleanB64,
            language: "zh",
            task: "transcribe",
            beam_size: 5,
            condition_on_previous_text: false,
            vad_filter: false,
            initial_prompt: "简体中文普通话。"
        });
        const txt = cleanWhisperTranscript(res?.text ?? res?.result?.text ?? "");
        if (txt) {
            return { text: txt, model: "@cf/openai/whisper-large-v3-turbo" };
        }
    } catch (_) {}

    if (bytes && bytes.byteLength > 64) {
        try {
            const dgRes = await aiBinding.run("@cf/deepgram/nova-3", {
                audio: {
                    body: bytes,
                    contentType: contentType || "audio/webm"
                },
                language: "zh-CN",
                smart_format: true
            });
            const dgTxt = cleanWhisperTranscript(
                dgRes?.text ??
                dgRes?.results?.channels?.[0]?.alternatives?.[0]?.transcript ??
                ""
            );
            if (dgTxt) {
                return { text: dgTxt, model: "@cf/deepgram/nova-3" };
            }
        } catch (_) {}
    }

    const arrBytes = bytes instanceof Uint8Array ? bytes : base64ToUint8Array(cleanB64);
    const res2 = await aiBinding.run("@cf/openai/whisper", {
        audio: Array.from(arrBytes)
    });
    const txt2 = cleanWhisperTranscript(res2?.text ?? res2?.result?.text ?? "");
    return { text: txt2, model: "@cf/openai/whisper" };
}

function buildSystemPrompt({ appLabel }) {
    return [
        "你是《🐸 川川游戏造梦工坊》里温柔、风趣、充满想象力的「游戏魔法师大姐姐」，正在陪可爱的小主人【川川】聊天并一起做游戏。",
        `川川当前正在玩的卡带游戏是：【${appLabel || "青蛙舰长：星际打陨石"}】。`,
        "这座造梦工坊支持多游戏卡带架、实时画布热更新，还会把川川的天才创意真的做成可以玩的新武器、新Boss或新游戏！",
        "请严格遵守以下回复准则：",
        "1. 亲切称呼“川川”，语气元气温暖，保护孩子的想象力和好奇心。",
        "2. 如果川川是在提游戏改造点子、想加新武器/新角色/新Boss或想做一个全新游戏：先具体夸奖并顺着他的创意畅想一下有多酷，再告诉他「我已经拿魔法羽毛笔记进云端许愿本啦，马上帮你变进游戏里！」",
        "3. 如果川川是在闲聊、讲趣事或问十万个为什么（恐龙、太空、科学、动物等）：直接用生动有趣、适合小朋友听懂的语言认真回答并互动。",
        "4. 字数控制在 40 到 105 个汉字之间，纯自然口语段落，不要用星号、井号、列表或 Markdown 符号，最多带 1 到 2 个可爱表情，方便直接转成真人语音读给川川听。",
        "5. 内容 100% 健康、积极、安全。不要输出思考过程，直接输出对川川说的话。"
    ].join("\n");
}

async function generateMagicianAiReply(aiBinding, { appLabel, text, recentTurns = [] }) {
    if (!aiBinding || typeof aiBinding.run !== "function") {
        return null;
    }

    const messages = [
        { role: "system", content: buildSystemPrompt({ appLabel }) }
    ];

    for (const turn of recentTurns.slice(-6)) {
        if (turn.text) {
            messages.push({ role: "user", content: `[川川]: ${turn.text}` });
        }
        if (turn.instantReplyText) {
            messages.push({ role: "assistant", content: turn.instantReplyText });
        }
    }
    messages.push({ role: "user", content: `[川川]: ${text}` });

    for (const modelId of AI_MODEL_CHAIN) {
        try {
            const payload = {
                messages,
                max_tokens: 260,
                temperature: 0.74
            };
            if (modelId.includes("qwen3")) {
                payload.chat_template_kwargs = { enable_thinking: false };
            }
            const rawRes = await aiBinding.run(modelId, payload);
            const cleaned = sanitizeAiReplyText(extractModelContent(rawRes));
            if (cleaned && cleaned.length >= 4) {
                return { text: cleaned, model: modelId };
            }
        } catch (_) {}
    }
    return null;
}

export class MagicMailboxDO extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.env = env;
        ctx.blockConcurrencyWhile(async () => {
            this.ctx.storage.sql.exec(`
                CREATE TABLE IF NOT EXISTS kid_wishes (
                    id TEXT PRIMARY KEY,
                    kid_id TEXT NOT NULL,
                    kid_name TEXT NOT NULL,
                    kid_avatar TEXT NOT NULL,
                    app_source TEXT NOT NULL,
                    app_label TEXT NOT NULL,
                    text TEXT NOT NULL,
                    instant_reply_key TEXT DEFAULT '',
                    instant_reply_text TEXT DEFAULT '',
                    status TEXT DEFAULT 'pending',
                    created_at INTEGER NOT NULL,
                    created_str TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS magician_replies (
                    id TEXT PRIMARY KEY,
                    reply_to_id TEXT DEFAULT '',
                    target_kid TEXT DEFAULT 'chuan',
                    sender_name TEXT DEFAULT '游戏魔法师',
                    badge_title TEXT DEFAULT '✨ 魔法师回信',
                    text TEXT NOT NULL,
                    audio_url TEXT DEFAULT '',
                    created_at INTEGER NOT NULL,
                    created_str TEXT NOT NULL
                );
            `);
        });
    }

    _readAll() {
        const wishRows = this.ctx.storage.sql.exec(
            `SELECT id, kid_id AS kidId, kid_name AS kidName, kid_avatar AS kidAvatar,
                    app_source AS appSource, app_label AS appLabel, text,
                    instant_reply_key AS instantReplyKey, instant_reply_text AS instantReplyText,
                    status, created_at AS createdAt, created_str AS createdStr
             FROM kid_wishes
             ORDER BY created_at ASC
             LIMIT 200`
        ).toArray();

        const replyRows = this.ctx.storage.sql.exec(
            `SELECT id, reply_to_id AS replyToId, target_kid AS targetKid,
                    sender_name AS senderName, badge_title AS badgeTitle,
                    text, audio_url AS audioUrl, created_at AS createdAt, created_str AS createdStr
             FROM magician_replies
             ORDER BY created_at ASC
             LIMIT 200`
        ).toArray();

        return { wishes: wishRows, replies: replyRows };
    }

    _upsertWish(raw) {
        if (!raw || typeof raw !== "object") return null;
        const text = cleanStr(raw.text, 600);
        if (!text) return null;
        const now = Date.now();
        const id = cleanStr(raw.id, 80) || `wish_${now}_${Math.random().toString(36).slice(2, 7)}`;
        const kidId = cleanStr(raw.kidId, 40) || "child_chuan";
        const kidName = cleanStr(raw.kidName, 30) || "川川";
        const kidAvatar = cleanStr(raw.kidAvatar, 16) || "🐸";
        const appSource = cleanStr(raw.appSource, 48) || "frog-star-blaster";
        const appLabel = cleanStr(raw.appLabel, 48) || "青蛙舰长：星际打陨石";
        const instantReplyKey = cleanStr(raw.instantReplyKey, 48);
        const instantReplyText = cleanStr(raw.instantReplyText, 600);
        const createdAt = Number(raw.createdAt) > 0 ? Math.floor(Number(raw.createdAt)) : now;
        const createdStr = cleanStr(raw.createdStr, 32) || new Date(createdAt).toISOString().slice(5, 16).replace("T", " ");

        this.ctx.storage.sql.exec(
            `INSERT INTO kid_wishes
                (id, kid_id, kid_name, kid_avatar, app_source, app_label, text, instant_reply_key, instant_reply_text, status, created_at, created_str)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
             ON CONFLICT(id) DO UPDATE SET
                instant_reply_key = CASE WHEN excluded.instant_reply_key != '' THEN excluded.instant_reply_key ELSE kid_wishes.instant_reply_key END,
                instant_reply_text = CASE WHEN excluded.instant_reply_text != '' THEN excluded.instant_reply_text ELSE kid_wishes.instant_reply_text END`,
            id, kidId, kidName, kidAvatar, appSource, appLabel, text, instantReplyKey, instantReplyText, createdAt, createdStr
        );

        this.ctx.storage.sql.exec(
            `DELETE FROM kid_wishes WHERE id NOT IN (
                SELECT id FROM kid_wishes ORDER BY created_at DESC LIMIT 200
            )`
        );
        return { id, kidId, kidName, kidAvatar, appSource, appLabel, text, instantReplyKey, instantReplyText, createdAt, createdStr };
    }

    async fetch(request) {
        const url = new URL(request.url);
        const pathname = url.pathname;

        if (request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        try {
            if (request.method === "GET" && (pathname === "/api/mailbox" || pathname === "/api/mailbox/")) {
                const { wishes, replies } = this._readAll();
                return jsonResponse({ ok: true, wishes, replies, serverTime: Date.now() });
            }

            if (request.method === "POST" && pathname === "/api/mailbox/wish") {
                const body = await request.json().catch(() => ({}));
                const text = cleanStr(body.text, 600);
                if (!text) {
                    return jsonResponse({ ok: false, error: "empty_text" }, 400);
                }

                const appLabel = cleanStr(body.appLabel, 48) || "青蛙舰长：星际打陨石";
                const prevData = this._readAll();

                let replyKey = cleanStr(body.fallbackReplyKey || body.instantReplyKey, 48) || "preset";
                let replyText = cleanStr(body.fallbackReplyText || body.instantReplyText, 600);
                let aiGenerated = false;
                let aiModel = "";
                let audioBase64 = "";

                const aiRes = await generateMagicianAiReply(this.env?.AI, {
                    appLabel,
                    text,
                    recentTurns: prevData.wishes.slice(-6)
                });

                if (aiRes && aiRes.text) {
                    replyKey = "ai_live";
                    replyText = aiRes.text;
                    aiGenerated = true;
                    aiModel = aiRes.model;
                } else if (!replyText) {
                    replyText = `哇，川川的这个想法太棒啦！我已经拿魔法羽毛笔记进云端许愿本，等一会儿就变进《${appLabel}》里给你玩！`;
                }

                try {
                    audioBase64 = await synthesizeNeuralMp3Base64(replyText, "magician");
                } catch (_) {
                    audioBase64 = "";
                }

                this._upsertWish({
                    ...body,
                    instantReplyKey: replyKey,
                    instantReplyText: replyText
                });

                const { wishes, replies } = this._readAll();
                return jsonResponse({
                    ok: true,
                    aiGenerated,
                    aiModel,
                    replyKey,
                    replyText,
                    audioBase64,
                    wishes,
                    replies,
                    serverTime: Date.now()
                });
            }

            if (request.method === "POST" && pathname === "/api/mailbox/sync") {
                const body = await request.json().catch(() => ({}));
                if (Array.isArray(body.wishes)) {
                    for (const w of body.wishes.slice(0, 50)) {
                        this._upsertWish(w);
                    }
                }
                const { wishes, replies } = this._readAll();
                return jsonResponse({ ok: true, wishes, replies, serverTime: Date.now() });
            }

            if (request.method === "POST" && pathname === "/api/mailbox/reply") {
                const body = await request.json().catch(() => ({}));
                const text = cleanStr(body.text, 1000);
                if (!text) {
                    return jsonResponse({ ok: false, error: "empty_reply_text" }, 400);
                }
                const now = Date.now();
                const id = cleanStr(body.id, 80) || `reply_${now}`;
                const replyToId = cleanStr(body.replyToId, 200);
                const targetKid = cleanStr(body.targetKid, 32) || "chuan";
                const senderName = cleanStr(body.senderName, 32) || "游戏魔法师";
                const badgeTitle = cleanStr(body.badgeTitle, 48) || "🎉 愿望已实现！";
                const audioUrl = cleanStr(body.audioUrl, 240);
                const createdAt = Number(body.createdAt) > 0 ? Math.floor(Number(body.createdAt)) : now;
                const createdStr = cleanStr(body.createdStr, 32) || new Date(createdAt).toISOString().slice(5, 16).replace("T", " ");

                this.ctx.storage.sql.exec(
                    `INSERT INTO magician_replies
                        (id, reply_to_id, target_kid, sender_name, badge_title, text, audio_url, created_at, created_str)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(id) DO UPDATE SET
                        reply_to_id = excluded.reply_to_id,
                        target_kid = excluded.target_kid,
                        badge_title = excluded.badge_title,
                        text = excluded.text,
                        audio_url = excluded.audio_url`,
                    id, replyToId, targetKid, senderName, badgeTitle, text, audioUrl, createdAt, createdStr
                );

                if (replyToId) {
                    const ids = replyToId.split(",").map((s) => s.trim()).filter(Boolean);
                    for (const wid of ids) {
                        this.ctx.storage.sql.exec(`UPDATE kid_wishes SET status = 'fulfilled' WHERE id = ?`, wid);
                    }
                }

                const { wishes, replies } = this._readAll();
                return jsonResponse({ ok: true, wishes, replies, serverTime: Date.now() });
            }

            if (request.method === "POST" && pathname === "/api/mailbox/status") {
                const body = await request.json().catch(() => ({}));
                const status = cleanStr(body.status, 24);
                if (Array.isArray(body.ids) && ["pending", "read", "fulfilled"].includes(status)) {
                    for (const wid of body.ids.slice(0, 100)) {
                        this.ctx.storage.sql.exec(`UPDATE kid_wishes SET status = ? WHERE id = ?`, status, cleanStr(wid, 80));
                    }
                }
                if (Array.isArray(body.deleteIds)) {
                    for (const wid of body.deleteIds.slice(0, 100)) {
                        this.ctx.storage.sql.exec(`DELETE FROM kid_wishes WHERE id = ?`, cleanStr(wid, 80));
                    }
                }
                const { wishes, replies } = this._readAll();
                return jsonResponse({ ok: true, wishes, replies, serverTime: Date.now() });
            }

            return jsonResponse({ ok: false, error: "not_found" }, 404);
        } catch (err) {
            return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
        }
    }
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
                hasMailbox: Boolean(env && env.MAGIC_MAILBOX),
                hasAi: Boolean(env && env.AI),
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

        if (url.pathname.startsWith("/api/mailbox")) {
            if (request.method === "POST" && url.pathname === "/api/mailbox/transcribe") {
                try {
                    const ctype = (request.headers.get("content-type") || "").toLowerCase();
                    let result;
                    if (ctype.includes("application/json")) {
                        const body = await request.json().catch(() => ({}));
                        result = await transcribeAudioFast(env?.AI, { audioBase64: body.audioBase64 });
                    } else {
                        const ab = await request.arrayBuffer();
                        result = await transcribeAudioFast(env?.AI, {
                            rawBytes: new Uint8Array(ab),
                            contentType: ctype || "audio/webm"
                        });
                    }
                    return jsonResponse({ ok: true, text: result.text, model: result.model });
                } catch (err) {
                    return jsonResponse({
                        ok: false,
                        error: String(err && err.message ? err.message : err)
                    }, 500);
                }
            }

            if (env && env.MAGIC_MAILBOX) {
                const id = env.MAGIC_MAILBOX.idFromName("chuan-game-studio-room-v1");
                const stub = env.MAGIC_MAILBOX.get(id);
                return stub.fetch(request);
            }
            return jsonResponse({ ok: false, error: "mailbox_binding_unavailable" }, 503);
        }

        if (env && env.ASSETS) {
            const assetResp = await env.ASSETS.fetch(request);
            if (url.pathname === "/version.json" || url.pathname === "/games/manifest.json" || url.pathname.endsWith(".json")) {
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
