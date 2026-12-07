/**
 * games/frog-meteor-shower/game.js - 《🌠 小青蛙追流星大冒险》
 * 全 AI 精绘 3D 星空追逐流星雨游戏：
 * 1. 全向摇杆控制飞船小青蛙在闪烁星海中接住金色火焰流星、水晶蓝流星与彩虹魔法流星（附拖尾光影残像）；
 * 2. 按【🌠 星光许愿爆】将全屏乌云陨石转化为可收集金流星，按【🧲 吸星护盾】开启自动吸星保护罩；
 * 3. 接满本夜目标颗数的流星即可欢呼过关，解锁下一夜更璀璨的流星雨！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-meteor-shower/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgStarry: `${ASSET_BASE}bg_starry.webp`,
        frog: `${ASSET_BASE}frog_star_rider.png`,
        meteorGold: `${ASSET_BASE}meteor_gold.png`,
        meteorRainbow: `${ASSET_BASE}meteor_rainbow.png`,
        meteorCyan: `${ASSET_BASE}meteor_cyan.png`,
        wishJar: `${ASSET_BASE}item_wish_jar.png`,
        cloudRock: `${ASSET_BASE}hazard_cloud_rock.png`,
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
    const meteorsText = document.getElementById("meteorsText");
    const scoreText = document.getElementById("scoreText");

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
        easy: { label: "🌟 许愿星", speed: 255, fallMul: 0.78, spawnEvery: 0.62, rockChance: 0.14, goalBase: 10, hearts: 4 },
        normal: { label: "🌠 流星雨", speed: 280, fallMul: 1.0, spawnEvery: 0.48, rockChance: 0.20, goalBase: 14, hearts: 3 },
        master: { label: "🔥 极光夜", speed: 305, fallMul: 1.24, spawnEvery: 0.38, rockChance: 0.26, goalBase: 18, hearts: 3 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-meteor-shower");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "wish", label: "星光许愿爆", icon: "🌠", size: "lg", color: "#facc15", key: "Space" },
            { id: "magnet", label: "吸星护盾", icon: "🧲", size: "md", color: "#38bdf8", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "over"
        difficulty: "normal",
        level: 1,
        score: 0,
        highScore: storage.getHighScore(),
        hearts: 3,
        maxHearts: 3,
        caughtMeteors: 0,
        goalMeteors: 14,
        frameCount: 0,
        elapsed: 0,
        spawnCd: 0.2,
        arenaW: 560,
        arenaH: 820,
        objects: [],
        bursts: [],
        popups: [],
        player: {
            x: 280,
            y: 520,
            facing: 1,
            tilt: 0,
            wishCd: 0,
            magnetTimer: 0,
            magnetCd: 0,
            invulnTimer: 0
        }
    };

    function currentDiffCfg() {
        return DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
    }

    function getArenaDims() {
        const w = canvas.clientWidth || window.innerWidth || 560;
        const h = canvas.clientHeight || window.innerHeight || 820;
        return {
            w: Math.max(320, Math.min(660, w)),
            h: Math.max(460, h)
        };
    }

    function addPopup(wx, wy, text, color = "#fde047") {
        state.popups.push({ x: wx, y: wy, yOff: 0, text, color, life: 1.0 });
    }

    function addBurst(wx, wy, size = 78) {
        state.bursts.push({ x: wx, y: wy, size, life: 0.42, maxLife: 0.42 });
    }

    function makeMeteorSpec(kind, x, y, speedMul) {
        const vx = (Math.random() - 0.5) * 140 * speedMul;
        const vy = (175 + Math.random() * 85) * speedMul;
        if (kind === "rock") {
            return {
                kind: "rock",
                key: "cloudRock",
                pts: 0,
                size: 52,
                x,
                y,
                vx: (Math.random() - 0.5) * 90 * speedMul,
                vy: (155 + Math.random() * 55) * speedMul,
                trail: [],
                phase: Math.random() * Math.PI * 2
            };
        }
        if (kind === "jar") {
            return {
                kind: "jar",
                key: "wishJar",
                pts: 80,
                size: 48,
                x,
                y,
                vx: (Math.random() - 0.5) * 45,
                vy: 140 * speedMul,
                trail: [],
                phase: Math.random() * Math.PI * 2
            };
        }
        const map = {
            gold: { key: "meteorGold", pts: 30, size: 54 },
            cyan: { key: "meteorCyan", pts: 45, size: 48 },
            rainbow: { key: "meteorRainbow", pts: 100, size: 56 }
        };
        const cfg = map[kind] || map.gold;
        return {
            kind,
            key: cfg.key,
            pts: cfg.pts,
            size: cfg.size,
            x,
            y,
            vx,
            vy: vy * (kind === "rainbow" ? 1.15 : 1.0),
            trail: [],
            phase: Math.random() * Math.PI * 2
        };
    }

    function spawnSkyObject() {
        const diff = currentDiffCfg();
        const aw = state.arenaW;
        const speedMul = diff.fallMul * (1 + (state.level - 1) * 0.11);
        const x = 42 + Math.random() * Math.max(40, aw - 84);
        const roll = Math.random();

        let kind = "gold";
        if (roll < diff.rockChance) kind = "rock";
        else if (roll < diff.rockChance + 0.08) kind = "jar";
        else if (roll < diff.rockChance + 0.22) kind = "rainbow";
        else if (roll < diff.rockChance + 0.50) kind = "cyan";

        state.objects.push(makeMeteorSpec(kind, x, -44, speedMul));
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;

        state.caughtMeteors = 0;
        state.goalMeteors = diff.goalBase + (levelNum - 1) * 5;
        state.objects = [];
        state.bursts = [];
        state.popups = [];
        state.spawnCd = 0.25;

        state.player.x = dims.w * 0.5;
        state.player.y = dims.h * 0.68;
        state.player.facing = 1;
        state.player.tilt = 0;
        state.player.wishCd = 0;
        state.player.magnetTimer = 0;
        state.player.magnetCd = 0;
        state.player.invulnTimer = 1.4;

        // Pre-populate 3 luminous meteors streaking into view right off launch
        const presets = ["gold", "rainbow", "cyan"];
        presets.forEach((k, idx) => {
            state.objects.push(makeMeteorSpec(k, dims.w * (0.24 + idx * 0.26), 95 + idx * 65, diff.fallMul));
        });
    }

    function triggerWishBurst() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.wishCd > 0) return false;
        p.wishCd = 4.5;
        p.invulnTimer = Math.max(p.invulnTimer, 1.4);
        audio.playBigLaser();
        stage.triggerShake(7, 0.22);
        addBurst(p.x, p.y, 130);

        let converted = 0;
        for (const obj of state.objects) {
            if (obj.kind === "rock") {
                obj.kind = "gold";
                obj.key = "meteorGold";
                obj.pts = 35;
                obj.size = 54;
                converted += 1;
                addBurst(obj.x, obj.y, 76);
            }
        }
        // Summon 2 extra rainbow bonus shooting stars at the top of sky!
        const diff = currentDiffCfg();
        state.objects.push(makeMeteorSpec("rainbow", state.arenaW * 0.3, -24, diff.fallMul));
        state.objects.push(makeMeteorSpec("rainbow", state.arenaW * 0.7, -24, diff.fallMul));

        addPopup(
            p.x,
            p.y - 42,
            converted > 0 ? `🌠 星光许愿爆！${converted}颗乌云变金星！` : "🌠 星光许愿爆！彩虹流星雨来啦！",
            "#fde047"
        );
        return true;
    }

    function triggerMagnetShield() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.magnetCd > 0) return false;
        p.magnetTimer = 3.8;
        p.magnetCd = 6.5;
        p.invulnTimer = Math.max(p.invulnTimer, 3.8);
        audio.playShield();
        addPopup(p.x, p.y - 42, "🧲 吸星护盾展开！流星快飞来！", "#7dd3fc");
        return true;
    }

    controls.onButtonPress("wish", () => triggerWishBurst());
    controls.onButtonPress("magnet", () => triggerMagnetShield());

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        levelText.textContent = String(state.level);
        heartsText.textContent = String(Math.max(0, state.hearts));
        meteorsText.textContent = `${state.caughtMeteors}/${state.goalMeteors}`;
        scoreText.textContent = String(state.score);
        controls.setCooldown("wish", state.player.wishCd, 4.5);
        controls.setCooldown("magnet", state.player.magnetCd, 6.5);
    }

    function startNightLevel(resetAll = false) {
        audio.unlock();
        audio.playButton();
        const diff = currentDiffCfg();
        if (resetAll) {
            state.level = 1;
            state.score = 0;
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

    function finishNightStage(won) {
        if (state.phase !== "playing") return;
        state.phase = won ? "cleared" : "over";
        if (won) {
            const bonus = 240 + state.level * 110 + state.hearts * 60;
            state.score += bonus;
            audio.playLevelUp();
            clearTitle.textContent = `🎉 第 ${state.level} 夜流星全接到啦！`;
            clearSubtitle.textContent = `愿望篮闪闪发光！赢得星夜奖励 +${bonus} 分，去迎接更梦幻的下一场流星雨吧！`;
            nextLevelBtn.classList.remove("is-hidden");
        } else {
            audio.playHurt();
            clearTitle.textContent = "☁️ 碰到淘气乌云石啦！";
            clearSubtitle.textContent = "记得按【🌠 星光许愿爆】把乌云石变成金流星，或开启【🧲 吸星护盾】保护滑翔翼哦！";
            nextLevelBtn.classList.add("is-hidden");
        }
        const saved = storage.submitScore(state.score);
        state.highScore = saved.highScore;
        finalLevelText.textContent = `第${state.level}夜`;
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
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;

        const p = state.player;
        if (p.wishCd > 0) p.wishCd = Math.max(0, p.wishCd - dt);
        if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
        if (p.magnetCd > 0) p.magnetCd = Math.max(0, p.magnetCd - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

        const vec = controls.getVector();
        const mag = Math.hypot(vec.x, vec.y);
        if (mag > 0.05) {
            p.x += vec.x * diff.speed * dt;
            p.y += vec.y * diff.speed * dt;
            p.tilt += (vec.x * 0.28 - p.tilt) * Math.min(1, dt * 10);
            if (Math.abs(vec.x) > 0.1) p.facing = vec.x >= 0 ? 1 : -1;
        } else {
            p.tilt += (0 - p.tilt) * Math.min(1, dt * 8);
        }
        p.x = Math.max(40, Math.min(dims.w - 40, p.x));
        p.y = Math.max(76, Math.min(dims.h - 90, p.y));

        state.spawnCd -= dt;
        if (state.spawnCd <= 0) {
            spawnSkyObject();
            state.spawnCd = Math.max(0.24, diff.spawnEvery - (state.level - 1) * 0.03);
        }

        for (let i = state.objects.length - 1; i >= 0; i--) {
            const o = state.objects[i];
            if (o.kind !== "rock" && state.frameCount % 2 === 0) {
                o.trail.push({ x: o.x, y: o.y });
                if (o.trail.length > 5) o.trail.shift();
            }

            if (p.magnetTimer > 0 && o.kind !== "rock") {
                const dx = p.x - o.x;
                const dy = p.y - o.y;
                const d = Math.hypot(dx, dy) || 1;
                if (d < 360) {
                    o.vx += (dx / d) * 680 * dt;
                    o.vy += (dy / d) * 680 * dt;
                }
            }

            o.x += o.vx * dt;
            o.y += o.vy * dt;
            if (o.x < 26) { o.x = 26; o.vx = Math.abs(o.vx); }
            else if (o.x > dims.w - 26) { o.x = dims.w - 26; o.vx = -Math.abs(o.vx); }

            if (Math.hypot(p.x - o.x, p.y - o.y) < 46) {
                state.objects.splice(i, 1);
                if (o.kind === "rock") {
                    if (p.magnetTimer > 0) {
                        state.score += 25;
                        audio.playHit();
                        addBurst(o.x, o.y, 76);
                        addPopup(o.x, o.y - 22, "+25 🛡️ 弹飞乌云石！", "#86efac");
                    } else if (p.invulnTimer <= 0) {
                        state.hearts -= 1;
                        p.invulnTimer = 1.9;
                        audio.playHurt();
                        stage.triggerShake(6, 0.22);
                        addBurst(p.x, p.y, 82);
                        addPopup(p.x, p.y - 28, "☁️ 哎呀碰到乌云石！", "#fda4af");
                        if (state.hearts <= 0) {
                            finishNightStage(false);
                            return;
                        }
                    }
                } else if (o.kind === "jar") {
                    state.score += o.pts;
                    if (state.hearts < state.maxHearts) state.hearts += 1;
                    audio.playLevelUp();
                    addBurst(o.x, o.y, 88);
                    addPopup(o.x, o.y - 24, `+${o.pts} ⭐ +❤️`, "#fde047");
                } else {
                    state.caughtMeteors += 1;
                    state.score += o.pts;
                    audio.playPickup();
                    addBurst(o.x, o.y, o.kind === "rainbow" ? 96 : 68);
                    addPopup(
                        o.x,
                        o.y - 24,
                        o.kind === "rainbow" ? `+${o.pts} 🌈 彩虹流星！` : `+${o.pts} 🌠`,
                        o.kind === "rainbow" ? "#f472b6" : "#fde047"
                    );
                    if (state.caughtMeteors >= state.goalMeteors) {
                        finishNightStage(true);
                        return;
                    }
                }
                continue;
            }

            if (o.y > dims.h + 70) {
                state.objects.splice(i, 1);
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
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;
        const offsetX = Math.round((w - dims.w) * 0.5);

        ctx.fillStyle = "#130f33";
        ctx.fillRect(0, 0, w, h);

        if (imgReady(images.bgStarry)) {
            const scale = Math.max(w / images.bgStarry.naturalWidth, h / images.bgStarry.naturalHeight);
            const bw = images.bgStarry.naturalWidth * scale;
            const bh = images.bgStarry.naturalHeight * scale;
            ctx.drawImage(images.bgStarry, (w - bw) * 0.5, (h - bh) * 0.5, bw, bh);
        }

        ctx.save();
        ctx.translate(offsetX + shake.x, shake.y);

        // 1. Shooting Stars with Luminous Sprite Afterimage Trails & Hazards
        for (const o of state.objects) {
            const spr = images[o.key];
            if (!imgReady(spr)) continue;

            // Shimmering stardust afterimage trail for meteors (100% sprite based!)
            for (let t = 0; t < o.trail.length; t++) {
                const pt = o.trail[t];
                const frac = (t + 1) / (o.trail.length + 1);
                const tSz = o.size * (0.38 + frac * 0.44);
                ctx.save();
                ctx.globalAlpha = frac * 0.34;
                ctx.globalCompositeOperation = "lighter";
                ctx.drawImage(spr, pt.x - tSz * 0.5, pt.y - tSz * 0.5, tSz, tSz);
                ctx.restore();
            }

            ctx.save();
            ctx.translate(o.x, o.y);
            if (o.kind === "gold") {
                ctx.rotate(Math.atan2(o.vy, o.vx) + Math.PI * 0.5);
            } else if (o.kind === "rainbow" || o.kind === "cyan") {
                ctx.rotate(state.elapsed * 3.5 + o.phase);
            } else {
                ctx.rotate(Math.sin(state.elapsed * 3 + o.phase) * 0.16);
            }
            ctx.drawImage(spr, -o.size * 0.5, -o.size * 0.5, o.size, o.size);
            ctx.restore();
        }

        // 2. Star-Rider Frog
        const p = state.player;
        const fSz = 78;
        ctx.save();
        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.58;
        }
        ctx.translate(p.x, p.y + Math.sin(state.elapsed * 4.2) * 4);
        ctx.rotate(p.tilt);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -fSz * 0.5, -fSz * 0.5, fSz, fSz);
        }
        ctx.restore();

        if ((p.magnetTimer > 0 || p.invulnTimer > 0) && imgReady(images.vfxShield)) {
            const sh = fSz * 1.45;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(state.elapsed * 2.5);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = p.magnetTimer > 0 ? 0.78 : 0.42;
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

    Kit.createStudioBridge("frog-meteor-shower", audio, stage, {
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

    startBtn.addEventListener("click", () => startNightLevel(true));
    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startNightLevel(false);
    });
    replayBtn.addEventListener("click", () => startNightLevel(false));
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
                highScore: state.highScore,
                hearts: state.hearts,
                caughtMeteors: state.caughtMeteors,
                goalMeteors: state.goalMeteors,
                magnetActive: state.player.magnetTimer > 0,
                wishReady: state.player.wishCd <= 0,
                activeMeteors: state.objects.length,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
