/**
 * games/frog-ocean-treasure/game.js - 《🤿 小青蛙海底寻宝记》
 * 全 AI 精绘 3D 绘本阳光海底探险游戏：
 * 1. 全方向摇杆游动操控潜水小青蛙搜寻沉船黄金宝箱、巨型粉贝大珍珠与海星；
 * 2. 按【💨 气泡喷射】高速冲刺并免疫小伤害，按【🛡️ 泡泡护盾】弹开巡游小水母与鼓鼓刺鲀；
 * 3. 集齐全部大宝箱即可完成该海域寻宝并解锁下一海域！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-ocean-treasure/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgOcean: `${ASSET_BASE}bg_ocean.webp`,
        frog: `${ASSET_BASE}frog_diver.png`,
        chest: `${ASSET_BASE}item_chest.png`,
        pearl: `${ASSET_BASE}item_pearl.png`,
        starfish: `${ASSET_BASE}item_starfish.png`,
        jellyfish: `${ASSET_BASE}enemy_jellyfish.png`,
        puffer: `${ASSET_BASE}enemy_puffer.png`,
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
    const chestsText = document.getElementById("chestsText");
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
        easy: { label: "🌟 浅海", speed: 245, enemySpeed: 70, hearts: 4, baseChests: 3 },
        normal: { label: "🤿 寻宝", speed: 270, enemySpeed: 96, hearts: 3, baseChests: 4 },
        master: { label: "🔥 深海", speed: 295, enemySpeed: 126, hearts: 3, baseChests: 5 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-ocean-treasure");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "boost", label: "气泡喷射", icon: "💨", size: "lg", color: "#0ea5e9", key: "Space" },
            { id: "shield", label: "泡泡护盾", icon: "🛡️", size: "md", color: "#34d399", key: "KeyE" }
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
        frameCount: 0,
        elapsed: 0,
        arenaW: 560,
        arenaH: 820,
        chests: [],
        treasures: [],
        enemies: [],
        bursts: [],
        popups: [],
        player: {
            x: 280,
            y: 410,
            facing: 1,
            swimPhase: 0,
            boostTimer: 0,
            boostCd: 0,
            shieldTimer: 0,
            shieldCd: 0,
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
            w: Math.max(320, Math.min(680, w)),
            h: Math.max(460, h)
        };
    }

    function addPopup(wx, wy, text, color = "#fde047") {
        state.popups.push({ x: wx, y: wy, yOff: 0, text, color, life: 1.0 });
    }

    function addBurst(wx, wy, size = 78) {
        state.bursts.push({ x: wx, y: wy, size, life: 0.42, maxLife: 0.42 });
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;

        const aw = dims.w;
        const ah = dims.h;
        const topPad = 86;
        const botPad = 110;
        const sidePad = 56;
        const spanW = Math.max(120, aw - sidePad * 2);
        const spanH = Math.max(180, ah - topPad - botPad);

        state.chests = [];
        state.treasures = [];
        state.enemies = [];
        state.bursts = [];
        state.popups = [];

        const chestCount = diff.baseChests + Math.min(3, levelNum - 1);
        for (let i = 0; i < chestCount; i++) {
            let cx = sidePad + Math.random() * spanW;
            let cy = topPad + Math.random() * spanH;
            if (Math.hypot(cx - aw * 0.5, cy - ah * 0.52) < 110) {
                cx = i % 2 === 0 ? sidePad + 30 : aw - sidePad - 30;
            }
            state.chests.push({ x: cx, y: cy, collected: false, phase: i * 1.1 });
        }

        const extraCount = 6 + Math.min(6, levelNum * 2);
        for (let i = 0; i < extraCount; i++) {
            const isPearl = i % 3 === 0;
            state.treasures.push({
                kind: isPearl ? "pearl" : "starfish",
                key: isPearl ? "pearl" : "starfish",
                pts: isPearl ? 45 : 25,
                x: sidePad + Math.random() * spanW,
                y: topPad + Math.random() * spanH,
                collected: false,
                phase: i * 0.85
            });
        }

        const enemyCount = Math.min(6, 2 + levelNum + (state.difficulty === "master" ? 1 : 0));
        for (let i = 0; i < enemyCount; i++) {
            const isPuffer = i % 2 === 0;
            const ex = i % 2 === 0 ? sidePad + 24 : aw - sidePad - 24;
            const ey = topPad + 30 + ((i + 0.5) / enemyCount) * (spanH - 40);
            const ang = (Math.random() - 0.5) * 0.9 + (i % 2 === 0 ? 0 : Math.PI);
            const spd = diff.enemySpeed * (isPuffer ? 0.92 : 1.05);
            state.enemies.push({
                kind: isPuffer ? "puffer" : "jellyfish",
                key: isPuffer ? "puffer" : "jellyfish",
                x: ex,
                y: ey,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                sleepTimer: 0,
                phase: i * 1.3
            });
        }

        state.player.x = aw * 0.5;
        state.player.y = ah * 0.54;
        state.player.facing = 1;
        state.player.swimPhase = 0;
        state.player.boostTimer = 0;
        state.player.boostCd = 0;
        state.player.shieldTimer = 0;
        state.player.shieldCd = 0;
        state.player.invulnTimer = 1.4;
    }

    function triggerBoost() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.boostCd > 0) return false;
        p.boostTimer = 1.25;
        p.boostCd = 2.8;
        p.invulnTimer = Math.max(p.invulnTimer, 1.3);
        audio.playBigLaser();
        addBurst(p.x, p.y, 70);
        addPopup(p.x, p.y - 34, "💨 气泡喷射加速！", "#7dd3fc");
        return true;
    }

    function triggerShield() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.shieldCd > 0) return false;
        p.shieldTimer = 3.5;
        p.shieldCd = 7.0;
        audio.playShield();
        addPopup(p.x, p.y - 34, "🛡️ 泡泡护盾展开！", "#34d399");
        return true;
    }

    controls.onButtonPress("boost", () => triggerBoost());
    controls.onButtonPress("shield", () => triggerShield());

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        const gotChests = state.chests.filter((c) => c.collected).length;
        levelText.textContent = String(state.level);
        heartsText.textContent = String(Math.max(0, state.hearts));
        chestsText.textContent = `${gotChests}/${state.chests.length}`;
        scoreText.textContent = String(state.score);
        controls.setCooldown("boost", state.player.boostCd, 2.8);
        controls.setCooldown("shield", state.player.shieldCd, 7.0);
    }

    function startDiveLevel(resetAll = false) {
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

    function finishDiveStage(won) {
        if (state.phase !== "playing") return;
        state.phase = won ? "cleared" : "over";
        if (won) {
            const bonus = 220 + state.level * 110 + state.hearts * 60;
            state.score += bonus;
            audio.playLevelUp();
            clearTitle.textContent = `🎉 第 ${state.level} 海域宝箱集齐啦！`;
            clearSubtitle.textContent = `小青蛙成功带回全部黄金宝藏，赢取奖励 +${bonus} 分！下片海域珍珠更多哦！`;
            nextLevelBtn.classList.remove("is-hidden");
        } else {
            audio.playHurt();
            clearTitle.textContent = "🫧 小海兔鱼把泡泡撞破啦！";
            clearSubtitle.textContent = "多用【💨 气泡喷射】和【🛡️ 泡泡护盾】弹开水母和刺鲀，再来一次吧！";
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
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;

        const p = state.player;
        if (p.boostCd > 0) p.boostCd = Math.max(0, p.boostCd - dt);
        if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
        if (p.shieldCd > 0) p.shieldCd = Math.max(0, p.shieldCd - dt);
        if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

        const vec = controls.getVector();
        const mag = Math.hypot(vec.x, vec.y);
        const spd = diff.speed * (p.boostTimer > 0 ? 1.75 : 1.0);
        if (mag > 0.05) {
            p.x += vec.x * spd * dt;
            p.y += vec.y * spd * dt;
            if (Math.abs(vec.x) > 0.1) p.facing = vec.x >= 0 ? 1 : -1;
            p.swimPhase += dt * 12;
        } else {
            p.swimPhase += dt * 3;
        }
        p.x = Math.max(38, Math.min(dims.w - 38, p.x));
        p.y = Math.max(70, Math.min(dims.h - 86, p.y));

        // Collect Golden Treasure Chests
        for (const ch of state.chests) {
            if (ch.collected) continue;
            if (Math.hypot(p.x - ch.x, p.y - ch.y) < 46) {
                ch.collected = true;
                state.score += 100;
                audio.playLevelUp();
                addBurst(ch.x, ch.y, 92);
                addPopup(ch.x, ch.y - 26, "+100 💰 找到宝箱！", "#fde047");
                if (state.chests.every((c) => c.collected)) {
                    finishDiveStage(true);
                    return;
                }
            }
        }

        // Collect Pearls & Starfish
        for (const tr of state.treasures) {
            if (tr.collected) continue;
            if (Math.hypot(p.x - tr.x, p.y - tr.y) < 40) {
                tr.collected = true;
                state.score += tr.pts;
                audio.playPickup();
                addBurst(tr.x, tr.y, 64);
                addPopup(tr.x, tr.y - 22, tr.kind === "pearl" ? `+${tr.pts} 🦪` : `+${tr.pts} ⭐`, "#e0f2fe");
            }
        }

        // Sea Critters patrol
        for (const en of state.enemies) {
            if (en.sleepTimer > 0) {
                en.sleepTimer = Math.max(0, en.sleepTimer - dt);
                continue;
            }
            en.x += en.vx * dt;
            en.y += en.vy * dt;
            if (en.x < 40) { en.x = 40; en.vx = Math.abs(en.vx); }
            else if (en.x > dims.w - 40) { en.x = dims.w - 40; en.vx = -Math.abs(en.vx); }
            if (en.y < 74) { en.y = 74; en.vy = Math.abs(en.vy); }
            else if (en.y > dims.h - 90) { en.y = dims.h - 90; en.vy = -Math.abs(en.vy); }

            if (Math.hypot(p.x - en.x, p.y - en.y) < 40) {
                if (p.shieldTimer > 0 || p.boostTimer > 0) {
                    en.sleepTimer = 2.6;
                    en.vx = -en.vx;
                    en.vy = -en.vy;
                    state.score += 20;
                    audio.playPickup();
                    addBurst(en.x, en.y, 72);
                    addPopup(en.x, en.y - 24, "+20 🛡️ 弹开！", "#34d399");
                } else if (p.invulnTimer <= 0) {
                    state.hearts -= 1;
                    p.invulnTimer = 2.0;
                    en.sleepTimer = 2.0;
                    audio.playHurt();
                    stage.triggerShake(6, 0.2);
                    addBurst(p.x, p.y, 72);
                    addPopup(p.x, p.y - 28, en.kind === "puffer" ? "🐡 小心刺鲀！" : "🪼 小心水母！", "#fda4af");
                    if (state.hearts <= 0) {
                        finishDiveStage(false);
                        return;
                    }
                }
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

        ctx.fillStyle = "#073b56";
        ctx.fillRect(0, 0, w, h);

        if (imgReady(images.bgOcean)) {
            const scale = Math.max(w / images.bgOcean.naturalWidth, h / images.bgOcean.naturalHeight);
            const bw = images.bgOcean.naturalWidth * scale;
            const bh = images.bgOcean.naturalHeight * scale;
            ctx.drawImage(images.bgOcean, (w - bw) * 0.5, (h - bh) * 0.5, bw, bh);
        }

        ctx.save();
        ctx.translate(offsetX + shake.x, shake.y);

        // 1. Pearls & Starfish
        for (const tr of state.treasures) {
            if (tr.collected) continue;
            const spr = images[tr.key];
            if (!imgReady(spr)) continue;
            const sz = 44;
            const bob = Math.sin(state.elapsed * 3.8 + tr.phase) * 4;
            ctx.drawImage(spr, tr.x - sz * 0.5, tr.y - sz * 0.5 + bob, sz, sz);
        }

        // 2. Golden Treasure Chests with radiant shimmer
        for (const ch of state.chests) {
            if (ch.collected) continue;
            const sz = 62;
            const bob = Math.sin(state.elapsed * 3.2 + ch.phase) * 3;
            if (imgReady(images.vfxShield)) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.globalAlpha = 0.25 + 0.12 * Math.sin(state.elapsed * 5 + ch.phase);
                ctx.drawImage(images.vfxShield, ch.x - sz * 0.72, ch.y - sz * 0.72 + bob, sz * 1.44, sz * 1.44);
                ctx.restore();
            }
            if (imgReady(images.chest)) {
                ctx.drawImage(images.chest, ch.x - sz * 0.5, ch.y - sz * 0.5 + bob, sz, sz);
            }
        }

        // 3. Sea Critters
        for (const en of state.enemies) {
            const spr = images[en.key];
            if (!imgReady(spr)) continue;
            const sz = 58;
            ctx.save();
            if (en.sleepTimer > 0) ctx.globalAlpha = 0.52;
            ctx.translate(en.x, en.y + Math.sin(state.elapsed * 4 + en.phase) * 4);
            ctx.scale(en.vx < 0 ? -1 : 1, 1);
            ctx.drawImage(spr, -sz * 0.5, -sz * 0.5, sz, sz);
            ctx.restore();
        }

        // 4. Scuba Frog Diver
        const p = state.player;
        const fSz = 78;
        ctx.save();
        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.58;
        }
        ctx.translate(p.x, p.y + Math.sin(p.swimPhase) * 3.5);
        ctx.scale(p.facing, 1);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -fSz * 0.5, -fSz * 0.5, fSz, fSz);
        }
        ctx.restore();

        if ((p.shieldTimer > 0 || p.boostTimer > 0) && imgReady(images.vfxShield)) {
            const sh = fSz * 1.4;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(state.elapsed * 2.4);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = 0.75;
            ctx.drawImage(images.vfxShield, -sh * 0.5, -sh * 0.5, sh, sh);
            ctx.restore();
        }

        // 5. Bursts & Popups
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

    Kit.createStudioBridge("frog-ocean-treasure", audio, stage, {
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

    startBtn.addEventListener("click", () => startDiveLevel(true));
    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startDiveLevel(false);
    });
    replayBtn.addEventListener("click", () => startDiveLevel(false));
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
            const chestsCollected = state.chests.filter((c) => c.collected).length;
            return {
                phase: state.phase,
                level: state.level,
                difficulty: state.difficulty,
                score: state.score,
                highScore: state.highScore,
                hearts: state.hearts,
                chestsCollected,
                chestsTotal: state.chests.length,
                boostActive: state.player.boostTimer > 0,
                shieldActive: state.player.shieldTimer > 0,
                enemiesCount: state.enemies.length,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
