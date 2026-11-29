/**
 * games/frog-fruit-catch/game.js - 《🍓 小青蛙接水果大派对》
 * 全 AI 精绘 3D 绘本果园接宝游戏：
 * 1. 左右操控举竹篮小青蛙接住草莓、芒果、西瓜和星星蛋糕（连击享最高 x3 加成）；
 * 2. 按【🧲 吸果磁铁】吸聚全屏美味水果，按【⚡ 闪现冲刺】快速冲刺并弹开调皮蜜蜂；
 * 3. 集满目标分数过关进入下一场更热闹的果园派对！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-fruit-catch/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgOrchard: `${ASSET_BASE}bg_orchard.webp`,
        frog: `${ASSET_BASE}frog_basket.png`,
        strawberry: `${ASSET_BASE}fruit_strawberry.png`,
        mango: `${ASSET_BASE}fruit_mango.png`,
        watermelon: `${ASSET_BASE}fruit_watermelon.png`,
        cake: `${ASSET_BASE}fruit_cake.png`,
        bee: `${ASSET_BASE}hazard_bee.png`,
        vfxShield: "/shared/assets/vfx_shield.webp",
        vfxExplosion: "/shared/assets/vfx_explosion.webp"
    };

    const images = {};
    let assetsLoadedCount = 0;

    Object.entries(IMAGE_SOURCES).forEach(([key, url]) => {
        const img = new Image();
        img.decoding = "async";
        img.addEventListener("load", () => {
            assetsLoadedCount += 1;
        });
        img.src = url;
        images[key] = img;
    });

    function imgReady(img) {
        return Boolean(img && img.complete && img.naturalWidth > 0);
    }

    const canvas = document.getElementById("gameCanvas");
    const controlsLayer = document.getElementById("controlsLayer");
    const startOverlay = document.getElementById("startOverlay");
    const clearOverlay = document.getElementById("clearOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");

    const levelText = document.getElementById("levelText");
    const heartsText = document.getElementById("heartsText");
    const comboText = document.getElementById("comboText");
    const scoreText = document.getElementById("scoreText");
    const targetText = document.getElementById("targetText");

    const startBtn = document.getElementById("startBtn");
    const nextLevelBtn = document.getElementById("nextLevelBtn");
    const replayBtn = document.getElementById("replayBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");
    const diffPicker = document.getElementById("difficultyPicker");

    const clearTitle = document.getElementById("clearTitle");
    const clearSubtitle = document.getElementById("clearSubtitle");
    const finalLevelText = document.getElementById("finalLevelText");
    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");

    const DIFFICULTY_CFG = {
        easy: { label: "🌟 轻松", speed: 440, fallMul: 0.78, spawnEvery: 0.72, beeChance: 0.10, baseGoal: 320, hearts: 4 },
        normal: { label: "🍓 欢乐", speed: 490, fallMul: 1.0, spawnEvery: 0.56, beeChance: 0.16, baseGoal: 450, hearts: 3 },
        master: { label: "🔥 派对王", speed: 550, fallMul: 1.24, spawnEvery: 0.44, beeChance: 0.22, baseGoal: 620, hearts: 3 }
    };

    const FRUIT_TYPES = [
        { kind: "strawberry", key: "strawberry", pts: 20, weight: 38, size: 46, fall: 185 },
        { kind: "mango", key: "mango", pts: 30, weight: 30, size: 50, fall: 205 },
        { kind: "watermelon", key: "watermelon", pts: 45, weight: 22, size: 54, fall: 225 },
        { kind: "cake", key: "cake", pts: 100, weight: 10, size: 54, fall: 245 }
    ];

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-fruit-catch");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "dash", label: "闪现冲刺", icon: "⚡", size: "lg", color: "#f97316", key: "Space" },
            { id: "magnet", label: "吸果磁铁", icon: "🧲", size: "md", color: "#facc15", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "over"
        difficulty: "normal",
        level: 1,
        score: 0,
        levelScore: 0,
        levelGoal: 450,
        highScore: storage.getHighScore(),
        hearts: 3,
        maxHearts: 3,
        combo: 0,
        caughtCount: 0,
        frameCount: 0,
        elapsed: 0,
        spawnCd: 0.3,
        arenaW: 560,
        items: [],
        bursts: [],
        popups: [],
        player: {
            x: 280,
            facing: 1,
            dashTimer: 0,
            dashCd: 0,
            magnetTimer: 0,
            magnetCd: 0,
            invulnTimer: 0,
            bobPhase: 0
        }
    };

    function currentDiffCfg() {
        return DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
    }

    function getArenaWidth() {
        const w = canvas.clientWidth || window.innerWidth || 560;
        return Math.max(320, Math.min(680, w));
    }

    function addPopup(wx, wy, text, color = "#fde047") {
        state.popups.push({ x: wx, y: wy, yOff: 0, text, color, life: 1.0 });
    }

    function addBurst(wx, wy, size = 72) {
        state.bursts.push({ x: wx, y: wy, size, life: 0.4, maxLife: 0.4 });
    }

    function spawnFallingItem() {
        const diff = currentDiffCfg();
        const aw = state.arenaW;
        const margin = 44;
        const x = margin + Math.random() * Math.max(40, aw - margin * 2);
        const speedMul = diff.fallMul * (1 + (state.level - 1) * 0.12);

        if (Math.random() < Math.min(0.28, diff.beeChance + (state.level - 1) * 0.02)) {
            state.items.push({
                kind: "bee",
                key: "bee",
                x,
                y: -44,
                size: 52,
                pts: 0,
                vy: (190 + Math.random() * 55) * speedMul,
                swayAmp: 36 + Math.random() * 24,
                phase: Math.random() * Math.PI * 2
            });
            return;
        }

        const totalWeight = FRUIT_TYPES.reduce((s, f) => s + f.weight, 0);
        let roll = Math.random() * totalWeight;
        let pick = FRUIT_TYPES[0];
        for (const f of FRUIT_TYPES) {
            roll -= f.weight;
            if (roll <= 0) {
                pick = f;
                break;
            }
        }
        state.items.push({
            kind: pick.kind,
            key: pick.key,
            x,
            y: -40,
            size: pick.size,
            pts: pick.pts,
            vy: pick.fall * speedMul,
            swayAmp: 12 + Math.random() * 14,
            phase: Math.random() * Math.PI * 2
        });
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        state.arenaW = getArenaWidth();
        state.levelScore = 0;
        state.levelGoal = diff.baseGoal + (levelNum - 1) * 220;
        state.combo = 0;
        state.items = [];
        state.bursts = [];
        state.popups = [];
        state.spawnCd = 0.2;

        state.player.x = state.arenaW * 0.5;
        state.player.facing = 1;
        state.player.dashTimer = 0;
        state.player.dashCd = 0;
        state.player.magnetTimer = 0;
        state.player.magnetCd = 0;
        state.player.invulnTimer = 1.0;

        // Pre-seed 3 cheerful fruits right at launch for immediate fun
        for (let i = 0; i < 3; i++) {
            const f = FRUIT_TYPES[i % 3];
            state.items.push({
                kind: f.kind,
                key: f.key,
                x: state.arenaW * (0.25 + i * 0.25),
                y: 90 + i * 70,
                size: f.size,
                pts: f.pts,
                vy: f.fall * diff.fallMul,
                swayAmp: 12,
                phase: i * 1.4
            });
        }
    }

    function triggerDash() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.dashCd > 0) return false;
        p.dashTimer = 0.75;
        p.dashCd = 2.5;
        p.invulnTimer = Math.max(p.invulnTimer, 0.85);
        audio.playButton();
        addBurst(p.x, (canvas.clientHeight || 820) - 115, 70);
        addPopup(p.x, (canvas.clientHeight || 820) - 155, "⚡ 闪现冲刺！", "#fdba74");
        return true;
    }

    function triggerMagnet() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.magnetCd > 0) return false;
        p.magnetTimer = 4.2;
        p.magnetCd = 7.0;
        audio.playShield();
        addPopup(p.x, (canvas.clientHeight || 820) - 155, "🧲 吸果磁铁启动！", "#fde047");
        return true;
    }

    controls.onButtonPress("dash", () => {
        triggerDash();
    });

    controls.onButtonPress("magnet", () => {
        triggerMagnet();
    });

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        levelText.textContent = String(state.level);
        heartsText.textContent = String(Math.max(0, state.hearts));
        comboText.textContent = String(state.combo);
        scoreText.textContent = String(state.levelScore);
        targetText.textContent = String(state.levelGoal);
        controls.setCooldown("dash", state.player.dashCd, 2.5);
        controls.setCooldown("magnet", state.player.magnetCd, 7.0);
    }

    function startPartyLevel(resetAll = false) {
        audio.unlock();
        audio.playButton();
        const diff = currentDiffCfg();
        if (resetAll) {
            state.level = 1;
            state.score = 0;
            state.caughtCount = 0;
        }
        state.maxHearts = diff.hearts;
        state.hearts = diff.hearts;
        state.elapsed = 0;
        state.frameCount = 0;
        buildLevel(state.level);
        state.phase = "playing";
        stage.resume();
        pauseBtn.setAttribute("aria-pressed", "false");
        startOverlay.classList.add("is-hidden");
        clearOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        syncHud();
    }

    function finishPartyStage(won) {
        if (state.phase !== "playing") return;
        state.phase = won ? "cleared" : "over";
        if (won) {
            const bonus = 180 + state.level * 90 + state.hearts * 50;
            state.score += bonus;
            audio.playLevelUp();
            clearTitle.textContent = `🎉 第 ${state.level} 关水果装满篮子啦！`;
            clearSubtitle.textContent = `接住了超多香甜水果，赢得派对奖励 +${bonus} 分！下一关还有更多蛋糕哦！`;
            nextLevelBtn.classList.remove("is-hidden");
        } else {
            audio.playHurt();
            clearTitle.textContent = "🐝 小蜜蜂追累啦！休息再战！";
            clearSubtitle.textContent = "记得用【🧲 吸果磁铁】和【⚡ 闪现冲刺】避开小蜜蜂再拿高分哦！";
            nextLevelBtn.classList.add("is-hidden");
        }
        const saved = storage.submitScore(state.score);
        state.highScore = saved.highScore;
        finalLevelText.textContent = `第${state.level}关`;
        finalScoreText.textContent = String(state.score);
        finalHighScoreText.textContent = String(state.highScore);
        syncHud();
        clearOverlay.classList.remove("is-hidden");
    }

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;

        const diff = currentDiffCfg();
        const p = state.player;
        const aw = getArenaWidth();
        state.arenaW = aw;
        const h = canvas.clientHeight || window.innerHeight || 820;
        const basketY = h - Math.max(98, h * 0.14);

        if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
        if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
        if (p.magnetCd > 0) p.magnetCd = Math.max(0, p.magnetCd - dt);
        if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

        const vec = controls.getVector();
        const spd = diff.speed * (p.dashTimer > 0 ? 1.78 : 1.0);
        if (Math.abs(vec.x) > 0.06) {
            p.x += vec.x * spd * dt;
            p.facing = vec.x >= 0 ? 1 : -1;
            p.bobPhase += dt * 16;
        } else if (p.dashTimer > 0) {
            p.x += p.facing * spd * 0.72 * dt;
            p.bobPhase += dt * 16;
        }
        p.x = Math.max(46, Math.min(aw - 46, p.x));

        state.spawnCd -= dt;
        if (state.spawnCd <= 0) {
            spawnFallingItem();
            state.spawnCd = Math.max(0.28, diff.spawnEvery - (state.level - 1) * 0.04);
        }

        for (let i = state.items.length - 1; i >= 0; i--) {
            const it = state.items[i];
            it.y += it.vy * dt;
            it.x += Math.sin(state.elapsed * 3.2 + it.phase) * it.swayAmp * dt;
            it.x = Math.max(30, Math.min(aw - 30, it.x));

            if (p.magnetTimer > 0 && it.kind !== "bee") {
                const dx = p.x - it.x;
                const dy = basketY - it.y;
                const d = Math.hypot(dx, dy) || 1;
                if (d < 360) {
                    it.x += (dx / d) * 390 * dt;
                    it.y += (dy / d) * 260 * dt;
                }
            }

            if (Math.hypot(p.x - it.x, basketY - it.y) < 54) {
                state.items.splice(i, 1);
                if (it.kind === "bee") {
                    if (p.dashTimer > 0 || p.magnetTimer > 0) {
                        state.score += 25;
                        state.levelScore += 25;
                        audio.playPickup();
                        addBurst(it.x, it.y, 70);
                        addPopup(it.x, it.y - 24, "+25 🐝 弹开蜜蜂！", "#86efac");
                    } else if (p.invulnTimer <= 0) {
                        state.hearts -= 1;
                        state.combo = 0;
                        p.invulnTimer = 1.8;
                        audio.playHurt();
                        stage.triggerShake(6, 0.2);
                        addBurst(it.x, it.y, 76);
                        addPopup(p.x, basketY - 46, "🐝 哎呀蛰到篮子啦！", "#fda4af");
                        if (state.hearts <= 0) {
                            finishPartyStage(false);
                            return;
                        }
                    }
                } else {
                    state.combo += 1;
                    state.caughtCount += 1;
                    const mul = state.combo >= 6 ? 3 : (state.combo >= 3 ? 2 : 1);
                    const gained = it.pts * mul;
                    state.score += gained;
                    state.levelScore += gained;
                    if (it.kind === "cake" && state.hearts < state.maxHearts) {
                        state.hearts += 1;
                    }
                    audio.playPickup();
                    addBurst(it.x, basketY - 12, 66);
                    addPopup(
                        it.x,
                        basketY - 42,
                        it.kind === "cake" ? `+${gained} 🎂 +❤️!` : (mul > 1 ? `+${gained} x${mul} 🔥` : `+${gained} 🍓`),
                        mul >= 3 ? "#f472b6" : "#fde047"
                    );
                    if (state.levelScore >= state.levelGoal) {
                        finishPartyStage(true);
                        return;
                    }
                }
                continue;
            }

            if (it.y > h + 56) {
                if (it.kind !== "bee") {
                    state.combo = 0;
                }
                state.items.splice(i, 1);
            }
        }

        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            state.popups[i].life -= dt;
            state.popups[i].yOff += 34 * dt;
            if (state.popups[i].life <= 0) state.popups.splice(i, 1);
        }

        syncHud();
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width || 560;
        const h = metrics.height || 820;
        const shake = stage.getShakeOffset();
        const aw = getArenaWidth();
        state.arenaW = aw;
        const offsetX = Math.round((w - aw) * 0.5);

        ctx.fillStyle = "#2f5d1e";
        ctx.fillRect(0, 0, w, h);

        if (imgReady(images.bgOrchard)) {
            const scale = Math.max(w / images.bgOrchard.naturalWidth, h / images.bgOrchard.naturalHeight);
            const bw = images.bgOrchard.naturalWidth * scale;
            const bh = images.bgOrchard.naturalHeight * scale;
            ctx.drawImage(images.bgOrchard, (w - bw) * 0.5, (h - bh) * 0.5, bw, bh);
        }

        ctx.save();
        ctx.translate(offsetX + shake.x, shake.y);

        // 1. Falling Fruits & Honeybees
        for (const it of state.items) {
            const spr = images[it.key];
            if (!imgReady(spr)) continue;
            ctx.save();
            ctx.translate(it.x, it.y);
            ctx.rotate(Math.sin(state.elapsed * 3.5 + it.phase) * 0.14);
            ctx.drawImage(spr, -it.size * 0.5, -it.size * 0.5, it.size, it.size);
            ctx.restore();
        }

        // 2. Player Basket Frog
        const p = state.player;
        const basketY = h - Math.max(98, h * 0.14);
        const fSz = 92;
        const bounce = Math.abs(Math.sin(p.bobPhase)) * 4;

        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
        ctx.beginPath();
        ctx.ellipse(p.x, basketY + fSz * 0.42, fSz * 0.40, fSz * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.58;
        }
        ctx.translate(p.x, basketY - bounce);
        ctx.scale(p.facing, 1);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -fSz * 0.5, -fSz * 0.5, fSz, fSz);
        }
        ctx.restore();

        if ((p.magnetTimer > 0 || p.dashTimer > 0) && imgReady(images.vfxShield)) {
            const sh = fSz * 1.48;
            ctx.save();
            ctx.translate(p.x, basketY);
            ctx.rotate(state.elapsed * 2.4);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = 0.72;
            ctx.drawImage(images.vfxShield, -sh * 0.5, -sh * 0.5, sh, sh);
            ctx.restore();
        }

        // 3. Bursts & Popups
        if (imgReady(images.vfxExplosion)) {
            for (const b of state.bursts) {
                const frac = 1 - b.life / b.maxLife;
                const sz = b.size * (0.65 + frac * 0.55);
                ctx.save();
                ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
                ctx.globalCompositeOperation = "lighter";
                ctx.drawImage(images.vfxExplosion, b.x - sz * 0.5, b.y - sz * 0.5, sz, sz);
                ctx.restore();
            }
        }
        for (const pop of state.popups) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.3));
            ctx.font = "900 15px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
            ctx.fillStyle = pop.color;
            ctx.strokeText(pop.text, pop.x, pop.y - pop.yOff);
            ctx.fillText(pop.text, pop.x, pop.y - pop.yOff);
            ctx.restore();
        }

        ctx.restore();
    }

    const stage = Kit.createCanvasStage(canvas, { maxDpr: 2 });

    function setGamePaused(flag) {
        const shouldPause = Boolean(flag);
        if (shouldPause) stage.pause();
        else stage.resume();
        if (state.phase === "playing") {
            pauseOverlay.classList.toggle("is-hidden", !shouldPause);
            pauseBtn.setAttribute("aria-pressed", shouldPause ? "true" : "false");
            syncHud();
        }
    }

    Kit.createStudioBridge("frog-fruit-catch", audio, stage, {
        onExternalPause(paused) {
            if (state.phase === "playing") setGamePaused(paused);
        }
    });

    if (diffPicker) {
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                audio.unlock();
                audio.playButton();
                state.difficulty = btn.getAttribute("data-diff") || "normal";
                syncDifficultyUi();
            });
        });
    }

    startBtn.addEventListener("click", () => startPartyLevel(true));
    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startPartyLevel(false);
    });
    replayBtn.addEventListener("click", () => startPartyLevel(false));
    pauseBtn.addEventListener("click", () => {
        audio.unlock();
        if (state.phase !== "playing") return;
        setGamePaused(!stage.isPaused());
    });
    resumeBtn.addEventListener("click", () => {
        audio.unlock();
        audio.playButton();
        setGamePaused(false);
    });

    buildLevel(1);
    syncDifficultyUi();
    syncHud();
    stage.start(
        (dt) => updateGame(dt),
        (ctx, metrics) => renderGame(ctx, metrics)
    );

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        enumerable: true,
        get() {
            return {
                phase: state.phase,
                level: state.level,
                difficulty: state.difficulty,
                score: state.score,
                levelScore: state.levelScore,
                levelGoal: state.levelGoal,
                highScore: state.highScore,
                hearts: state.hearts,
                combo: state.combo,
                caughtCount: state.caughtCount,
                magnetActive: state.player.magnetTimer > 0,
                dashActive: state.player.dashTimer > 0,
                fallingCount: state.items.length,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
