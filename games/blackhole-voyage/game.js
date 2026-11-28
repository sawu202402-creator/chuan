/**
 * 《🌌 星际黑洞大冒险》v1.1.0 星际挑战升级版
 * 响应川川愿望全面提升挑战性：三档难度选择、集星解锁黑洞封印、外星巡逻飞碟激光、呼啸火彗星与强化行星引力！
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
    const startDesc = document.getElementById("startDesc");
    const difficultyPicker = document.getElementById("difficultyPicker");

    const levelText = document.getElementById("levelText");
    const scoreText = document.getElementById("scoreText");
    const starsPill = document.getElementById("starsPill");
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
        alien_scout: `${ASSET_BASE}/alien_scout.png`,
        comet_fire: `${ASSET_BASE}/comet_fire.png`,
        vfx_alien_bolt: `${ASSET_BASE}/vfx_alien_bolt.png`,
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

    const DIFFICULTY_CONFIG = {
        normal: {
            label: "标准",
            desc: "4颗爱心轻松出发，集齐一半星星解开黑洞封印，适合熟悉星海操作！",
            hearts: 4,
            starRatio: 0.5,
            planetExtra: 0,
            astExtra: 0,
            astSpeedMul: 1.0,
            alienBase: 1,
            cometInterval: 9.5,
            gravityMul: 1.0,
            scoreMul: 1.0,
            dualOrbit: false
        },
        challenge: {
            label: "挑战",
            desc: "集够星星解开黑洞封印！小心会发能量球的外星巡逻碟和呼啸火彗星！",
            hearts: 3,
            starRatio: 0.75,
            planetExtra: 1,
            astExtra: 3,
            astSpeedMul: 1.32,
            alienBase: 2,
            cometInterval: 6.2,
            gravityMul: 1.55,
            scoreMul: 1.25,
            dualOrbit: true
        },
        master: {
            label: "大师",
            desc: "收集全部金星星才能过关！双发外星碟、高速火彗星和超强行星引力等你征服！",
            hearts: 3,
            starRatio: 1.0,
            planetExtra: 2,
            astExtra: 5,
            astSpeedMul: 1.58,
            alienBase: 3,
            cometInterval: 4.3,
            gravityMul: 2.0,
            scoreMul: 1.6,
            dualOrbit: true
        }
    };

    const initialHighScore = storage.getHighScore();
    const state = {
        phase: "start",
        manualPaused: false,
        drawerPaused: false,
        difficulty: "challenge",
        level: 1,
        score: 0,
        highScore: initialHighScore,
        savedHighScore: initialHighScore,
        hearts: DIFFICULTY_CONFIG.challenge.hearts,
        maxRunHearts: DIFFICULTY_CONFIG.challenge.hearts,
        starsCollected: 0,
        starsRequired: 5,
        totalLevelStars: 6,
        totalStarsEver: 0,
        portalUnlocked: false,
        lockBounceCooldown: 0,
        cometSpawnTimer: 3.5,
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
        aliens: [],
        alienBolts: [],
        comets: [],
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
        hearts: "",
        portalUnlocked: null
    };

    function getDiffConfig() {
        return DIFFICULTY_CONFIG[state.difficulty] || DIFFICULTY_CONFIG.challenge;
    }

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

    function awardScore(basePoints) {
        const pts = Math.max(1, Math.round(basePoints * getDiffConfig().scoreMul));
        state.score += pts;
        if (state.score > state.highScore) state.highScore = state.score;
        return pts;
    }

    function buildLevel(lvl) {
        const cfg = getDiffConfig();
        const { width, height } = stage.getSize();
        state.worldW = Math.max(width, 640);
        state.worldH = 1440 + lvl * 170;
        state.starsCollected = 0;
        state.portalUnlocked = false;
        state.lockBounceCooldown = 0;
        state.alienBolts = [];
        state.comets = [];
        state.cometSpawnTimer = Math.max(2.2, cfg.cometInterval * 0.55);

        state.player.x = state.worldW * 0.5;
        state.player.y = state.worldH - 140;
        state.player.vx = 0;
        state.player.vy = 0;
        state.player.angle = 0;

        state.blackhole.x = state.worldW * (0.28 + Math.random() * 0.44);
        state.blackhole.y = 155;
        state.blackhole.radius = 66;

        // 1. 巨大彩色行星（挑战/大师模式数量更多）
        state.planets = [];
        const planetKinds = ["planet_ringed", "planet_lava", "planet_ice"];
        const planetCount = 4 + cfg.planetExtra + Math.min(5, lvl);
        const startY = state.worldH - 360;
        const endY = 330;
        const spanY = Math.max(400, startY - endY);

        for (let i = 0; i < planetCount; i++) {
            const frac = (i + 0.5) / planetCount;
            const py = startY - frac * spanY + (Math.random() - 0.5) * 42;
            const lane = i % 3;
            let px;
            if (lane === 0) px = state.worldW * (0.2 + Math.random() * 0.14);
            else if (lane === 1) px = state.worldW * (0.64 + Math.random() * 0.15);
            else px = state.worldW * (0.4 + Math.random() * 0.2);

            const radius = 50 + Math.random() * 24;
            state.planets.push({
                kind: planetKinds[i % planetKinds.length],
                x: px,
                y: py,
                radius,
                pulling: false,
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.18 + Math.random() * 0.24)
            });
        }

        // 2. 会动的小行星（双子环绕行星 + 高速巡逻漂移）
        state.asteroids = [];
        const astCount = 6 + cfg.astExtra + Math.min(10, lvl * 2);
        const minAstSpeed = (62 + lvl * 12) * cfg.astSpeedMul;

        for (let i = 0; i < astCount; i++) {
            const radius = 21 + Math.random() * 8;
            const useOrbit = i % 3 === 0 && state.planets.length > 0;
            if (useOrbit) {
                const host = state.planets[i % state.planets.length];
                const orbitR = host.radius + radius + 52 + Math.random() * 24;
                const ang = Math.random() * Math.PI * 2;
                const angSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.min(1.2, lvl * 0.14)) * cfg.astSpeedMul;
                state.asteroids.push({
                    mode: "orbit",
                    host,
                    orbitR,
                    ang,
                    angSpeed,
                    x: host.x + Math.cos(ang) * orbitR,
                    y: host.y + Math.sin(ang) * orbitR,
                    vx: 0,
                    vy: 0,
                    radius,
                    rot: Math.random() * Math.PI * 2,
                    rotSpeed: (Math.random() - 0.5) * 3.2
                });
                if (cfg.dualOrbit || lvl >= 2) {
                    const pairAng = ang + Math.PI;
                    state.asteroids.push({
                        mode: "orbit",
                        host,
                        orbitR,
                        ang: pairAng,
                        angSpeed,
                        x: host.x + Math.cos(pairAng) * orbitR,
                        y: host.y + Math.sin(pairAng) * orbitR,
                        vx: 0,
                        vy: 0,
                        radius: Math.max(18, radius * 0.88),
                        rot: Math.random() * Math.PI * 2,
                        rotSpeed: -((Math.random() - 0.5) * 3.2)
                    });
                }
            } else {
                let ax = 60 + Math.random() * (state.worldW - 120);
                let ay = 260 + Math.random() * (state.worldH - 540);
                if (Math.hypot(ax - state.player.x, ay - state.player.y) < 190) {
                    ay -= 210;
                }
                const ang = Math.random() * Math.PI * 2;
                const spd = minAstSpeed + Math.random() * 48;
                state.asteroids.push({
                    mode: "patrol",
                    x: ax,
                    y: ay,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd * 0.68,
                    radius,
                    rot: Math.random() * Math.PI * 2,
                    rotSpeed: (Math.random() - 0.5) * 3.4
                });
            }
        }

        // 3. 神秘外星巡逻飞碟（会瞄准并蓄力发射等离子能量球）
        state.aliens = [];
        const alienCount = cfg.alienBase + Math.min(3, Math.floor((lvl - 1) / 2));
        const alienTop = 290;
        const alienSpan = Math.max(280, state.worldH - 680);
        for (let i = 0; i < alienCount; i++) {
            const frac = (i + 0.5) / alienCount;
            const ay = alienTop + frac * alienSpan;
            const ax = state.worldW * (0.24 + (i % 2) * 0.52);
            state.aliens.push({
                baseX: ax,
                baseY: ay,
                x: ax,
                y: ay,
                vx: (i % 2 === 0 ? 1 : -1) * (88 + lvl * 12) * cfg.astSpeedMul,
                ampY: 26 + Math.random() * 20,
                phase: Math.random() * Math.PI * 2,
                radius: 28,
                shootTimer: 1.5 + Math.random() * 1.3,
                chargeTimer: 0
            });
        }

        // 4. 金星星（必须收集达标数量才能解开黑洞封印）
        state.stars = [];
        const starTargetCount = 6 + Math.min(6, lvl);
        let attempts = 0;
        while (state.stars.length < starTargetCount && attempts < 160) {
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
        state.starsRequired = Math.max(2, Math.min(state.totalLevelStars, Math.ceil(state.totalLevelStars * cfg.starRatio)));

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
        const stStr = state.portalUnlocked
            ? `${state.starsCollected}/${state.starsRequired} 🔓`
            : `${state.starsCollected}/${state.starsRequired}`;
        if (hudCache.stars !== stStr) {
            hudCache.stars = stStr;
            starsText.textContent = stStr;
        }
        if (hudCache.portalUnlocked !== state.portalUnlocked && starsPill) {
            hudCache.portalUnlocked = state.portalUnlocked;
            starsPill.classList.toggle("hud-stars-unlocked", state.portalUnlocked);
        }
        const distPx = Math.max(0, Math.hypot(state.player.x - state.blackhole.x, state.player.y - state.blackhole.y) - 40);
        const dStr = String(Math.round(distPx * 0.45));
        if (hudCache.dist !== dStr) {
            hudCache.dist = dStr;
            distText.textContent = dStr;
        }
        const heartCap = Math.max(state.maxRunHearts, state.hearts);
        const hStr = "❤️".repeat(Math.max(0, state.hearts)) + "🤍".repeat(Math.max(0, heartCap - state.hearts));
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

    function applyDifficultySelection(nextDiff) {
        if (!DIFFICULTY_CONFIG[nextDiff]) return;
        state.difficulty = nextDiff;
        const cfg = getDiffConfig();
        state.hearts = cfg.hearts;
        state.maxRunHearts = cfg.hearts;
        if (difficultyPicker) {
            difficultyPicker.querySelectorAll(".diff-chip").forEach((btn) => {
                btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === nextDiff);
            });
        }
        if (startDesc) {
            startDesc.textContent = cfg.desc;
        }
        if (state.phase === "start") {
            buildLevel(1);
            updateHud();
        }
    }

    function startGame() {
        const cfg = getDiffConfig();
        audio.unlock();
        audio.playButton();
        state.phase = "playing";
        state.manualPaused = false;
        state.drawerPaused = false;
        state.level = 1;
        state.score = 0;
        state.hearts = cfg.hearts;
        state.maxRunHearts = cfg.hearts;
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
        addPopup(state.player.x, state.player.y - 46, `${cfg.label}模式！先收集 ${state.starsRequired} 颗星解开黑洞！`, "#c084fc");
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
            gameOverSubtitle.textContent = `川川在${getDiffConfig().label}难度打出超高分，穿越了好几片星域！`;
            bridge.speak(`太棒啦川川！你在星际黑洞大冒险${getDiffConfig().label}模式打出了${res.score}分的新纪录！`, "frog");
        } else {
            gameOverTitle.textContent = "🌟 勇敢的小青蛙宇航员！";
            gameOverSubtitle.textContent = "看准彗星预警开护盾格挡能量球，就能顺利解开黑洞封印！";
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
    if (difficultyPicker) {
        difficultyPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                audio.unlock();
                audio.playButton();
                applyDifficultySelection(btn.getAttribute("data-diff") || "challenge");
            });
        });
    }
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

    function bumpPlayer(sourceX, sourceY, message, deflectPoints = 0) {
        const p = state.player;
        const ang = Math.atan2(p.y - sourceY, p.x - sourceX);
        p.vx = Math.cos(ang) * 260;
        p.vy = Math.sin(ang) * 260;
        p.x += Math.cos(ang) * 14;
        p.y += Math.sin(ang) * 14;

        if (state.shieldTimer > 0) {
            if (deflectPoints > 0) {
                const pts = awardScore(deflectPoints);
                audio.playPickup();
                spawnBurst((p.x + sourceX) * 0.5, (p.y + sourceY) * 0.5, 0.9);
                addPopup(p.x, p.y - 36, `+${pts} 完美格挡！`, "#4ade80");
            } else {
                audio.playHit();
                spawnBurst((p.x + sourceX) * 0.5, (p.y + sourceY) * 0.5, 0.7);
                addPopup(p.x, p.y - 36, "护盾弹开啦！", "#7dd3fc");
            }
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

    function spawnCrossComet() {
        const cfg = getDiffConfig();
        const p = state.player;
        const fromLeft = Math.random() < 0.5;
        const cy = Math.max(220, Math.min(state.worldH - 220, p.y + (Math.random() - 0.5) * 180));
        const speedX = (310 + Math.min(130, state.level * 20)) * cfg.astSpeedMul;
        state.comets.push({
            fromLeft,
            warnTimer: 0.85,
            x: fromLeft ? -36 : state.worldW + 36,
            y: cy,
            vx: (fromLeft ? 1 : -1) * speedX,
            vy: (Math.random() - 0.5) * 90,
            radius: 22
        });
    }

    function updateGame(dt, size) {
        const cfg = getDiffConfig();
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
        if (state.lockBounceCooldown > 0) state.lockBounceCooldown = Math.max(0, state.lockBounceCooldown - dt);

        // 穿越黑洞过关动画
        if (state.warpTimer > 0) {
            state.warpTimer -= dt;
            const p = state.player;
            p.x += (state.blackhole.x - p.x) * Math.min(1, dt * 7);
            p.y += (state.blackhole.y - p.y) * Math.min(1, dt * 7);
            p.angle += dt * 11;
            if (state.warpTimer <= 0) {
                const pts = awardScore(200 + state.starsCollected * 25);
                persistHighScoreIfNeeded();
                if (state.hearts < state.maxRunHearts) state.hearts += 1;
                state.level += 1;
                buildLevel(state.level);
                addPopup(state.player.x, state.player.y - 50, `穿越黑洞！第 ${state.level} 星域 +${pts}`, "#fde047");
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

        // 巨大行星强引力牵引感（随难度增强）
        for (const pl of state.planets) {
            const dx = pl.x - p.x;
            const dy = pl.y - p.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pullRange = pl.radius + 92;
            if (dist < pullRange && dist > pl.radius) {
                pl.pulling = true;
                const pull = (1 - dist / pullRange) * (72 * cfg.gravityMul);
                p.vx += (dx / dist) * pull * dt;
                p.vy += (dy / dist) * pull * dt;
            } else {
                pl.pulling = false;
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

        // 更新外星巡逻飞碟与发射能量球
        for (const ufo of state.aliens) {
            ufo.x += ufo.vx * dt;
            if (ufo.x < 46 && ufo.vx < 0) {
                ufo.x = 46;
                ufo.vx *= -1;
            } else if (ufo.x > state.worldW - 46 && ufo.vx > 0) {
                ufo.x = state.worldW - 46;
                ufo.vx *= -1;
            }
            ufo.y = ufo.baseY + Math.sin(state.time * 2.2 + ufo.phase) * ufo.ampY;

            const distToPlayer = Math.hypot(p.x - ufo.x, p.y - ufo.y);
            if (distToPlayer < 520) {
                ufo.shootTimer -= dt;
                ufo.chargeTimer = ufo.shootTimer <= 0.6 ? Math.max(0, ufo.shootTimer) : 0;
                if (ufo.shootTimer <= 0) {
                    const baseAng = Math.atan2(p.y - ufo.y, p.x - ufo.x);
                    const boltSpeed = 205 + Math.min(90, state.level * 14);
                    const spreadAngles = (state.difficulty === "master" || state.level >= 3)
                        ? [-0.16, 0.16]
                        : [0];
                    for (const off of spreadAngles) {
                        const a = baseAng + off;
                        state.alienBolts.push({
                            x: ufo.x + Math.cos(a) * 22,
                            y: ufo.y + Math.sin(a) * 22,
                            vx: Math.cos(a) * boltSpeed,
                            vy: Math.sin(a) * boltSpeed,
                            radius: 11,
                            life: 4.5
                        });
                    }
                    audio.playHit();
                    ufo.chargeTimer = 0;
                    ufo.shootTimer = Math.max(1.5, (3.2 - state.level * 0.15) / Math.max(1, cfg.astSpeedMul * 0.85));
                }
            } else {
                ufo.chargeTimer = 0;
            }

            if (distToPlayer < p.radius + ufo.radius * 0.85) {
                bumpPlayer(ufo.x, ufo.y, "被外星巡逻碟撞飞啦！");
                if (state.phase !== "playing") return;
            }
        }

        // 更新外星能量球
        for (let i = state.alienBolts.length - 1; i >= 0; i--) {
            const b = state.alienBolts[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.life -= dt;
            if (b.life <= 0 || b.x < -40 || b.x > state.worldW + 40 || b.y < 40 || b.y > state.worldH + 40) {
                state.alienBolts.splice(i, 1);
                continue;
            }
            if (Math.hypot(p.x - b.x, p.y - b.y) < p.radius + b.radius) {
                state.alienBolts.splice(i, 1);
                if (state.shieldTimer > 0) {
                    const pts = awardScore(30);
                    audio.playPickup();
                    spawnBurst(b.x, b.y, 0.8);
                    addPopup(b.x, b.y - 20, `+${pts} 完美格挡！`, "#7dd3fc");
                } else {
                    bumpPlayer(b.x, b.y, "被外星能量球击中啦！");
                    if (state.phase !== "playing") return;
                }
            }
        }

        // 生成与更新呼啸火彗星
        state.cometSpawnTimer -= dt;
        if (state.cometSpawnTimer <= 0) {
            spawnCrossComet();
            state.cometSpawnTimer = Math.max(2.6, cfg.cometInterval * (0.85 + Math.random() * 0.35) - state.level * 0.25);
        }
        for (let i = state.comets.length - 1; i >= 0; i--) {
            const c = state.comets[i];
            if (c.warnTimer > 0) {
                c.warnTimer -= dt;
                continue;
            }
            c.x += c.vx * dt;
            c.y += c.vy * dt;
            if (c.x < -100 || c.x > state.worldW + 100 || c.y < 0 || c.y > state.worldH + 80) {
                state.comets.splice(i, 1);
                continue;
            }
            if (Math.hypot(p.x - c.x, p.y - c.y) < p.radius + c.radius) {
                state.comets.splice(i, 1);
                if (state.shieldTimer > 0) {
                    const pts = awardScore(30);
                    audio.playPickup();
                    spawnBurst(c.x, c.y, 1.1);
                    addPopup(c.x, c.y - 22, `+${pts} 击碎火彗星！`, "#fde047");
                } else {
                    bumpPlayer(c.x, c.y, "小心炽热火彗星！");
                    if (state.phase !== "playing") return;
                }
            }
        }

        // 收集金星星并检测黑洞封印解锁
        for (let i = state.stars.length - 1; i >= 0; i--) {
            const st = state.stars[i];
            st.bob += dt * 4.5;
            if (Math.hypot(p.x - st.x, p.y - st.y) <= p.radius + st.radius + 8) {
                state.stars.splice(i, 1);
                state.starsCollected += 1;
                state.totalStarsEver += 1;
                const pts = awardScore(50);
                audio.playPickup();
                spawnBurst(st.x, st.y, 0.7);
                addPopup(st.x, st.y - 12, `+${pts} 星星!`, "#fde047");
                if (!state.portalUnlocked && state.starsCollected >= state.starsRequired) {
                    state.portalUnlocked = true;
                    audio.playLevelUp();
                    stage.triggerShake(6, 0.22);
                    spawnBurst(state.blackhole.x, state.blackhole.y, 1.4);
                    addPopup(p.x, p.y - 44, "🔓 黑洞封印已解开！快冲进去！", "#4ade80");
                }
            }
        }

        // 抵达神秘黑洞传送门（须先集星解锁）
        const bhDist = Math.hypot(p.x - state.blackhole.x, p.y - state.blackhole.y);
        if (bhDist < 120 && state.portalUnlocked) {
            const pull = (1 - bhDist / 120) * 190;
            p.x += ((state.blackhole.x - p.x) / (bhDist || 1)) * pull * dt;
            p.y += ((state.blackhole.y - p.y) / (bhDist || 1)) * pull * dt;
        }
        if (bhDist < 42) {
            if (state.portalUnlocked) {
                state.warpTimer = 0.85;
                audio.playLevelUp();
                stage.triggerShake(8, 0.35);
                spawnBurst(state.blackhole.x, state.blackhole.y, 1.9);
                addPopup(state.blackhole.x, state.blackhole.y - 36, "进入神秘黑洞！时空跳跃！", "#c084fc");
            } else {
                const ang = Math.atan2(p.y - state.blackhole.y, p.x - state.blackhole.x);
                p.vx = Math.cos(ang) * 210;
                p.vy = Math.abs(Math.sin(ang)) * 210 + 90;
                p.y = Math.max(p.y, state.blackhole.y + 46);
                if (state.lockBounceCooldown <= 0) {
                    state.lockBounceCooldown = 1.2;
                    audio.playHit();
                    const left = Math.max(1, state.starsRequired - state.starsCollected);
                    addPopup(p.x, p.y - 36, `🔒 再收集 ${left} 颗星星解锁黑洞！`, "#f472b6");
                }
            }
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

        // 1. 神秘黑洞传送门（含集星封印状态与解锁状态）
        const bh = state.blackhole;
        const bhImg = assets.get("blackhole_portal");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        drawSprite(
            ctx,
            bhImg,
            bh.x,
            bh.y,
            state.portalUnlocked ? 204 : 178,
            state.portalUnlocked ? 204 : 178,
            state.time * (state.portalUnlocked ? 1.8 : 0.9),
            state.portalUnlocked ? 1.0 : 0.66
        );
        const starImg = assets.get("star_collectible");
        for (const sp of state.vortexSparks) {
            const sx = bh.x + Math.cos(sp.ang) * sp.dist;
            const sy = bh.y + Math.sin(sp.ang) * sp.dist;
            drawSprite(ctx, starImg, sx, sy, sp.size, sp.size, sp.ang, Math.min(1, sp.dist / 45));
        }
        ctx.restore();

        ctx.save();
        if (!state.portalUnlocked) {
            ctx.strokeStyle = `rgba(244, 114, 182, ${0.5 + 0.35 * Math.sin(state.time * 5)})`;
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.arc(bh.x, bh.y, 72, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = "bold 13px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.fillStyle = "#f9a8d4";
            const leftStars = Math.max(0, state.starsRequired - state.starsCollected);
            ctx.fillText(`🔒 需再集 ${leftStars} 颗星解锁`, bh.x, bh.y + 92);
        } else {
            ctx.strokeStyle = "rgba(74, 222, 128, 0.72)";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(bh.x, bh.y, 82 + Math.sin(state.time * 6) * 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.font = "bold 13px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.fillStyle = "#86efac";
            ctx.fillText("🔓 传送门已开启！", bh.x, bh.y + 96);
        }
        ctx.restore();

        // 2. 巨大彩色行星与引力圈（牵引时亮起警告环）
        for (const pl of state.planets) {
            ctx.save();
            ctx.strokeStyle = pl.pulling ? "rgba(251, 191, 36, 0.62)" : "rgba(192, 132, 252, 0.24)";
            ctx.lineWidth = pl.pulling ? 2.5 : 2;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, pl.radius + 42, 0, Math.PI * 2);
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

        // 5. 神秘外星巡逻飞碟与蓄力发光提示
        const alienImg = assets.get("alien_scout");
        for (const ufo of state.aliens) {
            if (ufo.chargeTimer > 0) {
                ctx.save();
                ctx.strokeStyle = `rgba(232, 121, 249, ${0.4 + 0.55 * Math.sin(state.time * 24)})`;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(ufo.x, ufo.y, ufo.radius + 10, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
            drawSprite(
                ctx,
                alienImg,
                ufo.x,
                ufo.y,
                ufo.radius * 2.45,
                ufo.radius * 2.45,
                Math.sin(state.time * 4 + ufo.phase) * 0.1
            );
        }

        // 6. 外星等离子能量球（叠加发光模式）
        const boltImg = assets.get("vfx_alien_bolt");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const b of state.alienBolts) {
            drawSprite(ctx, boltImg, b.x, b.y, b.radius * 2.8, b.radius * 2.8, state.time * 5, 0.95);
        }
        ctx.restore();

        // 7. 呼啸横穿火彗星
        const cometImg = assets.get("comet_fire");
        for (const c of state.comets) {
            if (c.warnTimer > 0) continue;
            const cAngle = Math.atan2(c.vy, c.vx) + Math.PI * 0.5;
            drawSprite(ctx, cometImg, c.x, c.y, 70, 92, cAngle, 0.98);
        }

        // 8. 加速尾焰轨迹
        const boostImg = assets.get("vfx_boost");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const tr of state.trail) {
            drawSprite(ctx, boostImg, tr.x, tr.y, 26, 36, tr.rot, Math.max(0, tr.life / tr.maxLife) * 0.75);
        }
        ctx.restore();

        // 9. 青蛙探险飞船与能量护盾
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

        // 10. 爆炸光效与飘字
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

        // 11. 屏幕边缘火彗星来袭预警图标
        if (state.phase === "playing") {
            for (const c of state.comets) {
                if (c.warnTimer <= 0) continue;
                const sy = Math.max(58, Math.min(height - 58, c.y - state.camY));
                const sx = c.fromLeft ? 24 : width - 24;
                const blink = 0.55 + 0.45 * Math.sin(state.time * 24);
                ctx.save();
                ctx.globalAlpha = blink;
                ctx.fillStyle = "rgba(239, 68, 68, 0.88)";
                ctx.beginPath();
                ctx.arc(sx, sy, 16, 0, Math.PI * 2);
                ctx.fill();
                ctx.font = "bold 16px -apple-system, BlinkMacSystemFont, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = "#ffffff";
                ctx.fillText("⚠️", sx, sy + 1);
                ctx.restore();
            }
        }

        // 12. 屏幕顶部黑洞罗盘指向提示（锁定粉色 / 解锁金色）
        if (state.phase === "playing" && bh.y - state.camY < 32) {
            const screenTargetX = Math.max(36, Math.min(width - 36, bh.x - state.camX));
            const compassY = 66;
            const angToBh = Math.atan2(bh.y - state.camY - compassY, bh.x - state.camX - screenTargetX);
            ctx.save();
            ctx.translate(screenTargetX, compassY);
            drawSprite(ctx, bhImg, 0, 0, 32, 32, state.time * 2, state.portalUnlocked ? 0.96 : 0.72);
            ctx.rotate(angToBh + Math.PI * 0.5);
            ctx.fillStyle = state.portalUnlocked ? "#fde047" : "#f472b6";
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
                difficulty: state.difficulty,
                level: state.level,
                score: state.score,
                highScore: state.highScore,
                hearts: state.hearts,
                starsCollected: state.starsCollected,
                starsRequired: state.starsRequired,
                portalUnlocked: state.portalUnlocked,
                aliensCount: state.aliens.length,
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
        stage.ctx.fillText("🌌 正在展开神秘挑战星域…", width * 0.5, height * 0.5);
    }

    applyDifficultySelection("challenge");
    controls.setVisible(false);
    drawInitialLoadingFrame();
    assets.ready.then(() => {
        stage.start(updateGame, renderGame);
    });
})();
