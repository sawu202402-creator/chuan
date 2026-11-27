/**
 * 《🌌 星际黑洞大冒险》
 * 响应川川的太空愿望：绕过巨大的彩色行星与会移动的小行星，收集星星，冲进神秘黑洞传送门！
 */
(function () {
    "use strict";

    const GAME_ID = "blackhole-voyage";
    const ASSET_BASE = "/games/blackhole-voyage/assets";
    const Kit = window.ChuanGameKit;
    if (!Kit) {
        throw new Error("ChuanGameKit not loaded");
    }

    const canvas = document.getElementById("gameCanvas");
    const controlsLayer = document.getElementById("controlsLayer");
    const startOverlay = document.getElementById("startOverlay");
    const gameOverOverlay = document.getElementById("gameOverOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");
    const startBtn = document.getElementById("startBtn");
    const restartBtn = document.getElementById("restartBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");

    const levelText = document.getElementById("levelText");
    const scoreText = document.getElementById("scoreText");
    const starsText = document.getElementById("starsText");
    const distText = document.getElementById("distText");
    const heartsText = document.getElementById("heartsText");

    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");
    const finalLevelText = document.getElementById("finalLevelText");
    const gameOverTitle = document.getElementById("gameOverTitle");
    const gameOverSubtitle = document.getElementById("gameOverSubtitle");

    const audio = Kit.createAudio();
    const storage = Kit.createStorage(GAME_ID);
    const stage = Kit.createCanvasStage(canvas);

    const assets = Kit.createAssetLoader({
        bg_cosmos: `${ASSET_BASE}/bg_cosmos.webp`,
        ship_explorer: `${ASSET_BASE}/ship_explorer.png`,
        blackhole_portal: `${ASSET_BASE}/blackhole_portal.png`,
        planet_ringed: `${ASSET_BASE}/planet_ringed.png`,
        planet_lava: `${ASSET_BASE}/planet_lava.png`,
        planet_ice: `${ASSET_BASE}/planet_ice.png`,
        asteroid_drifter: `${ASSET_BASE}/asteroid_drifter.png`,
        star_collectible: `${ASSET_BASE}/star_collectible.png`,
        vfx_boost: `${ASSET_BASE}/vfx_boost.png`,
        vfx_shield: "/shared/assets/vfx_shield.webp",
        vfx_explosion: "/shared/assets/vfx_explosion.webp"
    });

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.12,
        buttons: [
            { id: "boost", label: "加速", icon: "💨", color: "#22c55e", size: "lg", holdable: true, key: "Space" },
            { id: "shield", label: "护盾", icon: "🛡️", color: "#38bdf8", size: "md", key: "KeyJ" }
        ]
    });

    const MAX_HEARTS = 5;
    const SHIELD_COOLDOWN = 6.0;
    const SHIELD_DURATION = 3.0;

    const initialHighScore = storage.getHighScore();
    const state = {
        phase: "start",
        manualPaused: false,
        drawerPaused: false,
        level: 1,
        score: 0,
        highScore: initialHighScore,
        savedHighScore: initialHighScore,
        hearts: MAX_HEARTS,
        starsCollected: 0,
        totalLevelStars: 6,
        totalStarsEver: 0,
        boostEnergy: 100,
        isBoosting: false,
        shieldCooldown: 0,
        shieldTimer: 0,
        invulnTimer: 0,
        warpTimer: 0,
        worldW: 640,
        worldH: 1560,
        camX: 0,
        camY: 0,
        time: 0,
        frameCount: 0,
        player: {
            x: 320,
            y: 1400,
            vx: 0,
            vy: 0,
            angle: 0,
            radius: 24
        },
        blackhole: {
            x: 320,
            y: 160,
            radius: 66
        },
        planets: [],
        asteroids: [],
        stars: [],
        effects: [],
        trail: [],
        popups: [],
        vortexSparks: []
    };

    const hudCache = {
        level: "",
        score: "",
        stars: "",
        dist: "",
        hearts: ""
    };

    function createGlowTexture(innerColor, outerColor, size = 72) {
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const gctx = c.getContext("2d");
        if (!gctx) return c;
        const half = size * 0.5;
        const grad = gctx.createRadialGradient(half, half, size * 0.06, half, half, half);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(1, outerColor);
        gctx.fillStyle = grad;
        gctx.beginPath();
        gctx.arc(half, half, half, 0, Math.PI * 2);
        gctx.fill();
        return c;
    }

    const starGlowTex = createGlowTexture("rgba(253, 224, 71, 0.38)", "rgba(253, 224, 71, 0)", 72);

    function syncPauseState() {
        const paused = state.phase === "playing" && (state.manualPaused || state.drawerPaused);
        if (paused) stage.pause();
        else stage.resume();
        if (pauseOverlay) {
            pauseOverlay.classList.toggle("is-hidden", !(state.phase === "playing" && state.manualPaused));
        }
        if (pauseBtn) {
            pauseBtn.textContent = paused ? "▶️" : "⏸️";
            pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
        }
    }

    const bridge = Kit.createStudioBridge(GAME_ID, audio, stage, {
        onExternalPause(flag) {
            state.drawerPaused = Boolean(flag);
            syncPauseState();
        }
    });

    function persistHighScoreIfNeeded() {
        if (state.score > state.savedHighScore) {
            const res = storage.submitScore(state.score);
            state.savedHighScore = res.highScore;
            state.highScore = res.highScore;
        }
    }

    function buildLevel(lvl) {
        const { width, height } = stage.getSize();
        state.worldW = Math.max(width, 640);
        state.worldH = 1400 + lvl * 160;
        state.starsCollected = 0;

        state.player.x = state.worldW * 0.5;
        state.player.y = state.worldH - 140;
        state.player.vx = 0;
        state.player.vy = 0;
        state.player.angle = 0;

        state.blackhole.x = state.worldW * (0.28 + Math.random() * 0.44);
        state.blackhole.y = 155;
        state.blackhole.radius = 66;

        // 创建超大行星（交替分布于左右与中间走廊，留足绕行空间）
        state.planets = [];
        const planetKinds = ["planet_ringed", "planet_lava", "planet_ice"];
        const planetCount = 4 + Math.min(5, lvl);
        const startY = state.worldH - 360;
        const endY = 330;
        const spanY = Math.max(400, startY - endY);

        for (let i = 0; i < planetCount; i++) {
            const frac = (i + 0.5) / planetCount;
            const py = startY - frac * spanY + (Math.random() - 0.5) * 45;
            const lane = i % 3;
            let px;
            if (lane === 0) px = state.worldW * (0.22 + Math.random() * 0.14);
            else if (lane === 1) px = state.worldW * (0.64 + Math.random() * 0.14);
            else px = state.worldW * (0.42 + Math.random() * 0.16);

            const radius = 52 + Math.random() * 24;
            state.planets.push({
                kind: planetKinds[i % planetKinds.length],
                x: px,
                y: py,
                radius,
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.18 + Math.random() * 0.22)
            });
        }

        // 创建会移动的小行星（巡逻漂移 + 环绕行星）
        state.asteroids = [];
        const astCount = 6 + Math.min(10, lvl * 2);
        const minAstSpeed = 62 + lvl * 12;

        for (let i = 0; i < astCount; i++) {
            const radius = 22 + Math.random() * 8;
            const useOrbit = i % 3 === 0 && state.planets.length > 0;
            if (useOrbit) {
                const host = state.planets[i % state.planets.length];
                const orbitR = host.radius + radius + 54 + Math.random() * 26;
                const ang = Math.random() * Math.PI * 2;
                state.asteroids.push({
                    mode: "orbit",
                    host,
                    orbitR,
                    ang,
                    angSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.85 + Math.min(1.1, lvl * 0.12)),
                    x: host.x + Math.cos(ang) * orbitR,
                    y: host.y + Math.sin(ang) * orbitR,
                    vx: 0,
                    vy: 0,
                    radius,
                    rot: Math.random() * Math.PI * 2,
                    rotSpeed: (Math.random() - 0.5) * 3.0
                });
            } else {
                let ax = 60 + Math.random() * (state.worldW - 120);
                let ay = 260 + Math.random() * (state.worldH - 540);
                if (Math.hypot(ax - state.player.x, ay - state.player.y) < 180) {
                    ay -= 200;
                }
                const ang = Math.random() * Math.PI * 2;
                const spd = minAstSpeed + Math.random() * 45;
                state.asteroids.push({
                    mode: "patrol",
                    x: ax,
                    y: ay,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd * 0.65,
                    radius,
                    rot: Math.random() * Math.PI * 2,
                    rotSpeed: (Math.random() - 0.5) * 3.2
                });
            }
        }

        // 放置可收集的金星星（远离行星内部，引导绕行路线）
        state.stars = [];
        const starTargetCount = 6 + Math.min(6, lvl);
        state.totalLevelStars = starTargetCount;
        let attempts = 0;
        while (state.stars.length < starTargetCount && attempts < 140) {
            attempts += 1;
            const frac = (state.stars.length + 0.5) / starTargetCount;
            const sx = 64 + Math.random() * (state.worldW - 128);
            const sy = (state.worldH - 270) - frac * (state.worldH - 490);
            const hitsPlanet = state.planets.some((pl) => Math.hypot(sx - pl.x, sy - pl.y) < pl.radius + 36);
            if (hitsPlanet) continue;
            state.stars.push({
                x: sx,
                y: sy,
                radius: 19,
                bob: Math.random() * Math.PI * 2
            });
        }
        state.totalLevelStars = state.stars.length;

        state.vortexSparks = [];
        for (let i = 0; i < 22; i++) {
            state.vortexSparks.push({
                ang: Math.random() * Math.PI * 2,
                dist: 35 + Math.random() * 85,
                spd: 1.8 + Math.random() * 2.2,
                size: 8 + Math.random() * 8
            });
        }

        state.camX = Math.max(0, Math.min(state.worldW - width, state.player.x - width * 0.5));
        state.camY = Math.max(0, Math.min(state.worldH - height, state.player.y - height * 0.65));
    }

    function updateHud() {
        const lStr = String(state.level);
        if (hudCache.level !== lStr) {
            hudCache.level = lStr;
            levelText.textContent = lStr;
        }
        const sStr = String(state.score);
        if (hudCache.score !== sStr) {
            hudCache.score = sStr;
            scoreText.textContent = sStr;
        }
        const stStr = `${state.starsCollected}/${state.totalLevelStars}`;
        if (hudCache.stars !== stStr) {
            hudCache.stars = stStr;
            starsText.textContent = stStr;
        }
        const distPx = Math.max(0, Math.hypot(state.player.x - state.blackhole.x, state.player.y - state.blackhole.y) - 40);
        const dStr = String(Math.round(distPx * 0.45));
        if (hudCache.dist !== dStr) {
            hudCache.dist = dStr;
            distText.textContent = dStr;
        }
        const hStr = "❤️".repeat(Math.max(0, state.hearts)) + "🤍".repeat(Math.max(0, MAX_HEARTS - state.hearts));
        if (hudCache.hearts !== hStr) {
            hudCache.hearts = hStr;
            heartsText.textContent = hStr;
        }
        controls.setCharge("boost", state.boostEnergy / 100);
        controls.setCooldown("shield", state.shieldCooldown, SHIELD_COOLDOWN);
    }

    function addPopup(x, y, text, color = "#fde047") {
        state.popups.push({ x, y, text, color, life: 1.0, maxLife: 1.0 });
    }

    function spawnBurst(x, y, scale = 1.0) {
        state.effects.push({
            x,
            y,
            scale: 0.35 * scale,
            maxScale: 1.3 * scale,
            rot: Math.random() * Math.PI * 2,
            life: 0.42,
            maxLife: 0.42
        });
    }

    function startGame() {
        audio.unlock();
        audio.playButton();
        state.phase = "playing";
        state.manualPaused = false;
        state.drawerPaused = false;
        state.level = 1;
        state.score = 0;
        state.hearts = MAX_HEARTS;
        state.totalStarsEver = 0;
        state.boostEnergy = 100;
        state.isBoosting = false;
        state.shieldCooldown = 0;
        state.shieldTimer = 1.5;
        state.invulnTimer = 1.2;
        state.warpTimer = 0;
        state.effects = [];
        state.trail = [];
        state.popups = [];

        buildLevel(1);
        startOverlay.classList.add("is-hidden");
        gameOverOverlay.classList.add("is-hidden");
        controls.setVisible(true);
        syncPauseState();
        updateHud();
        addPopup(state.player.x, state.player.y - 46, "绕开大小行星，冲向黑洞吧！", "#c084fc");
    }

    function finishGame() {
        state.phase = "gameover";
        state.manualPaused = false;
        state.drawerPaused = false;
        state.isBoosting = false;
        audio.playGameOver();
        const res = storage.submitScore(state.score);
        state.savedHighScore = res.highScore;
        state.highScore = res.highScore;

        finalScoreText.textContent = String(res.score);
        finalHighScoreText.textContent = String(res.highScore);
        finalLevelText.textContent = String(state.level);

        if (res.isNewRecord && res.score > 0) {
            gameOverTitle.textContent = "🎉 黑洞探险新纪录！";
            gameOverSubtitle.textContent = "川川太厉害啦，已经穿越了好几片神秘星域！";
            bridge.speak(`太棒啦川川！你在星际黑洞大冒险打出了${res.score}分的新纪录！`, "frog");
        } else {
            gameOverTitle.textContent = "🌟 勇敢的小青蛙宇航员！";
            gameOverSubtitle.textContent = "再开一次护盾绕开小行星，就能顺利冲进黑洞啦！";
        }
        gameOverOverlay.classList.remove("is-hidden");
        syncPauseState();
        updateHud();
    }

    controls.onButtonPress("shield", () => {
        audio.unlock();
        if (state.phase !== "playing" || state.shieldCooldown > 0) return;
        state.shieldCooldown = SHIELD_COOLDOWN;
        state.shieldTimer = SHIELD_DURATION;
        audio.playShield();
        spawnBurst(state.player.x, state.player.y, 0.8);
        addPopup(state.player.x, state.player.y - 46, "能量护盾开启！", "#7dd3fc");
        updateHud();
    });

    controls.onButtonPress("boost", () => audio.unlock());
    startBtn.addEventListener("click", startGame);
    restartBtn.addEventListener("click", startGame);
    if (pauseBtn) {
        pauseBtn.addEventListener("click", () => {
            if (state.phase !== "playing") return;
            audio.unlock();
            audio.playButton();
            state.manualPaused = !state.manualPaused;
            syncPauseState();
        });
    }
    if (resumeBtn) {
        resumeBtn.addEventListener("click", () => {
            audio.unlock();
            audio.playButton();
            state.manualPaused = false;
            syncPauseState();
        });
    }
    window.addEventListener("pagehide", persistHighScoreIfNeeded);

    function bumpPlayer(sourceX, sourceY, message) {
        const p = state.player;
        const ang = Math.atan2(p.y - sourceY, p.x - sourceX);
        p.vx = Math.cos(ang) * 260;
        p.vy = Math.sin(ang) * 260;
        p.x += Math.cos(ang) * 14;
        p.y += Math.sin(ang) * 14;

        if (state.shieldTimer > 0) {
            audio.playHit();
            spawnBurst((p.x + sourceX) * 0.5, (p.y + sourceY) * 0.5, 0.7);
            addPopup(p.x, p.y - 36, "护盾弹开啦！", "#7dd3fc");
            return;
        }
        if (state.invulnTimer > 0) return;

        state.hearts -= 1;
        state.invulnTimer = 1.5;
        audio.playHurt();
        stage.triggerShake(10, 0.25);
        spawnBurst(p.x, p.y, 1.0);
        addPopup(p.x, p.y - 40, message, "#fca5a5");

        if (state.hearts <= 0) {
            state.hearts = 0;
            finishGame();
        }
        updateHud();
    }

    function updateGame(dt, size) {
        const { width, height } = size;
        state.time += dt;
        state.frameCount += 1;

        for (const pl of state.planets) {
            pl.rot += pl.rotSpeed * dt;
        }
        for (const sp of state.vortexSparks) {
            sp.ang += sp.spd * dt;
            sp.dist -= 24 * dt;
            if (sp.dist < 14) sp.dist = 95;
        }

        if (state.phase !== "playing") return;

        if (state.shieldCooldown > 0) state.shieldCooldown = Math.max(0, state.shieldCooldown - dt);
        if (state.shieldTimer > 0) state.shieldTimer = Math.max(0, state.shieldTimer - dt);
        if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);

        // 穿越黑洞过关动画
        if (state.warpTimer > 0) {
            state.warpTimer -= dt;
            const p = state.player;
            p.x += (state.blackhole.x - p.x) * Math.min(1, dt * 7);
            p.y += (state.blackhole.y - p.y) * Math.min(1, dt * 7);
            p.angle += dt * 11;
            if (state.warpTimer <= 0) {
                const bonus = 200 + state.starsCollected * 25;
                state.score += bonus;
                if (state.score > state.highScore) state.highScore = state.score;
                persistHighScoreIfNeeded();
                if (state.hearts < MAX_HEARTS) state.hearts += 1;
                state.level += 1;
                buildLevel(state.level);
                addPopup(state.player.x, state.player.y - 50, `穿越黑洞！第 ${state.level} 星域 +${bonus}`, "#fde047");
                updateHud();
            }
            return;
        }

        // 加速喷射能量与移动控制（支持单按加速键沿船头方向自动冲刺）
        const vec = controls.getVector();
        const isBoosting = controls.isPressed("boost") && state.boostEnergy > 4;
        state.isBoosting = isBoosting;
        if (isBoosting) {
            state.boostEnergy = Math.max(0, state.boostEnergy - 42 * dt);
        } else {
            state.boostEnergy = Math.min(100, state.boostEnergy + 24 * dt);
        }

        const p = state.player;
        const speed = isBoosting ? 445 : 275;
        if (vec.magnitude > 0.05) {
            const targetVx = vec.x * speed;
            const targetVy = vec.y * speed;
            p.vx += (targetVx - p.vx) * Math.min(1, dt * 9);
            p.vy += (targetVy - p.vy) * Math.min(1, dt * 9);
            const targetAngle = Math.atan2(vec.y, vec.x) + Math.PI * 0.5;
            let diff = targetAngle - p.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            p.angle += diff * Math.min(1, dt * 12);
        } else if (isBoosting) {
            const bx = Math.sin(p.angle);
            const by = -Math.cos(p.angle);
            p.vx += (bx * speed - p.vx) * Math.min(1, dt * 9);
            p.vy += (by * speed - p.vy) * Math.min(1, dt * 9);
        } else {
            p.vx *= Math.pow(0.08, dt);
            p.vy *= Math.pow(0.08, dt);
        }

        // 巨大行星轻微引力牵引感
        for (const pl of state.planets) {
            const dx = pl.x - p.x;
            const dy = pl.y - p.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pullRange = pl.radius + 78;
            if (dist < pullRange && dist > pl.radius) {
                const pull = (1 - dist / pullRange) * 70;
                p.vx += (dx / dist) * pull * dt;
                p.vy += (dy / dist) * pull * dt;
            }
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.x = Math.max(p.radius + 10, Math.min(state.worldW - p.radius - 10, p.x));
        p.y = Math.max(p.radius + 16, Math.min(state.worldH - p.radius - 16, p.y));

        if (isBoosting && state.frameCount % 3 === 0) {
            state.trail.push({
                x: p.x - Math.sin(p.angle) * 26,
                y: p.y + Math.cos(p.angle) * 26,
                rot: p.angle,
                life: 0.28,
                maxLife: 0.28
            });
        }

        // 更新会动的小行星并检测碰撞
        for (const a of state.asteroids) {
            a.rot += a.rotSpeed * dt;
            if (a.mode === "orbit" && a.host) {
                a.ang += a.angSpeed * dt;
                a.x = a.host.x + Math.cos(a.ang) * a.orbitR;
                a.y = a.host.y + Math.sin(a.ang) * a.orbitR;
            } else {
                a.x += a.vx * dt;
                a.y += a.vy * dt;
                if (a.x < a.radius + 12 && a.vx < 0) a.vx *= -1;
                if (a.x > state.worldW - a.radius - 12 && a.vx > 0) a.vx *= -1;
                if (a.y < 230 && a.vy < 0) a.vy *= -1;
                if (a.y > state.worldH - 220 && a.vy > 0) a.vy *= -1;
            }
            if (Math.hypot(p.x - a.x, p.y - a.y) < p.radius + a.radius * 0.82) {
                bumpPlayer(a.x, a.y, "撞到调皮小行星啦！");
                if (state.phase !== "playing") return;
            }
        }

        // 检测巨大行星碰撞（必须绕过去）
        for (const pl of state.planets) {
            if (Math.hypot(p.x - pl.x, p.y - pl.y) < p.radius + pl.radius * 0.86) {
                bumpPlayer(pl.x, pl.y, "差点撞上大行星，快绕过去！");
                if (state.phase !== "playing") return;
            }
        }

        // 收集金星星
        for (let i = state.stars.length - 1; i >= 0; i--) {
            const st = state.stars[i];
            st.bob += dt * 4.5;
            if (Math.hypot(p.x - st.x, p.y - st.y) <= p.radius + st.radius + 8) {
                state.stars.splice(i, 1);
                state.starsCollected += 1;
                state.totalStarsEver += 1;
                state.score += 50;
                if (state.score > state.highScore) state.highScore = state.score;
                audio.playPickup();
                spawnBurst(st.x, st.y, 0.7);
                addPopup(st.x, st.y - 12, "+50 星星!", "#fde047");
            }
        }

        // 抵达神秘黑洞传送门
        const bhDist = Math.hypot(p.x - state.blackhole.x, p.y - state.blackhole.y);
        if (bhDist < 120) {
            const pull = (1 - bhDist / 120) * 190;
            p.x += ((state.blackhole.x - p.x) / (bhDist || 1)) * pull * dt;
            p.y += ((state.blackhole.y - p.y) / (bhDist || 1)) * pull * dt;
        }
        if (bhDist < 42) {
            state.warpTimer = 0.85;
            audio.playLevelUp();
            stage.triggerShake(8, 0.35);
            spawnBurst(state.blackhole.x, state.blackhole.y, 1.9);
            addPopup(state.blackhole.x, state.blackhole.y - 36, "进入神秘黑洞！时空跳跃！", "#c084fc");
        }

        // 平滑跟随镜头
        const targetCamX = Math.max(0, Math.min(state.worldW - width, p.x - width * 0.5));
        const targetCamY = Math.max(0, Math.min(state.worldH - height, p.y - height * 0.6));
        state.camX += (targetCamX - state.camX) * Math.min(1, dt * 7);
        state.camY += (targetCamY - state.camY) * Math.min(1, dt * 7);

        for (let i = state.trail.length - 1; i >= 0; i--) {
            state.trail[i].life -= dt;
            if (state.trail[i].life <= 0) state.trail.splice(i, 1);
        }
        for (let i = state.effects.length - 1; i >= 0; i--) {
            state.effects[i].life -= dt;
            if (state.effects[i].life <= 0) state.effects.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            state.popups[i].y -= 38 * dt;
            state.popups[i].life -= dt;
            if (state.popups[i].life <= 0) state.popups.splice(i, 1);
        }

        updateHud();
    }

    function drawSprite(ctx, img, x, y, w, h, rot = 0, alpha = 1) {
        if (!img) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        if (rot !== 0) ctx.rotate(rot);
        ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    function renderBackdrop(ctx, width, height) {
        const bg = assets.get("bg_cosmos");
        if (!bg) {
            ctx.fillStyle = "#070922";
            ctx.fillRect(0, 0, width, height);
            return;
        }
        const tileW = Math.max(width, state.worldW);
        const tileH = Math.max(height, Math.round(tileW * (bg.height / bg.width)));
        const parallaxX = -state.camX * 0.35;
        const scrollY = -state.camY * 0.45;
        const cycle = tileH * 2;
        const offsetY = ((scrollY % cycle) + cycle) % cycle - cycle;

        for (let y = offsetY; y < height + tileH; y += tileH) {
            const idx = Math.round((y - offsetY) / tileH);
            const mirrored = Math.abs(idx) % 2 === 1;
            ctx.save();
            if (mirrored) {
                ctx.translate(parallaxX, y + tileH);
                ctx.scale(1, -1);
                ctx.drawImage(bg, 0, 0, tileW, tileH);
            } else {
                ctx.drawImage(bg, parallaxX, y, tileW, tileH);
            }
            ctx.restore();
        }
    }

    function renderGame(ctx, size) {
        const { width, height } = size;
        const shake = stage.getShakeOffset();

        ctx.save();
        ctx.translate(shake.x, shake.y);

        renderBackdrop(ctx, width, height);

        ctx.save();
        ctx.translate(-state.camX, -state.camY);

        // 1. 神秘黑洞传送门与吸入星尘
        const bh = state.blackhole;
        const bhImg = assets.get("blackhole_portal");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        drawSprite(ctx, bhImg, bh.x, bh.y, 190, 190, state.time * 1.35, 0.96);
        const starImg = assets.get("star_collectible");
        for (const sp of state.vortexSparks) {
            const sx = bh.x + Math.cos(sp.ang) * sp.dist;
            const sy = bh.y + Math.sin(sp.ang) * sp.dist;
            drawSprite(ctx, starImg, sx, sy, sp.size, sp.size, sp.ang, Math.min(1, sp.dist / 45));
        }
        ctx.restore();

        // 2. 巨大彩色行星与轨道光环
        for (const pl of state.planets) {
            ctx.save();
            ctx.strokeStyle = "rgba(192, 132, 252, 0.22)";
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, pl.radius + 36, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            const pImg = assets.get(pl.kind);
            const drawSz = pl.kind === "planet_ringed" ? pl.radius * 2.55 : pl.radius * 2.18;
            drawSprite(ctx, pImg, pl.x, pl.y, drawSz, drawSz, pl.rot);
        }

        // 3. 可收集金星星（复用预渲染光晕贴图）
        for (const st of state.stars) {
            const bobY = st.y + Math.sin(st.bob) * 5;
            const glowR = st.radius * 1.6;
            ctx.drawImage(starGlowTex, st.x - glowR, bobY - glowR, glowR * 2, glowR * 2);
            drawSprite(ctx, starImg, st.x, bobY, st.radius * 2.1, st.radius * 2.1, Math.sin(st.bob) * 0.2);
        }

        // 4. 会移动的小行星
        const astImg = assets.get("asteroid_drifter");
        for (const a of state.asteroids) {
            drawSprite(ctx, astImg, a.x, a.y, a.radius * 2.25, a.radius * 2.25, a.rot);
        }

        // 5. 加速尾焰轨迹
        const boostImg = assets.get("vfx_boost");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const tr of state.trail) {
            drawSprite(ctx, boostImg, tr.x, tr.y, 26, 36, tr.rot, Math.max(0, tr.life / tr.maxLife) * 0.75);
        }
        ctx.restore();

        // 6. 青蛙探险飞船与能量护盾
        const p = state.player;
        const hideBlink = state.invulnTimer > 0 && Math.floor(state.time * 18) % 2 === 0 && state.shieldTimer <= 0 && state.warpTimer <= 0;
        if (!hideBlink) {
            const shipScale = state.warpTimer > 0 ? Math.max(0.15, state.warpTimer / 0.85) : 1;
            const shipSz = 68 * shipScale;
            if (state.isBoosting) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                drawSprite(
                    ctx,
                    boostImg,
                    p.x - Math.sin(p.angle) * 28,
                    p.y + Math.cos(p.angle) * 28,
                    32,
                    44,
                    p.angle,
                    0.95
                );
                ctx.restore();
            }
            drawSprite(ctx, assets.get("ship_explorer"), p.x, p.y, shipSz, shipSz, p.angle);
            if (state.shieldTimer > 0 && state.warpTimer <= 0) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                const shieldSz = 90 + Math.sin(state.time * 12) * 4;
                drawSprite(ctx, assets.get("vfx_shield"), p.x, p.y, shieldSz, shieldSz, state.time * 1.4, 0.9);
                ctx.restore();
            }
        }

        // 7. 爆炸光效与飘字
        const expImg = assets.get("vfx_explosion");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const ex of state.effects) {
            const t = 1 - ex.life / ex.maxLife;
            const sz = 78 * (ex.scale + (ex.maxScale - ex.scale) * t);
            drawSprite(ctx, expImg, ex.x, ex.y, sz, sz, ex.rot + t, Math.max(0, ex.life / ex.maxLife));
        }
        ctx.restore();

        for (const pop of state.popups) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
            ctx.font = "bold 15px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
            ctx.restore();
        }

        ctx.restore();

        // 8. 屏幕顶部黑洞罗盘指向提示（当黑洞还在屏幕上方外面时）
        if (state.phase === "playing" && bh.y - state.camY < 32) {
            const screenTargetX = Math.max(36, Math.min(width - 36, bh.x - state.camX));
            const compassY = 66;
            const angToBh = Math.atan2(bh.y - state.camY - compassY, bh.x - state.camX - screenTargetX);
            ctx.save();
            ctx.translate(screenTargetX, compassY);
            drawSprite(ctx, bhImg, 0, 0, 32, 32, state.time * 2, 0.92);
            ctx.rotate(angToBh + Math.PI * 0.5);
            ctx.fillStyle = "#fde047";
            ctx.beginPath();
            ctx.moveTo(0, -24);
            ctx.lineTo(7, -14);
            ctx.lineTo(-7, -14);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        ctx.restore();
    }

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        get() {
            const dist = Math.max(0, Math.round(Math.hypot(state.player.x - state.blackhole.x, state.player.y - state.blackhole.y)));
            return {
                phase: state.phase,
                level: state.level,
                score: state.score,
                highScore: state.highScore,
                hearts: state.hearts,
                starsCollected: state.starsCollected,
                distanceToBlackHole: dist,
                assetsLoaded: assets.getStats().loaded,
                assetsTotal: assets.getStats().total,
                frameCount: state.frameCount,
                paused: stage.isPaused()
            };
        }
    });

    function drawInitialLoadingFrame() {
        const { width, height } = stage.getSize();
        stage.ctx.fillStyle = "#070922";
        stage.ctx.fillRect(0, 0, width, height);
        stage.ctx.fillStyle = "#c084fc";
        stage.ctx.font = "bold 15px -apple-system, BlinkMacSystemFont, sans-serif";
        stage.ctx.textAlign = "center";
        stage.ctx.fillText("🌌 正在展开神秘星域…", width * 0.5, height * 0.5);
    }

    buildLevel(1);
    updateHud();
    controls.setVisible(false);
    drawInitialLoadingFrame();
    assets.ready.then(() => {
        stage.start(updateGame, renderGame);
    });
})();
