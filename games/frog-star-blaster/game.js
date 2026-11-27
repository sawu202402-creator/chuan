/**
 * 《🐸 青蛙舰长：星际打陨石》
 * 基于 ChuanGameKit 构建的 iPad 触屏友好街机太空射击游戏
 */
(function () {
    "use strict";

    const GAME_ID = "frog-star-blaster";
    const Kit = window.ChuanGameKit;
    if (!Kit) {
        throw new Error("ChuanGameKit not loaded");
    }

    const canvas = document.getElementById("gameCanvas");
    const controlsLayer = document.getElementById("controlsLayer");
    const startOverlay = document.getElementById("startOverlay");
    const gameOverOverlay = document.getElementById("gameOverOverlay");
    const startBtn = document.getElementById("startBtn");
    const restartBtn = document.getElementById("restartBtn");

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
    const bridge = Kit.createStudioBridge(GAME_ID, audio);
    const stage = Kit.createCanvasStage(canvas);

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

    const state = {
        phase: "start", // "start" | "playing" | "gameover"
        score: 0,
        highScore: storage.getHighScore(),
        wave: 1,
        waveTimer: 0,
        hearts: 3,
        meteorsDestroyed: 0,
        combo: 0,
        comboTimer: 0,
        ultCharge: 50, // 0..100，开局送 50% 方便川川很快放出彩虹大招
        ultActiveTimer: 0,
        dashCooldown: 0,
        dashActiveTimer: 0,
        tripleShotTimer: 0,
        magnetTimer: 0,
        invulnTimer: 0,
        fireCooldown: 0,
        spawnTimer: 0.6,
        ufoSpawnedForWave: 0,
        frameCount: 0,
        time: 0,
        player: {
            x: 200,
            y: 300,
            vx: 0,
            vy: 0,
            radius: 22,
            tilt: 0,
            blinkTimer: 2.5
        },
        stars: [],
        planets: [],
        bullets: [],
        enemyOrbs: [],
        meteors: [],
        ufos: [],
        pickups: [],
        particles: [],
        popups: []
    };

    function initBackdrop() {
        const { width, height } = stage.getSize();
        state.stars = [];
        for (let i = 0; i < 85; i++) {
            const layer = (i % 3) + 1;
            state.stars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                r: layer === 1 ? 1.0 : layer === 2 ? 1.6 : 2.3,
                speed: layer * 18 + Math.random() * 14,
                twinkle: Math.random() * Math.PI * 2,
                color: i % 7 === 0 ? "#fde047" : i % 5 === 0 ? "#7dd3fc" : "#e2e8f0"
            });
        }
        state.planets = [
            { x: width * 0.22, y: height * 0.24, r: 34, colorA: "#f472b6", colorB: "#9333ea", ring: true, speed: 6 },
            { x: width * 0.78, y: height * 0.45, r: 22, colorA: "#38bdf8", colorB: "#0284c7", ring: false, speed: 4 }
        ];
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
        scoreText.textContent = String(state.score);
        highScoreText.textContent = String(state.highScore);
        waveText.textContent = String(state.wave);
        heartsText.textContent = "❤️".repeat(Math.max(0, state.hearts)) + "🤍".repeat(Math.max(0, MAX_HEARTS - state.hearts));
        const pct = Math.min(100, Math.floor(state.ultCharge));
        ultFillBar.style.width = `${pct}%`;
        ultPctText.textContent = `${pct}%`;
        controls.setCharge("ult", state.ultCharge / 100);
        controls.setCooldown("dash", state.dashCooldown, DASH_COOLDOWN);
    }

    function startGame() {
        audio.unlock();
        audio.playButton();
        state.phase = "playing";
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
        state.particles = [];
        state.popups = [];

        resetPlayerPosition();
        startOverlay.classList.add("is-hidden");
        gameOverOverlay.classList.add("is-hidden");
        controls.setVisible(true);
        updateHud();
        addPopup(state.player.x, state.player.y - 45, "出发打陨石啦！🐸", "#86efac");
    }

    function finishGame() {
        state.phase = "gameover";
        audio.playGameOver();
        const res = storage.submitScore(state.score);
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
        updateHud();
    }

    function addPopup(x, y, text, color = "#fde047") {
        state.popups.push({
            x,
            y,
            text,
            color,
            life: 0.95,
            maxLife: 0.95
        });
    }

    function spawnParticles(x, y, color, count = 12, speedMax = 190) {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 40 + Math.random() * speedMax;
            state.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 2 + Math.random() * 4,
                color,
                life: 0.35 + Math.random() * 0.35,
                maxLife: 0.7
            });
        }
    }

    function spawnMeteor(kindOverride = null, customX = null, customY = null, customRadius = null) {
        const { width } = stage.getSize();
        const roll = Math.random();
        let kind = kindOverride;
        if (!kind) {
            if (roll < 0.16) kind = "crystal";
            else if (roll < 0.38 && state.wave >= 2) kind = "giant";
            else if (roll < 0.45) kind = "giant";
            else kind = "normal";
        }

        let radius = customRadius || (kind === "giant" ? 34 : kind === "crystal" ? 21 : kind === "mini" ? 14 : 22);
        let hp = kind === "giant" ? 4 + Math.floor(state.wave * 0.6) : kind === "crystal" ? 2 : kind === "mini" ? 1 : 1 + Math.floor(state.wave / 4);
        const speedBase = kind === "giant" ? 68 : kind === "mini" ? 155 : 108;
        const speed = speedBase + Math.min(110, state.wave * 11) + Math.random() * 34;

        const verts = [];
        const pts = kind === "crystal" ? 6 : 9;
        for (let i = 0; i < pts; i++) {
            const bump = kind === "crystal" ? (i % 2 === 0 ? 1.12 : 0.78) : (0.78 + Math.random() * 0.34);
            verts.push(bump);
        }

        state.meteors.push({
            kind,
            x: customX !== null ? customX : (radius + 14 + Math.random() * Math.max(40, width - radius * 2 - 28)),
            y: customY !== null ? customY : -radius - 16,
            vx: (Math.random() * 2 - 1) * (kind === "mini" ? 75 : 32),
            vy: speed,
            radius,
            hp,
            maxHp: hp,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() * 2 - 1) * 2.1,
            verts,
            flash: 0
        });
    }

    function spawnUfo() {
        const { width } = stage.getSize();
        const hp = 10 + state.wave * 2;
        state.ufos.push({
            x: width * 0.5,
            y: -40,
            targetY: 84,
            vx: 95,
            radius: 30,
            hp,
            maxHp: hp,
            shootTimer: 1.4,
            flash: 0
        });
        addPopup(width * 0.5, 92, "🛸 小飞碟Boss来啦！", "#f472b6");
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
            radius: 15,
            bob: Math.random() * Math.PI * 2
        });
    }

    function fireBullets() {
        const p = state.player;
        const speed = 560;
        audio.playShoot();

        if (state.tripleShotTimer > 0) {
            const angles = [-0.24, 0, 0.24];
            angles.forEach((ang) => {
                state.bullets.push({
                    x: p.x + Math.sin(ang) * 14,
                    y: p.y - 22,
                    vx: Math.sin(ang) * speed,
                    vy: -Math.cos(ang) * speed,
                    r: 5.5,
                    color: "#fde047",
                    dmg: 1
                });
            });
            state.fireCooldown = 0.14;
        } else {
            state.bullets.push(
                { x: p.x - 10, y: p.y - 18, vx: 0, vy: -speed, r: 4.8, color: "#4ade80", dmg: 1 },
                { x: p.x + 10, y: p.y - 18, vx: 0, vy: -speed, r: 4.8, color: "#4ade80", dmg: 1 }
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
        addPopup(state.player.x, state.player.y - 54, "🌈 超级彩虹激光炮！！", "#fde047");
        updateHud();
    }

    function activateDash() {
        if (state.phase !== "playing" || state.dashCooldown > 0) return;
        state.dashCooldown = DASH_COOLDOWN;
        state.dashActiveTimer = DASH_DURATION;
        audio.playShield();
        spawnParticles(state.player.x, state.player.y, "#38bdf8", 16, 160);
        addPopup(state.player.x, state.player.y - 46, "🛡️ 护盾冲刺！", "#7dd3fc");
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

        const burstColor = m.kind === "crystal" ? "#f472b6" : m.kind === "giant" ? "#fb923c" : "#94a3b8";
        spawnParticles(m.x, m.y, burstColor, m.kind === "giant" ? 20 : 12, m.kind === "giant" ? 210 : 150);
        audio.playExplosion(m.kind === "giant");

        if (m.kind === "giant") {
            stage.triggerShake(6, 0.16);
            spawnMeteor("mini", m.x - 16, m.y, 13);
            spawnMeteor("mini", m.x + 16, m.y, 13);
        }

        if (m.kind === "crystal" || Math.random() < 0.32) {
            spawnPickup(m.x, m.y, m.kind === "crystal");
        }

        if (state.combo >= 4 && state.combo % 3 === 0) {
            addPopup(m.x, m.y - 10, `🔥 ${state.combo} 连击 +${pts}`, "#fde047");
        } else {
            addPopup(m.x, m.y - 8, `+${pts}`, "#e2e8f0");
        }
    }

    function hurtPlayer() {
        if (state.invulnTimer > 0 || state.dashActiveTimer > 0) return;
        state.hearts -= 1;
        state.combo = 0;
        state.invulnTimer = 1.6;
        audio.playHurt();
        stage.triggerShake(11, 0.28);
        spawnParticles(state.player.x, state.player.y, "#f87171", 18, 220);
        addPopup(state.player.x, state.player.y - 40, "哎呀小心陨石！", "#fca5a5");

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

        // 星空背景始终平滑流动
        for (const s of state.stars) {
            s.y += s.speed * dt;
            s.twinkle += dt * 3;
            if (s.y > height + 4) {
                s.y = -4;
                s.x = Math.random() * width;
            }
        }
        for (const pl of state.planets) {
            pl.y += pl.speed * dt;
            if (pl.y - pl.r > height + 30) {
                pl.y = -pl.r - 30;
                pl.x = 40 + Math.random() * Math.max(40, width - 80);
            }
        }

        if (state.phase !== "playing") return;

        // 冷却与增益计时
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

        // 波次推进
        state.waveTimer += dt;
        if (state.waveTimer >= 18) {
            state.waveTimer = 0;
            state.wave += 1;
            audio.playLevelUp();
            addPopup(width * 0.5, height * 0.35, `🚀 第 ${state.wave} 波来啦！`, "#7dd3fc");
            if (state.wave % 3 === 0 && state.ufoSpawnedForWave !== state.wave) {
                state.ufoSpawnedForWave = state.wave;
                spawnUfo();
            }
        }

        // 飞船移动（虚拟摇杆 + 键盘）
        const vec = controls.getVector();
        const moveSpeed = state.dashActiveTimer > 0 ? 410 : 300;
        const p = state.player;
        p.vx = vec.x * moveSpeed;
        p.vy = vec.y * moveSpeed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.tilt += (vec.x * 0.28 - p.tilt) * Math.min(1, dt * 12);

        p.blinkTimer -= dt;
        if (p.blinkTimer < -0.15) p.blinkTimer = 2.2 + Math.random() * 2.5;

        const minY = 58;
        const maxY = height - (height < 520 ? 34 : 40);
        p.x = Math.max(p.radius + 8, Math.min(width - p.radius - 8, p.x));
        p.y = Math.max(minY, Math.min(maxY, p.y));

        // 发射激光（按住发射键自动连发）
        if (controls.isPressed("fire") && state.fireCooldown <= 0) {
            fireBullets();
        }

        // 彩虹大招光束持续伤害
        if (state.ultActiveTimer > 0) {
            const beamHalfW = 42;
            for (let i = state.meteors.length - 1; i >= 0; i--) {
                const m = state.meteors[i];
                if (m.y < p.y && Math.abs(m.x - p.x) <= beamHalfW + m.radius) {
                    destroyMeteor(m, i);
                }
            }
            for (let i = state.enemyOrbs.length - 1; i >= 0; i--) {
                const orb = state.enemyOrbs[i];
                if (orb.y < p.y && Math.abs(orb.x - p.x) <= beamHalfW + orb.r) {
                    spawnParticles(orb.x, orb.y, "#fde047", 6, 90);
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
                        audio.playExplosion(true);
                        spawnParticles(u.x, u.y, "#f472b6", 28, 240);
                        spawnPickup(u.x, u.y, true);
                        addPopup(u.x, u.y, "🛸 击落飞碟 +180!", "#fde047");
                        state.ufos.splice(i, 1);
                    }
                }
            }
        }

        // 更新己方子弹
        for (let i = state.bullets.length - 1; i >= 0; i--) {
            const b = state.bullets[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (b.y < -20 || b.x < -20 || b.x > width + 20) {
                state.bullets.splice(i, 1);
            }
        }

        // 生成陨石
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
            spawnMeteor();
            const interval = Math.max(0.38, 1.12 - state.wave * 0.08);
            state.spawnTimer = interval * (0.75 + Math.random() * 0.5);
        }

        // 更新陨石与碰撞检测
        for (let i = state.meteors.length - 1; i >= 0; i--) {
            const m = state.meteors[i];
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            m.rot += m.rotSpeed * dt;
            if (m.flash > 0) m.flash -= dt;

            if (m.x - m.radius < 4 && m.vx < 0) m.vx *= -1;
            if (m.x + m.radius > width - 4 && m.vx > 0) m.vx *= -1;

            if (m.y - m.radius > height + 30) {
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
                        spawnParticles(b.x, b.y, "#fde047", 4, 75);
                    }
                }
            }
            if (destroyed) continue;

            // 与青蛙飞船碰撞
            if (Math.hypot(p.x - m.x, p.y - m.y) <= p.radius + m.radius * 0.85) {
                if (state.dashActiveTimer > 0) {
                    destroyMeteor(m, i);
                } else {
                    spawnParticles(m.x, m.y, "#fb7185", 10, 140);
                    state.meteors.splice(i, 1);
                    hurtPlayer();
                    if (state.phase !== "playing") return;
                }
            }
        }

        // 更新 UFO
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
                    y: u.y + 18,
                    vx: Math.cos(ang) * 165,
                    vy: Math.sin(ang) * 165,
                    r: 8
                });
            }

            for (let j = state.bullets.length - 1; j >= 0; j--) {
                const b = state.bullets[j];
                if (Math.hypot(b.x - u.x, b.y - u.y) <= u.radius + b.r) {
                    state.bullets.splice(j, 1);
                    u.hp -= b.dmg;
                    u.flash = 0.08;
                    audio.playHit();
                    spawnParticles(b.x, b.y, "#f472b6", 5, 90);
                    if (u.hp <= 0) {
                        state.score += 180;
                        if (state.score > state.highScore) state.highScore = state.score;
                        state.ultCharge = Math.min(100, state.ultCharge + 25);
                        audio.playExplosion(true);
                        stage.triggerShake(10, 0.3);
                        spawnParticles(u.x, u.y, "#f472b6", 28, 220);
                        spawnPickup(u.x, u.y, true);
                        addPopup(u.x, u.y, "🛸 击败飞碟 +180!", "#fde047");
                        state.ufos.splice(i, 1);
                        break;
                    }
                }
            }
        }

        // 更新敌方能量球
        for (let i = state.enemyOrbs.length - 1; i >= 0; i--) {
            const orb = state.enemyOrbs[i];
            orb.x += orb.vx * dt;
            orb.y += orb.vy * dt;
            if (orb.y > height + 20 || orb.x < -20 || orb.x > width + 20) {
                state.enemyOrbs.splice(i, 1);
                continue;
            }
            if (Math.hypot(orb.x - p.x, orb.y - p.y) <= p.radius + orb.r) {
                state.enemyOrbs.splice(i, 1);
                if (state.dashActiveTimer > 0) {
                    spawnParticles(orb.x, orb.y, "#7dd3fc", 8, 120);
                } else {
                    hurtPlayer();
                    if (state.phase !== "playing") return;
                }
            }
        }

        // 更新掉落道具
        for (let i = state.pickups.length - 1; i >= 0; i--) {
            const pk = state.pickups[i];
            pk.bob += dt * 5;
            if (state.magnetTimer > 0) {
                const dx = p.x - pk.x;
                const dy = p.y - pk.y;
                const dist = Math.hypot(dx, dy) || 1;
                if (dist < 260) {
                    pk.x += (dx / dist) * 280 * dt;
                    pk.y += (dy / dist) * 280 * dt;
                } else {
                    pk.y += pk.vy * dt;
                }
            } else {
                pk.y += pk.vy * dt;
            }

            if (pk.y > height + 30) {
                state.pickups.splice(i, 1);
                continue;
            }

            if (Math.hypot(p.x - pk.x, p.y - pk.y) <= p.radius + pk.radius + 6) {
                state.pickups.splice(i, 1);
                audio.playPickup();
                if (pk.type === "star") {
                    state.score += 30;
                    state.ultCharge = Math.min(100, state.ultCharge + 18);
                    addPopup(pk.x, pk.y, "⭐ +30 能量!", "#fde047");
                } else if (pk.type === "triple") {
                    state.tripleShotTimer = 10;
                    addPopup(pk.x, pk.y, "🔫 三向激光炮 10秒!", "#86efac");
                } else if (pk.type === "heart") {
                    if (state.hearts < MAX_HEARTS) state.hearts += 1;
                    else state.score += 50;
                    addPopup(pk.x, pk.y, "💚 生命 +1!", "#4ade80");
                } else if (pk.type === "magnet") {
                    state.magnetTimer = 8;
                    addPopup(pk.x, pk.y, "🧲 星星磁铁 8秒!", "#7dd3fc");
                }
                if (state.score > state.highScore) state.highScore = state.score;
                spawnParticles(pk.x, pk.y, "#fde047", 10, 120);
            }
        }

        // 更新粒子与飘字
        for (let i = state.particles.length - 1; i >= 0; i--) {
            const pt = state.particles[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.life -= dt;
            if (pt.life <= 0) state.particles.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            const pop = state.popups[i];
            pop.y -= 36 * dt;
            pop.life -= dt;
            if (pop.life <= 0) state.popups.splice(i, 1);
        }

        updateHud();
    }

    function drawFrogShip(ctx, p) {
        if (state.invulnTimer > 0 && Math.floor(state.time * 18) % 2 === 0 && state.dashActiveTimer <= 0) {
            return;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.tilt);

        // 双喷射尾焰
        const flameLen = 14 + Math.sin(state.time * 38) * 5;
        [-11, 11].forEach((fx) => {
            const grad = ctx.createLinearGradient(fx, 16, fx, 16 + flameLen);
            grad.addColorStop(0, "#fef08a");
            grad.addColorStop(0.5, "#fb923c");
            grad.addColorStop(1, "rgba(249,115,22,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(fx - 4, 16);
            ctx.lineTo(fx + 4, 16);
            ctx.lineTo(fx, 16 + flameLen);
            ctx.closePath();
            ctx.fill();
        });

        // 飞船机翼与主船体
        ctx.fillStyle = "#16a34a";
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(26, 14);
        ctx.lineTo(10, 18);
        ctx.lineTo(-10, 18);
        ctx.lineTo(-26, 14);
        ctx.closePath();
        ctx.fill();

        // 金色飞翼边缘
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 透明玻璃太空舱
        ctx.fillStyle = "rgba(186, 230, 253, 0.38)";
        ctx.beginPath();
        ctx.arc(0, -2, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 可爱青蛙舰长脑袋
        ctx.fillStyle = "#4ade80";
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // 青蛙大眼睛
        const blinking = p.blinkTimer < 0;
        [-5, 5].forEach((ex) => {
            ctx.fillStyle = "#4ade80";
            ctx.beginPath();
            ctx.arc(ex, -8, 4.4, 0, Math.PI * 2);
            ctx.fill();
            if (blinking) {
                ctx.strokeStyle = "#0f172a";
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(ex - 2.2, -8);
                ctx.lineTo(ex + 2.2, -8);
                ctx.stroke();
            } else {
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(ex, -8, 2.7, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#0f172a";
                ctx.beginPath();
                ctx.arc(ex, -8.3, 1.4, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        // 开心微笑嘴巴
        ctx.strokeStyle = "#064e3b";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 1, 5, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        // 护盾气泡光环
        if (state.dashActiveTimer > 0) {
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 3;
            ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
            ctx.beginPath();
            ctx.arc(0, -2, 34 + Math.sin(state.time * 16) * 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawMeteor(ctx, m) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rot);

        ctx.beginPath();
        const n = m.verts.length;
        for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2;
            const r = m.radius * m.verts[i];
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();

        if (m.flash > 0) {
            ctx.fillStyle = "#ffffff";
        } else if (m.kind === "crystal") {
            const g = ctx.createLinearGradient(-m.radius, -m.radius, m.radius, m.radius);
            g.addColorStop(0, "#f472b6");
            g.addColorStop(1, "#a855f7");
            ctx.fillStyle = g;
        } else if (m.kind === "giant") {
            const g = ctx.createRadialGradient(-6, -6, 4, 0, 0, m.radius);
            g.addColorStop(0, "#b45309");
            g.addColorStop(1, "#451a03");
            ctx.fillStyle = g;
        } else {
            ctx.fillStyle = "#64748b";
        }
        ctx.fill();

        ctx.lineWidth = m.kind === "crystal" ? 2.2 : 1.8;
        ctx.strokeStyle = m.kind === "crystal" ? "#fbcfe8" : m.kind === "giant" ? "#fb923c" : "#94a3b8";
        ctx.stroke();

        // 巨型熔岩裂纹或小陨石坑
        if (m.kind === "giant") {
            ctx.strokeStyle = "#fb923c";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-m.radius * 0.45, -m.radius * 0.2);
            ctx.lineTo(0, m.radius * 0.1);
            ctx.lineTo(m.radius * 0.38, -m.radius * 0.15);
            ctx.stroke();
        } else if (m.kind === "normal") {
            ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
            ctx.beginPath();
            ctx.arc(-m.radius * 0.25, -m.radius * 0.15, m.radius * 0.22, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    function renderGame(ctx, size) {
        const { width, height } = size;
        const shake = stage.getShakeOffset();

        ctx.save();
        ctx.translate(shake.x, shake.y);

        // 深空渐变背景
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, "#050b1f");
        bgGrad.addColorStop(0.55, "#0b1433");
        bgGrad.addColorStop(1, "#111b3d");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(-16, -16, width + 32, height + 32);

        // 远景糖果星球
        for (const pl of state.planets) {
            ctx.save();
            ctx.globalAlpha = 0.55;
            const pg = ctx.createRadialGradient(pl.x - pl.r * 0.3, pl.y - pl.r * 0.3, 4, pl.x, pl.y, pl.r);
            pg.addColorStop(0, pl.colorA);
            pg.addColorStop(1, pl.colorB);
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
            ctx.fill();
            if (pl.ring) {
                ctx.strokeStyle = "rgba(253, 224, 71, 0.65)";
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.ellipse(pl.x, pl.y, pl.r * 1.55, pl.r * 0.42, -0.25, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 闪烁星空
        for (const s of state.stars) {
            ctx.globalAlpha = 0.45 + 0.5 * Math.abs(Math.sin(s.twinkle));
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 彩虹超级大激光
        if (state.ultActiveTimer > 0) {
            const px = state.player.x;
            const py = state.player.y - 24;
            const beamColors = ["#f43f5e", "#f59e0b", "#fde047", "#4ade80", "#38bdf8", "#a855f7"];
            const stripeW = 12;
            const startX = px - (beamColors.length * stripeW) / 2;
            ctx.save();
            ctx.globalAlpha = 0.88;
            beamColors.forEach((col, idx) => {
                ctx.fillStyle = col;
                ctx.fillRect(startX + idx * stripeW, 0, stripeW + 1, py);
            });
            ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
            ctx.fillRect(px - 10, 0, 20, py);
            ctx.restore();
        }

        // 掉落道具
        for (const pk of state.pickups) {
            const bobY = pk.y + Math.sin(pk.bob) * 4;
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
            ctx.strokeStyle = pk.type === "heart" ? "#4ade80" : pk.type === "triple" ? "#fde047" : "#7dd3fc";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pk.x, bobY, pk.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.font = "17px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const icon = pk.type === "star" ? "⭐" : pk.type === "triple" ? "🔫" : pk.type === "heart" ? "💚" : "🧲";
            ctx.fillText(icon, pk.x, bobY + 1);
            ctx.restore();
        }

        // 己方子弹
        for (const b of state.bullets) {
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.roundRect(b.x - 3, b.y - 9, 6, 18, 3);
            ctx.fill();
        }

        // 敌方能量球
        for (const orb of state.enemyOrbs) {
            ctx.fillStyle = "#f472b6";
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#fdf2f8";
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.r * 0.45, 0, Math.PI * 2);
            ctx.fill();
        }

        // 陨石
        for (const m of state.meteors) {
            drawMeteor(ctx, m);
        }

        // 外星小飞碟 Boss
        for (const u of state.ufos) {
            ctx.save();
            ctx.translate(u.x, u.y);
            ctx.fillStyle = u.flash > 0 ? "#ffffff" : "#a855f7";
            ctx.beginPath();
            ctx.ellipse(0, 4, u.radius, 13, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#7dd3fc";
            ctx.beginPath();
            ctx.arc(0, -4, 14, Math.PI, 0);
            ctx.fill();
            // 血条
            ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
            ctx.fillRect(-26, -28, 52, 6);
            ctx.fillStyle = "#f472b6";
            ctx.fillRect(-26, -28, Math.max(0, (u.hp / u.maxHp) * 52), 6);
            ctx.restore();
        }

        // 青蛙舰长飞船
        drawFrogShip(ctx, state.player);

        // 粒子特效
        for (const pt of state.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 飘字反馈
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
                frameCount: state.frameCount
            };
        }
    });

    initBackdrop();
    resetPlayerPosition();
    updateHud();
    controls.setVisible(false);
    stage.start(updateGame, renderGame);
})();
