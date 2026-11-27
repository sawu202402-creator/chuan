/**
 * 《🐸 青蛙舰长：星际打陨石》v1.1.0 全彩精绘素材版
 * 基于 ChuanGameKit 构建的 iPad 触屏友好街机太空射击游戏（100% AI 生成精绘插画与透明精灵图渲染）
 */
(function () {
    "use strict";

    const GAME_ID = "frog-star-blaster";
    const ASSET_BASE = "/games/frog-star-blaster/assets";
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

    const scoreText = document.getElementById("scoreText");
    const highScoreText = document.getElementById("highScoreText");
    const waveText = document.getElementById("waveText");
    const heartsText = document.getElementById("heartsText");
    const ultFillBar = document.getElementById("ultFillBar");
    const ultPctText = document.getElementById("ultPctText");

    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");
    const finalMeteorsText = document.getElementById("finalMeteorsText");
    const gameOverTitle = document.getElementById("gameOverTitle");
    const gameOverSubtitle = document.getElementById("gameOverSubtitle");

    const audio = Kit.createAudio();
    const storage = Kit.createStorage(GAME_ID);
    const stage = Kit.createCanvasStage(canvas);

    const assets = Kit.createAssetLoader({
        bg_space: `${ASSET_BASE}/bg_space.webp`,
        ship_frog: `${ASSET_BASE}/ship_frog.png`,
        ufo_boss: `${ASSET_BASE}/ufo_boss.png`,
        meteor_normal: `${ASSET_BASE}/meteor_normal.png`,
        meteor_giant: `${ASSET_BASE}/meteor_giant.png`,
        meteor_crystal: `${ASSET_BASE}/meteor_crystal.png`,
        pickup_star: `${ASSET_BASE}/pickup_star.png`,
        pickup_triple: `${ASSET_BASE}/pickup_triple.png`,
        pickup_heart: `${ASSET_BASE}/pickup_heart.png`,
        pickup_magnet: `${ASSET_BASE}/pickup_magnet.png`,
        vfx_bullet_green: `${ASSET_BASE}/vfx_bullet_green.png`,
        vfx_bullet_gold: `${ASSET_BASE}/vfx_bullet_gold.png`,
        vfx_enemy_orb: `${ASSET_BASE}/vfx_enemy_orb.png`,
        vfx_explosion: "/shared/assets/vfx_explosion.webp",
        vfx_shield: "/shared/assets/vfx_shield.webp"
    });

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.12,
        buttons: [
            { id: "fire", label: "发射", icon: "⚡", color: "#22c55e", size: "lg", holdable: true, key: "Space" },
            { id: "ult", label: "彩虹炮", icon: "🌈", color: "#f59e0b", size: "md", key: "KeyJ" },
            { id: "dash", label: "护盾冲", icon: "🛡️", color: "#38bdf8", size: "md", key: "KeyK" }
        ]
    });

    const MAX_HEARTS = 5;
    const DASH_COOLDOWN = 5.0;
    const DASH_DURATION = 2.5;
    const ULT_DURATION = 2.2;

    const initialHighScore = storage.getHighScore();
    const state = {
        phase: "start",
        manualPaused: false,
        drawerPaused: false,
        score: 0,
        highScore: initialHighScore,
        savedHighScore: initialHighScore,
        wave: 1,
        waveTimer: 0,
        hearts: 3,
        meteorsDestroyed: 0,
        combo: 0,
        comboTimer: 0,
        ultCharge: 50,
        ultActiveTimer: 0,
        dashCooldown: 0,
        dashActiveTimer: 0,
        tripleShotTimer: 0,
        magnetTimer: 0,
        invulnTimer: 0,
        fireCooldown: 0,
        spawnTimer: 0.6,
        ufoSpawnedForWave: 0,
        bgScrollY: 0,
        frameCount: 0,
        time: 0,
        player: {
            x: 200,
            y: 300,
            vx: 0,
            vy: 0,
            radius: 26,
            tilt: 0
        },
        twinkles: [],
        bullets: [],
        enemyOrbs: [],
        meteors: [],
        ufos: [],
        pickups: [],
        explosions: [],
        particles: [],
        popups: []
    };

    const hudCache = {
        score: "",
        highScore: "",
        wave: "",
        hearts: "",
        ultPct: ""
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

    const pickupGlowTex = createGlowTexture("rgba(253, 224, 71, 0.34)", "rgba(253, 224, 71, 0)", 72);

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

    function initTwinkles() {
        const { width, height } = stage.getSize();
        state.twinkles = [];
        for (let i = 0; i < 36; i++) {
            state.twinkles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                r: 1.2 + Math.random() * 1.8,
                speed: 22 + Math.random() * 28,
                phase: Math.random() * Math.PI * 2,
                color: i % 3 === 0 ? "#fde047" : i % 2 === 0 ? "#7dd3fc" : "#ffffff"
            });
        }
    }

    function resetPlayerPosition() {
        const { width, height } = stage.getSize();
        const bottomSafe = height < 520 ? 108 : 138;
        state.player.x = width * 0.5;
        state.player.y = Math.max(120, height - bottomSafe);
        state.player.vx = 0;
        state.player.vy = 0;
        state.player.tilt = 0;
    }

    function updateHud() {
        const sStr = String(state.score);
        if (hudCache.score !== sStr) {
            hudCache.score = sStr;
            scoreText.textContent = sStr;
        }
        const hStr = String(state.highScore);
        if (hudCache.highScore !== hStr) {
            hudCache.highScore = hStr;
            highScoreText.textContent = hStr;
        }
        const wStr = String(state.wave);
        if (hudCache.wave !== wStr) {
            hudCache.wave = wStr;
            waveText.textContent = wStr;
        }
        const heartsStr = "❤️".repeat(Math.max(0, state.hearts)) + "🤍".repeat(Math.max(0, MAX_HEARTS - state.hearts));
        if (hudCache.hearts !== heartsStr) {
            hudCache.hearts = heartsStr;
            heartsText.textContent = heartsStr;
        }
        const pct = Math.min(100, Math.floor(state.ultCharge));
        const pctStr = `${pct}%`;
        if (hudCache.ultPct !== pctStr) {
            hudCache.ultPct = pctStr;
            ultFillBar.style.width = pctStr;
            ultPctText.textContent = pctStr;
        }
        controls.setCharge("ult", state.ultCharge / 100);
        controls.setCooldown("dash", state.dashCooldown, DASH_COOLDOWN);
    }

    function startGame() {
        audio.unlock();
        audio.playButton();
        state.phase = "playing";
        state.manualPaused = false;
        state.drawerPaused = false;
        state.score = 0;
        state.wave = 1;
        state.waveTimer = 0;
        state.hearts = 3;
        state.meteorsDestroyed = 0;
        state.combo = 0;
        state.comboTimer = 0;
        state.ultCharge = 50;
        state.ultActiveTimer = 0;
        state.dashCooldown = 0;
        state.dashActiveTimer = 0;
        state.tripleShotTimer = 0;
        state.magnetTimer = 0;
        state.invulnTimer = 1.2;
        state.fireCooldown = 0;
        state.spawnTimer = 0.45;
        state.ufoSpawnedForWave = 0;

        state.bullets = [];
        state.enemyOrbs = [];
        state.meteors = [];
        state.ufos = [];
        state.pickups = [];
        state.explosions = [];
        state.particles = [];
        state.popups = [];

        resetPlayerPosition();
        startOverlay.classList.add("is-hidden");
        gameOverOverlay.classList.add("is-hidden");
        controls.setVisible(true);
        syncPauseState();
        updateHud();
        addPopup(state.player.x, state.player.y - 48, "出发打陨石啦！", "#86efac");
    }

    function finishGame() {
        state.phase = "gameover";
        state.manualPaused = false;
        state.drawerPaused = false;
        audio.playGameOver();
        const res = storage.submitScore(state.score);
        state.savedHighScore = res.highScore;
        state.highScore = res.highScore;

        finalScoreText.textContent = String(res.score);
        finalHighScoreText.textContent = String(res.highScore);
        finalMeteorsText.textContent = String(state.meteorsDestroyed);

        if (res.isNewRecord && res.score > 0) {
            gameOverTitle.textContent = "🎉 打破新纪录啦！";
            gameOverSubtitle.textContent = "太厉害了川川！青蛙舰长给你颁发宇宙金色大勋章！";
            bridge.speak(`太棒啦川川！你打出了${res.score}分，创造了新的最高纪录！`, "frog");
        } else {
            gameOverTitle.textContent = "🌟 太棒啦，青蛙舰长！";
            gameOverSubtitle.textContent = "陨石被你打跑了好多，再来一局冲向更高分吧！";
        }

        gameOverOverlay.classList.remove("is-hidden");
        syncPauseState();
        updateHud();
    }

    function addPopup(x, y, text, color = "#fde047") {
        state.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    }

    function spawnExplosion(x, y, scale = 1.0, sparkCount = 8) {
        state.explosions.push({
            x,
            y,
            scale: 0.35 * scale,
            maxScale: 1.28 * scale,
            rot: Math.random() * Math.PI * 2,
            life: 0.38,
            maxLife: 0.38
        });
        for (let i = 0; i < sparkCount; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 65 + Math.random() * 170 * scale;
            state.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                size: 10 + Math.random() * 10 * scale,
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 8,
                life: 0.35 + Math.random() * 0.3,
                maxLife: 0.65
            });
        }
    }

    function spawnMeteor(kindOverride = null, customX = null, customY = null, customRadius = null) {
        const { width } = stage.getSize();
        const roll = Math.random();
        let kind = kindOverride;
        if (!kind) {
            if (roll < 0.16) kind = "crystal";
            else if (roll < 0.40) kind = "giant";
            else kind = "normal";
        }

        const radius = customRadius || (kind === "giant" ? 36 : kind === "crystal" ? 24 : kind === "mini" ? 15 : 25);
        const hp = kind === "giant" ? 4 + Math.floor(state.wave * 0.6) : kind === "crystal" ? 2 : kind === "mini" ? 1 : 1 + Math.floor(state.wave / 4);
        const speedBase = kind === "giant" ? 68 : kind === "mini" ? 155 : 108;
        const speed = speedBase + Math.min(110, state.wave * 11) + Math.random() * 34;

        state.meteors.push({
            kind,
            x: customX !== null ? customX : (radius + 14 + Math.random() * Math.max(40, width - radius * 2 - 28)),
            y: customY !== null ? customY : -radius - 20,
            vx: (Math.random() * 2 - 1) * (kind === "mini" ? 75 : 32),
            vy: speed,
            radius,
            hp,
            maxHp: hp,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() * 2 - 1) * 2.0,
            flash: 0
        });
    }

    function spawnUfo() {
        const { width } = stage.getSize();
        const hp = 12 + state.wave * 2;
        state.ufos.push({
            x: width * 0.5,
            y: -48,
            targetY: 86,
            vx: 95,
            radius: 34,
            hp,
            maxHp: hp,
            shootTimer: 1.4,
            flash: 0
        });
        addPopup(width * 0.5, 96, "外星小飞碟 Boss 来啦！", "#f472b6");
    }

    function spawnPickup(x, y, forcePower = false) {
        let type = "star";
        const r = Math.random();
        if (forcePower || r < 0.34) {
            const p = Math.random();
            if (p < 0.42) type = "triple";
            else if (p < 0.72) type = "magnet";
            else type = "heart";
        }
        state.pickups.push({
            type,
            x,
            y,
            vy: 82,
            radius: 19,
            bob: Math.random() * Math.PI * 2
        });
    }

    function fireBullets() {
        const p = state.player;
        const speed = 580;
        audio.playShoot();

        if (state.tripleShotTimer > 0) {
            [-0.24, 0, 0.24].forEach((ang) => {
                state.bullets.push({
                    x: p.x + Math.sin(ang) * 14,
                    y: p.y - 26,
                    vx: Math.sin(ang) * speed,
                    vy: -Math.cos(ang) * speed,
                    ang,
                    r: 8,
                    kind: "gold",
                    dmg: 1
                });
            });
            state.fireCooldown = 0.14;
        } else {
            state.bullets.push(
                { x: p.x - 12, y: p.y - 22, vx: 0, vy: -speed, ang: 0, r: 7, kind: "green", dmg: 1 },
                { x: p.x + 12, y: p.y - 22, vx: 0, vy: -speed, ang: 0, r: 7, kind: "green", dmg: 1 }
            );
            state.fireCooldown = 0.15;
        }
    }

    function activateUlt() {
        if (state.phase !== "playing" || state.ultCharge < 100 || state.ultActiveTimer > 0) return;
        state.ultCharge = 0;
        state.ultActiveTimer = ULT_DURATION;
        audio.playBigLaser();
        stage.triggerShake(10, 0.45);
        addPopup(state.player.x, state.player.y - 56, "超级彩虹激光炮！！", "#fde047");
        updateHud();
    }

    function activateDash() {
        if (state.phase !== "playing" || state.dashCooldown > 0) return;
        state.dashCooldown = DASH_COOLDOWN;
        state.dashActiveTimer = DASH_DURATION;
        audio.playShield();
        spawnExplosion(state.player.x, state.player.y, 0.7, 6);
        addPopup(state.player.x, state.player.y - 50, "护盾冲刺！", "#7dd3fc");
        updateHud();
    }

    controls.onButtonPress("ult", () => {
        audio.unlock();
        activateUlt();
    });

    controls.onButtonPress("dash", () => {
        audio.unlock();
        activateDash();
    });

    controls.onButtonPress("fire", () => {
        audio.unlock();
    });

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

    function destroyMeteor(m, index) {
        state.meteors.splice(index, 1);
        state.meteorsDestroyed += 1;
        state.combo += 1;
        state.comboTimer = 2.4;

        const basePts = m.kind === "giant" ? 35 : m.kind === "crystal" ? 45 : m.kind === "mini" ? 12 : 20;
        const bonus = Math.min(25, (state.combo - 1) * 2);
        const pts = basePts + bonus;
        state.score += pts;
        if (state.score > state.highScore) state.highScore = state.score;

        state.ultCharge = Math.min(100, state.ultCharge + (m.kind === "giant" ? 14 : 9));

        spawnExplosion(m.x, m.y, m.kind === "giant" ? 1.45 : 0.95, m.kind === "giant" ? 12 : 7);
        audio.playExplosion(m.kind === "giant");

        if (m.kind === "giant") {
            stage.triggerShake(6, 0.16);
            spawnMeteor("mini", m.x - 18, m.y, 14);
            spawnMeteor("mini", m.x + 18, m.y, 14);
        }

        if (m.kind === "crystal" || Math.random() < 0.34) {
            spawnPickup(m.x, m.y, m.kind === "crystal");
        }

        if (state.combo >= 4 && state.combo % 3 === 0) {
            addPopup(m.x, m.y - 12, `${state.combo} 连击 +${pts}`, "#fde047");
        } else {
            addPopup(m.x, m.y - 10, `+${pts}`, "#e2e8f0");
        }
    }

    function hurtPlayer() {
        if (state.invulnTimer > 0 || state.dashActiveTimer > 0) return;
        state.hearts -= 1;
        state.combo = 0;
        state.invulnTimer = 1.6;
        audio.playHurt();
        stage.triggerShake(11, 0.28);
        spawnExplosion(state.player.x, state.player.y, 1.0, 10);
        addPopup(state.player.x, state.player.y - 44, "哎呀小心陨石！", "#fca5a5");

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
        state.bgScrollY += 48 * dt;

        for (const t of state.twinkles) {
            t.y += t.speed * dt;
            t.phase += dt * 3.2;
            if (t.y > height + 6) {
                t.y = -6;
                t.x = Math.random() * width;
            }
        }

        if (state.phase !== "playing") return;

        if (state.fireCooldown > 0) state.fireCooldown -= dt;
        if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);
        if (state.dashActiveTimer > 0) state.dashActiveTimer = Math.max(0, state.dashActiveTimer - dt);
        if (state.ultActiveTimer > 0) state.ultActiveTimer = Math.max(0, state.ultActiveTimer - dt);
        if (state.tripleShotTimer > 0) state.tripleShotTimer = Math.max(0, state.tripleShotTimer - dt);
        if (state.magnetTimer > 0) state.magnetTimer = Math.max(0, state.magnetTimer - dt);
        if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
        if (state.comboTimer > 0) {
            state.comboTimer -= dt;
            if (state.comboTimer <= 0) state.combo = 0;
        }

        state.waveTimer += dt;
        if (state.waveTimer >= 18) {
            state.waveTimer = 0;
            state.wave += 1;
            persistHighScoreIfNeeded();
            audio.playLevelUp();
            addPopup(width * 0.5, height * 0.35, `第 ${state.wave} 波来啦！`, "#7dd3fc");
            if (state.wave % 3 === 0 && state.ufoSpawnedForWave !== state.wave) {
                state.ufoSpawnedForWave = state.wave;
                spawnUfo();
            }
        }

        const vec = controls.getVector();
        const moveSpeed = state.dashActiveTimer > 0 ? 410 : 300;
        const p = state.player;
        p.vx = vec.x * moveSpeed;
        p.vy = vec.y * moveSpeed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.tilt += (vec.x * 0.25 - p.tilt) * Math.min(1, dt * 12);

        const minY = 58;
        const maxY = height - (height < 520 ? 36 : 42);
        p.x = Math.max(p.radius + 8, Math.min(width - p.radius - 8, p.x));
        p.y = Math.max(minY, Math.min(maxY, p.y));

        if (controls.isPressed("fire") && state.fireCooldown <= 0) {
            fireBullets();
        }

        if (state.ultActiveTimer > 0) {
            const beamHalfW = 44;
            for (let i = state.meteors.length - 1; i >= 0; i--) {
                const m = state.meteors[i];
                if (m.y < p.y && Math.abs(m.x - p.x) <= beamHalfW + m.radius) {
                    destroyMeteor(m, i);
                }
            }
            for (let i = state.enemyOrbs.length - 1; i >= 0; i--) {
                const orb = state.enemyOrbs[i];
                if (orb.y < p.y && Math.abs(orb.x - p.x) <= beamHalfW + orb.r) {
                    spawnExplosion(orb.x, orb.y, 0.5, 4);
                    state.enemyOrbs.splice(i, 1);
                }
            }
            for (let i = state.ufos.length - 1; i >= 0; i--) {
                const u = state.ufos[i];
                if (Math.abs(u.x - p.x) <= beamHalfW + u.radius) {
                    u.hp -= dt * 14;
                    u.flash = 0.08;
                    if (u.hp <= 0) {
                        state.score += 180;
                        if (state.score > state.highScore) state.highScore = state.score;
                        persistHighScoreIfNeeded();
                        audio.playExplosion(true);
                        spawnExplosion(u.x, u.y, 1.8, 16);
                        spawnPickup(u.x, u.y, true);
                        addPopup(u.x, u.y, "击落飞碟 +180!", "#fde047");
                        state.ufos.splice(i, 1);
                    }
                }
            }
        }

        for (let i = state.bullets.length - 1; i >= 0; i--) {
            const b = state.bullets[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (b.y < -30 || b.x < -30 || b.x > width + 30) {
                state.bullets.splice(i, 1);
            }
        }

        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
            spawnMeteor();
            const interval = Math.max(0.38, 1.12 - state.wave * 0.08);
            state.spawnTimer = interval * (0.75 + Math.random() * 0.5);
        }

        for (let i = state.meteors.length - 1; i >= 0; i--) {
            const m = state.meteors[i];
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            m.rot += m.rotSpeed * dt;
            if (m.flash > 0) m.flash -= dt;

            if (m.x - m.radius < 4 && m.vx < 0) m.vx *= -1;
            if (m.x + m.radius > width - 4 && m.vx > 0) m.vx *= -1;

            if (m.y - m.radius > height + 36) {
                state.meteors.splice(i, 1);
                continue;
            }

            let destroyed = false;
            for (let j = state.bullets.length - 1; j >= 0; j--) {
                const b = state.bullets[j];
                if (Math.hypot(b.x - m.x, b.y - m.y) <= m.radius + b.r) {
                    state.bullets.splice(j, 1);
                    m.hp -= b.dmg;
                    m.flash = 0.08;
                    if (m.hp <= 0) {
                        destroyMeteor(m, i);
                        destroyed = true;
                        break;
                    } else {
                        audio.playHit();
                        spawnExplosion(b.x, b.y, 0.35, 3);
                    }
                }
            }
            if (destroyed) continue;

            if (Math.hypot(p.x - m.x, p.y - m.y) <= p.radius + m.radius * 0.8) {
                if (state.dashActiveTimer > 0) {
                    destroyMeteor(m, i);
                } else {
                    spawnExplosion(m.x, m.y, 0.85, 6);
                    state.meteors.splice(i, 1);
                    hurtPlayer();
                    if (state.phase !== "playing") return;
                }
            }
        }

        for (let i = state.ufos.length - 1; i >= 0; i--) {
            const u = state.ufos[i];
            if (u.y < u.targetY) {
                u.y += 90 * dt;
            } else {
                u.x += u.vx * dt;
                if (u.x < u.radius + 16) { u.x = u.radius + 16; u.vx = Math.abs(u.vx); }
                if (u.x > width - u.radius - 16) { u.x = width - u.radius - 16; u.vx = -Math.abs(u.vx); }
            }
            if (u.flash > 0) u.flash -= dt;

            u.shootTimer -= dt;
            if (u.shootTimer <= 0) {
                u.shootTimer = 1.6;
                const ang = Math.atan2(p.y - u.y, p.x - u.x);
                state.enemyOrbs.push({
                    x: u.x,
                    y: u.y + 20,
                    vx: Math.cos(ang) * 165,
                    vy: Math.sin(ang) * 165,
                    r: 12
                });
            }

            for (let j = state.bullets.length - 1; j >= 0; j--) {
                const b = state.bullets[j];
                if (Math.hypot(b.x - u.x, b.y - u.y) <= u.radius + b.r) {
                    state.bullets.splice(j, 1);
                    u.hp -= b.dmg;
                    u.flash = 0.08;
                    audio.playHit();
                    spawnExplosion(b.x, b.y, 0.4, 3);
                    if (u.hp <= 0) {
                        state.score += 180;
                        if (state.score > state.highScore) state.highScore = state.score;
                        persistHighScoreIfNeeded();
                        state.ultCharge = Math.min(100, state.ultCharge + 25);
                        audio.playExplosion(true);
                        stage.triggerShake(10, 0.3);
                        spawnExplosion(u.x, u.y, 1.8, 16);
                        spawnPickup(u.x, u.y, true);
                        addPopup(u.x, u.y, "击败飞碟 +180!", "#fde047");
                        state.ufos.splice(i, 1);
                        break;
                    }
                }
            }
        }

        for (let i = state.enemyOrbs.length - 1; i >= 0; i--) {
            const orb = state.enemyOrbs[i];
            orb.x += orb.vx * dt;
            orb.y += orb.vy * dt;
            if (orb.y > height + 24 || orb.x < -24 || orb.x > width + 24) {
                state.enemyOrbs.splice(i, 1);
                continue;
            }
            if (Math.hypot(orb.x - p.x, orb.y - p.y) <= p.radius + orb.r * 0.75) {
                state.enemyOrbs.splice(i, 1);
                if (state.dashActiveTimer > 0) {
                    spawnExplosion(orb.x, orb.y, 0.6, 5);
                } else {
                    hurtPlayer();
                    if (state.phase !== "playing") return;
                }
            }
        }

        for (let i = state.pickups.length - 1; i >= 0; i--) {
            const pk = state.pickups[i];
            pk.bob += dt * 5;
            if (state.magnetTimer > 0) {
                const dx = p.x - pk.x;
                const dy = p.y - pk.y;
                const dist = Math.hypot(dx, dy) || 1;
                if (dist < 280) {
                    pk.x += (dx / dist) * 290 * dt;
                    pk.y += (dy / dist) * 290 * dt;
                } else {
                    pk.y += pk.vy * dt;
                }
            } else {
                pk.y += pk.vy * dt;
            }

            if (pk.y > height + 34) {
                state.pickups.splice(i, 1);
                continue;
            }

            if (Math.hypot(p.x - pk.x, p.y - pk.y) <= p.radius + pk.radius + 6) {
                state.pickups.splice(i, 1);
                audio.playPickup();
                if (pk.type === "star") {
                    state.score += 30;
                    state.ultCharge = Math.min(100, state.ultCharge + 18);
                    addPopup(pk.x, pk.y, "+30 彩虹能量!", "#fde047");
                } else if (pk.type === "triple") {
                    state.tripleShotTimer = 10;
                    addPopup(pk.x, pk.y, "三向激光炮 10秒!", "#86efac");
                } else if (pk.type === "heart") {
                    if (state.hearts < MAX_HEARTS) state.hearts += 1;
                    else state.score += 50;
                    addPopup(pk.x, pk.y, "生命 +1!", "#4ade80");
                } else if (pk.type === "magnet") {
                    state.magnetTimer = 8;
                    addPopup(pk.x, pk.y, "星星磁铁 8秒!", "#7dd3fc");
                }
                if (state.score > state.highScore) state.highScore = state.score;
                spawnExplosion(pk.x, pk.y, 0.55, 5);
            }
        }

        for (let i = state.explosions.length - 1; i >= 0; i--) {
            const ex = state.explosions[i];
            ex.life -= dt;
            if (ex.life <= 0) state.explosions.splice(i, 1);
        }
        for (let i = state.particles.length - 1; i >= 0; i--) {
            const pt = state.particles[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.rot += pt.rotSpeed * dt;
            pt.life -= dt;
            if (pt.life <= 0) state.particles.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            const pop = state.popups[i];
            pop.y -= 38 * dt;
            pop.life -= dt;
            if (pop.life <= 0) state.popups.splice(i, 1);
        }

        updateHud();
    }

    function drawMirroredBackdrop(ctx, width, height) {
        const bg = assets.get("bg_space");
        if (!bg) {
            ctx.fillStyle = "#060c24";
            ctx.fillRect(0, 0, width, height);
            return;
        }
        const tileH = Math.max(height, Math.round(width * (bg.height / bg.width)));
        const cycle = tileH * 2;
        const offset = state.bgScrollY % cycle;

        for (let y = offset - cycle; y < height + tileH; y += tileH) {
            const idx = Math.round((y - offset) / tileH);
            const mirrored = Math.abs(idx) % 2 === 1;
            ctx.save();
            if (mirrored) {
                ctx.translate(0, y + tileH);
                ctx.scale(1, -1);
                ctx.drawImage(bg, 0, 0, width, tileH);
            } else {
                ctx.drawImage(bg, 0, y, width, tileH);
            }
            ctx.restore();
        }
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

    function renderGame(ctx, size) {
        const { width, height } = size;
        const shake = stage.getShakeOffset();

        ctx.save();
        ctx.translate(shake.x, shake.y);

        // 1. 精绘宇宙星空无缝滚动背景
        drawMirroredBackdrop(ctx, width, height);

        // 2. 轻量星尘闪烁（柔和光点）
        for (const t of state.twinkles) {
            ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t.phase));
            ctx.fillStyle = t.color;
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 3. 彩虹超级大招能量柱
        if (state.ultActiveTimer > 0) {
            const px = state.player.x;
            const py = state.player.y - 26;
            const beamColors = ["#f43f5e", "#f59e0b", "#fde047", "#4ade80", "#38bdf8", "#a855f7"];
            const stripeW = 13;
            const startX = px - (beamColors.length * stripeW) / 2;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.85;
            beamColors.forEach((col, idx) => {
                ctx.fillStyle = col;
                ctx.fillRect(startX + idx * stripeW, 0, stripeW + 1, py);
            });
            ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
            ctx.fillRect(px - 10, 0, 20, py);
            ctx.restore();
            const exImg = assets.get("vfx_explosion");
            if (exImg) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                const pulse = 54 + Math.sin(state.time * 28) * 10;
                drawSprite(ctx, exImg, px, py - 12, pulse, pulse, state.time * 4, 0.85);
                ctx.restore();
            }
        }

        // 4. 道具掉落精灵（复用预渲染光晕贴图）
        for (const pk of state.pickups) {
            const bobY = pk.y + Math.sin(pk.bob) * 4;
            const key = `pickup_${pk.type}`;
            const img = assets.get(key);
            const glowR = pk.radius * 1.45;
            ctx.drawImage(pickupGlowTex, pk.x - glowR, bobY - glowR, glowR * 2, glowR * 2);
            drawSprite(ctx, img, pk.x, bobY, pk.radius * 2.1, pk.radius * 2.1, Math.sin(pk.bob) * 0.12);
        }

        // 5. 激光子弹（叠加发光模式）
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const b of state.bullets) {
            const bImg = assets.get(b.kind === "gold" ? "vfx_bullet_gold" : "vfx_bullet_green");
            drawSprite(ctx, bImg, b.x, b.y, 26, 42, b.ang);
        }
        for (const orb of state.enemyOrbs) {
            const oImg = assets.get("vfx_enemy_orb");
            drawSprite(ctx, oImg, orb.x, orb.y, orb.r * 2.8, orb.r * 2.8, state.time * 3);
        }
        ctx.restore();

        // 6. 陨石精灵与受击白光轮廓
        for (const m of state.meteors) {
            const key = m.kind === "giant" ? "meteor_giant" : m.kind === "crystal" ? "meteor_crystal" : "meteor_normal";
            const img = m.flash > 0 ? (assets.getFlash(key) || assets.get(key)) : assets.get(key);
            const sz = m.radius * 2.25;
            drawSprite(ctx, img, m.x, m.y, sz, sz, m.rot);
        }

        // 7. 外星小飞碟 Boss
        for (const u of state.ufos) {
            const hoverY = u.y + Math.sin(state.time * 4) * 5;
            const img = u.flash > 0 ? (assets.getFlash("ufo_boss") || assets.get("ufo_boss")) : assets.get("ufo_boss");
            drawSprite(ctx, img, u.x, hoverY, u.radius * 2.6, u.radius * 2.6, Math.sin(state.time * 2.5) * 0.06);
            ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
            ctx.fillRect(u.x - 30, hoverY - 46, 60, 7);
            ctx.fillStyle = "#f472b6";
            ctx.fillRect(u.x - 30, hoverY - 46, Math.max(0, (u.hp / u.maxHp) * 60), 7);
        }

        // 8. 青蛙舰长飞船 + 旋转能量护盾
        const p = state.player;
        const hideBlink = state.invulnTimer > 0 && Math.floor(state.time * 18) % 2 === 0 && state.dashActiveTimer <= 0;
        if (!hideBlink) {
            const shipImg = assets.get("ship_frog");
            drawSprite(ctx, shipImg, p.x, p.y, 74, 74, p.tilt);
            if (state.dashActiveTimer > 0) {
                const shieldImg = assets.get("vfx_shield");
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                const shieldSize = 96 + Math.sin(state.time * 12) * 4;
                drawSprite(ctx, shieldImg, p.x, p.y, shieldSize, shieldSize, state.time * 1.4, 0.88);
                ctx.restore();
            }
        }

        // 9. 爆炸光效与星尘粒子
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const expImg = assets.get("vfx_explosion");
        for (const ex of state.explosions) {
            const t = 1 - ex.life / ex.maxLife;
            const curScale = ex.scale + (ex.maxScale - ex.scale) * t;
            const sz = 78 * curScale;
            drawSprite(ctx, expImg, ex.x, ex.y, sz, sz, ex.rot + t * 0.8, Math.max(0, ex.life / ex.maxLife));
        }
        const starSparkImg = assets.get("pickup_star");
        for (const pt of state.particles) {
            drawSprite(ctx, starSparkImg, pt.x, pt.y, pt.size, pt.size, pt.rot, Math.max(0, pt.life / pt.maxLife));
        }
        ctx.restore();

        // 10. 飘字提示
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
    }

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        get() {
            return {
                phase: state.phase,
                score: state.score,
                highScore: state.highScore,
                wave: state.wave,
                hearts: state.hearts,
                meteorsDestroyed: state.meteorsDestroyed,
                ultCharge: Math.floor(state.ultCharge),
                assetsLoaded: assets.getStats().loaded,
                assetsTotal: assets.getStats().total,
                frameCount: state.frameCount,
                paused: stage.isPaused()
            };
        }
    });

    function drawInitialLoadingFrame() {
        const { width, height } = stage.getSize();
        stage.ctx.fillStyle = "#060c24";
        stage.ctx.fillRect(0, 0, width, height);
        stage.ctx.fillStyle = "#94a3b8";
        stage.ctx.font = "bold 15px -apple-system, BlinkMacSystemFont, sans-serif";
        stage.ctx.textAlign = "center";
        stage.ctx.fillText("🚀 正在准备青蛙飞船素材…", width * 0.5, height * 0.5);
    }

    initTwinkles();
    resetPlayerPosition();
    updateHud();
    controls.setVisible(false);
    drawInitialLoadingFrame();
    assets.ready.then(() => {
        stage.start(updateGame, renderGame);
    });
})();
