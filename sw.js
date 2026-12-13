/**
 * sw.js - 《🐸 川川游戏造梦工坊》轻量离线缓存 Service Worker
 * 策略：
 * 1. /api/* 与非 GET 请求直接走网络（绝不缓存动态交互）；
 * 2. /version.json、/games/manifest.json 与 HTML/JS/CSS 采用网络优先（在线确保热更新即时生效，离线兜底可玩）；
 * 3. 游戏图片/WebP 素材采用缓存优先 + 后台静默更新，加速 iPad 二次进入与离线畅玩。
 */
const CACHE_NAME = "chuan-studio-v3-10-0";
const PRECACHE_URLS = [
    "/",
    "/index.html",
    "/shared/studio.css",
    "/shared/studio.js",
    "/shared/magicMailbox.js",
    "/shared/chuanGameKit.js",
    "/games/manifest.json",
    "/version.json",
    "/shared/assets/magician_avatar.webp"
];

function cacheKeyForAppShell(url) {
    return url.pathname || "/";
}

function isStaticImageAsset(pathname) {
    return (
        pathname.startsWith("/shared/assets/") ||
        /^\/games\/[^/]+\/assets\//.test(pathname) ||
        /\.(webp|png|jpe?g|gif|svg|ico)$/i.test(pathname)
    );
}

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            await Promise.allSettled(
                PRECACHE_URLS.map(async (u) => {
                    try {
                        const res = await fetch(u, { cache: "no-store" });
                        if (res && res.ok) {
                            await cache.put(u, res);
                        }
                    } catch (_) {}
                })
            );
        }).then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (!request || request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/")) return;

    if (isStaticImageAsset(url.pathname)) {
        event.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cached = await cache.match(url.pathname);
                const networkPromise = fetch(request)
                    .then((resp) => {
                        if (resp && resp.ok && resp.type === "basic") {
                            cache.put(url.pathname, resp.clone()).catch(() => {});
                        }
                        return resp;
                    })
                    .catch(() => null);

                if (cached) {
                    event.waitUntil(networkPromise);
                    return cached;
                }
                const fresh = await networkPromise;
                return fresh || new Response("", { status: 504, statusText: "Offline" });
            })
        );
        return;
    }

    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const key = cacheKeyForAppShell(url);
            try {
                const fresh = await fetch(request);
                if (fresh && fresh.ok && fresh.type === "basic") {
                    cache.put(key, fresh.clone()).catch(() => {});
                }
                return fresh;
            } catch (_) {
                const cached = await cache.match(key);
                if (cached) return cached;
                if (url.pathname === "/" || url.pathname === "") {
                    const fallback = await cache.match("/index.html");
                    if (fallback) return fallback;
                }
                return new Response("Offline", { status: 503, statusText: "Offline" });
            }
        })
    );
});
