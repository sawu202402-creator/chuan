/**
 * games/frog-lilypad-hop/game.js - 《🪷 青蛙跳荷叶大闯关》
 * 全 AI 精绘 3D 绘本竖向跳跃闯关游戏：
 * 1. 操控披风小青蛙在绿荷叶与粉红莲花蹦床之间向上弹跳，拾取发光金色露珠星；
 * 2. 躲避悠闲游过的小海龟，支持【🪷 二段跳】与【🫧 气泡浮冲】护盾技能；
 * 3. 跃上顶端荷花皇冠宝亭即可过关，掉落水底会由泡泡托回最近荷叶并扣除 1 颗心。
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-lilypad-hop/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgPond: `${ASSET_BASE}bg_pond.webp`,
        frog: `${ASSET_BASE}frog_jumper.png`,
        padLily: `${ASSET_BASE}pad_lily.png`,
        padLotus: `${ASSET_BASE}pad_lotus_bounce.png`,
        dewStar: `${ASSET_BASE}item_dew_star.png`,
        turtle: `${ASSET_BASE}enemy_turtle.png`,
        goalShrine: `${ASSET_BASE}prop_pond_goal.png`,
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

    const stageText = document.getElementById("stageText");
    const heartsText = document.getElementById("heartsText");
    const progressText = document.getElementById("progressText");
    const scoreText = document.getElementById("scoreText");

    const startBtn = document.getElementById("startBtn");
    const nextStageBtn = document.getElementById("nextStageBtn");
    const replayBtn = document.getElementById("replayBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");
    const diffPicker = document.getElementById("difficultyPicker");

    const clearTitle = document.getElementById("clearTitle");
    const clearSubtitle = document.getElementById("clearSubtitle");
    const finalStageText = document.getElementById("finalStageText");
    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");

    const DIFFICULTY_CFG = {
        easy: { label: "🌟 轻松", gravity: 880, jumpVy: -595, moveSpeed: 370, padW: 112, turtleSpeed: 54, hearts: 4 },
        normal: { label: "🪷 闯关", gravity: 980, jumpVy: -625, moveSpeed: 400, padW: 96, turtleSpeed: 80, hearts: 3 },
        master: { label: "🔥 冲刺", gravity: 1080, jumpVy: -655, moveSpeed: 430, padW: 84, turtleSpeed: 110, hearts: 3 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-lilypad-hop");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "jump", label: "二段跳", icon: "🪷", size: "lg", color: "#10b981", key: "Space" },
            { id: "float", label: "气泡浮冲", icon: "🫧", size: "md", color: "#38bdf8", key: "KeyE" }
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
        arenaW: 540,
        camY: -500,
        bestY: 0,
        goalY: -2200,
        pads: [],
        stars: [],
        turtles: [],
        bursts: [],
        popups: [],
        player: {
            x: 270,
            y: -60,
            vx: 0,
            vy: -400,
            facing: 1,
            doubleJumpReady: true,
            jumpCd: 0,
            floatTimer: 0,
            floatCd: 0,
            invulnTimer: 0,
            squash: 1
        }
    };

    function currentDiffCfg() {
        return DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
    }

    function createRng(seed) {
        let s = seed >>> 0;
        return function () {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function getArenaWidth() {
        const w = canvas.clientWidth || window.innerWidth || 560;
        return Math.max(320, Math.min(620, w));
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        const diffIdx = state.difficulty === "easy" ? 1 : (state.difficulty === "master" ? 3 : 2);
        const rng = createRng(levelNum * 8191 + diffIdx * 179 + 42);

        state.arenaW = getArenaWidth();
        const aw = state.arenaW;
        const margin = Math.max(66, diff.padW * 0.65);

        state.goalY = -(2100 + (levelNum - 1) * 550);
        state.pads = [];
        state.stars = [];
        state.turtles = [];
        state.bursts = [];
        state.popups = [];

        // Wide safe starting lilypad right under player
        state.pads.push({
            x: aw * 0.5,
            y: 0,
            w: diff.padW * 1.35,
            kind: "lily",
            vx: 0,
            bounceAnim: 0
        });

        let curY = -92;
        let stepCount = 0;
        while (curY > state.goalY + 135) {
            stepCount += 1;
            const stepY = 78 + rng() * 34;
            const px = margin + rng() * Math.max(40, aw - margin * 2);
            const isLotus = stepCount % 5 === 0 || rng() < 0.16;
            const isMoving = !isLotus && stepCount > 3 && rng() < (0.14 + levelNum * 0.05);
            const padW = isLotus ? diff.padW * 1.06 : diff.padW * (0.94 + rng() * 0.18);

            state.pads.push({
                x: px,
                y: curY,
                w: padW,
                kind: isLotus ? "lotus" : "lily",
                vx: isMoving ? (rng() < 0.5 ? 1 : -1) * (46 + levelNum * 12) : 0,
                bounceAnim: 0
            });

            if (stepCount % 2 === 0 || isLotus) {
                state.stars.push({
                    x: px + (rng() - 0.5) * 28,
                    y: curY - (isLotus ? 78 : 44),
                    collected: false
                });
            }

            // Friendly cruising turtles spaced generously apart
            if (stepCount >= 5 && stepCount % 6 === 0 && state.turtles.length < (3 + levelNum)) {
                state.turtles.push({
                    x: margin + rng() * (aw - margin * 2),
                    y: curY - 46,
                    vx: (rng() < 0.5 ? 1 : -1) * (diff.turtleSpeed + levelNum * 8),
                    sleepTimer: 0
                });
            }

            curY -= stepY;
        }

        // Giant victory goal platform & lotus shrine
        state.pads.push({
            x: aw * 0.5,
            y: state.goalY,
            w: diff.padW * 1.5,
            kind: "goal",
            vx: 0,
            bounceAnim: 0
        });

        state.player.x = aw * 0.5;
        state.player.y = -48;
        state.player.vx = 0;
        state.player.vy = diff.jumpVy * 0.72;
        state.player.facing = 1;
        state.player.doubleJumpReady = true;
        state.player.jumpCd = 0;
        state.player.floatTimer = 0;
        state.player.floatCd = 0;
        state.player.invulnTimer = 1.2;
        state.player.squash = 1;

        state.bestY = -48;
        const h = canvas.clientHeight || window.innerHeight || 820;
        state.camY = -h * 0.72;
    }

    function addPopup(wx, wy, text, color = "#fde047") {
        state.popups.push({ x: wx, y: wy, yOff: 0, text, color, life: 1.0 });
    }

    function addBurst(wx, wy, size = 76) {
        state.bursts.push({ x: wx, y: wy, size, life: 0.42, maxLife: 0.42 });
    }

    function triggerDoubleJump() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.jumpCd > 0) return false;
        const diff = currentDiffCfg();
        p.vy = diff.jumpVy * 1.06;
        p.jumpCd = 1.4;
        p.doubleJumpReady = false;
        p.squash = 1.28;
        audio.playButton();
        addBurst(p.x, p.y + 18, 66);
        addPopup(p.x, p.y - 26, "🪷 超级二段跳！", "#6ee7b7");
        return true;
    }

    function triggerBubbleFloat() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.floatCd > 0) return false;
        p.floatTimer = 2.2;
        p.floatCd = 5.5;
        p.invulnTimer = Math.max(p.invulnTimer, 2.3);
        p.vy = Math.min(p.vy, -360);
        audio.playShield();
        addPopup(p.x, p.y - 30, "🫧 气泡浮冲升空！", "#38bdf8");
        return true;
    }

    controls.onButtonPress("jump", () => {
        triggerDoubleJump();
    });

    controls.onButtonPress("float", () => {
        triggerBubbleFloat();
    });

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function getProgressPct() {
        const climbed = Math.max(0, -state.bestY);
        const total = Math.max(1, -state.goalY);
        return Math.min(100, Math.round((climbed / total) * 100));
    }

    function syncHud() {
        stageText.textContent = String(state.level);
        heartsText.textContent = String(Math.max(0, state.hearts));
        progressText.textContent = `${getProgressPct()}%`;
        scoreText.textContent = String(state.score);
        controls.setCooldown("jump", state.player.jumpCd, 1.4);
        controls.setCooldown("float", state.player.floatCd, 5.5);
    }

    function startHopLevel(resetAll = false) {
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

    function finishStage(won) {
        if (state.phase !== "playing") return;
        state.phase = won ? "cleared" : "over";
        if (won) {
            const bonus = 240 + state.level * 100 + state.hearts * 60;
            state.score += bonus;
            audio.playLevelUp();
            clearTitle.textContent = `🎉 第 ${state.level} 关跳上荷花宝亭啦！`;
            clearSubtitle.textContent = `小青蛙跳得太棒了！赢取通关奖励 +${bonus} 分，继续挑战更高池塘吧！`;
            nextStageBtn.classList.remove("is-hidden");
        } else {
            audio.playHurt();
            clearTitle.textContent = "💦 小青蛙掉进池塘游回来啦！";
            clearSubtitle.textContent = "没关系，多用【🪷 二段跳】和【🫧 气泡浮冲】，马上再试一次吧！";
            nextStageBtn.classList.add("is-hidden");
        }
        const saved = storage.submitScore(state.score);
        state.highScore = saved.highScore;
        finalStageText.textContent = `第${state.level}关`;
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
        const aw = state.arenaW;
        const h = canvas.clientHeight || window.innerHeight || 820;

        if (p.jumpCd > 0) p.jumpCd = Math.max(0, p.jumpCd - dt);
        if (p.floatTimer > 0) p.floatTimer = Math.max(0, p.floatTimer - dt);
        if (p.floatCd > 0) p.floatCd = Math.max(0, p.floatCd - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
        p.squash += (1 - p.squash) * Math.min(1, dt * 10);

        const vec = controls.getVector();
        const targetVx = vec.x * diff.moveSpeed;
        p.vx += (targetVx - p.vx) * Math.min(1, dt * 14);
        if (Math.abs(vec.x) > 0.12) p.facing = vec.x >= 0 ? 1 : -1;

        p.x += p.vx * dt;
        const padEdge = 28;
        if (p.x < padEdge) {
            p.x = padEdge;
            p.vx = Math.abs(p.vx) * 0.4;
        } else if (p.x > aw - padEdge) {
            p.x = aw - padEdge;
            p.vx = -Math.abs(p.vx) * 0.4;
        }

        const prevY = p.y;
        if (p.floatTimer > 0) {
            p.vy = -440;
        } else {
            p.vy += diff.gravity * dt;
            if (p.vy > 760) p.vy = 760;
        }
        p.y += p.vy * dt;

        // Moving lilypads & bounce check while falling onto pad top
        for (const pad of state.pads) {
            if (pad.vx !== 0) {
                pad.x += pad.vx * dt;
                const minX = pad.w * 0.5 + 16;
                const maxX = aw - pad.w * 0.5 - 16;
                if (pad.x <= minX) { pad.x = minX; pad.vx = Math.abs(pad.vx); }
                else if (pad.x >= maxX) { pad.x = maxX; pad.vx = -Math.abs(pad.vx); }
            }
            if (pad.bounceAnim > 0) {
                pad.bounceAnim = Math.max(0, pad.bounceAnim - dt * 4);
            }

            if (p.vy > 0 && p.floatTimer <= 0) {
                const footPrev = prevY + 24;
                const footNow = p.y + 24;
                if (footPrev <= pad.y + 10 && footNow >= pad.y - 6 && Math.abs(p.x - pad.x) <= pad.w * 0.54) {
                    if (pad.kind === "goal") {
                        p.y = pad.y - 26;
                        finishStage(true);
                        return;
                    }
                    p.y = pad.y - 24;
                    pad.bounceAnim = 1;
                    p.doubleJumpReady = true;
                    p.squash = 1.24;
                    if (pad.kind === "lotus") {
                        p.vy = diff.jumpVy * 1.46;
                        state.score += 30;
                        audio.playLevelUp();
                        addBurst(pad.x, pad.y - 12, 82);
                        addPopup(pad.x, pad.y - 42, "+30 🌸 莲花冲刺！", "#f9a8d4");
                    } else {
                        p.vy = diff.jumpVy;
                        audio.playButton();
                    }
                }
            }
        }

        // Check touching Goal Shrine even mid-air
        if (p.y <= state.goalY + 28 && Math.abs(p.x - aw * 0.5) <= 90) {
            finishStage(true);
            return;
        }

        // Collect golden dewdrop stars
        for (const s of state.stars) {
            if (s.collected) continue;
            if (Math.hypot(p.x - s.x, p.y - s.y) < 38) {
                s.collected = true;
                state.score += 25;
                audio.playPickup();
                addBurst(s.x, s.y, 58);
                addPopup(s.x, s.y - 18, "+25 ⭐", "#fde047");
            }
        }

        // Cruising Pond Turtles
        for (const t of state.turtles) {
            if (t.sleepTimer > 0) {
                t.sleepTimer = Math.max(0, t.sleepTimer - dt);
                continue;
            }
            t.x += t.vx * dt;
            if (t.x < 44) { t.x = 44; t.vx = Math.abs(t.vx); }
            else if (t.x > aw - 44) { t.x = aw - 44; t.vx = -Math.abs(t.vx); }

            if (Math.hypot(p.x - t.x, p.y - t.y) < 34) {
                if (p.floatTimer > 0 || p.vy > 80) {
                    // Bounce safely off shell or glide through!
                    t.sleepTimer = 2.6;
                    p.vy = Math.min(p.vy, diff.jumpVy * 0.92);
                    state.score += 20;
                    audio.playPickup();
                    addBurst(t.x, t.y, 64);
                    addPopup(t.x, t.y - 26, "+20 🐢 借力跳！", "#86efac");
                } else if (p.invulnTimer <= 0) {
                    state.hearts -= 1;
                    p.invulnTimer = 1.9;
                    p.vy = diff.jumpVy * 0.65;
                    audio.playHurt();
                    stage.triggerShake(6, 0.2);
                    addBurst(p.x, p.y, 72);
                    addPopup(p.x, p.y - 28, "🐢 哎呀碰到了小海龟！", "#fda4af");
                    if (state.hearts <= 0) {
                        finishStage(false);
                        return;
                    }
                }
            }
        }

        if (p.y < state.bestY) {
            const climbGain = Math.floor((state.bestY - p.y) / 14);
            if (climbGain > 0) state.score += climbGain;
            state.bestY = p.y;
        }

        // Smooth camera follows player cleanly upwards (and slightly recovers down if rescued)
        const desiredCamY = p.y - h * 0.56;
        if (desiredCamY < state.camY) {
            state.camY += (desiredCamY - state.camY) * Math.min(1, dt * 8.5);
        }

        // Splash rescue if falling below screen bottom
        if (p.y > state.camY + h + 46) {
            state.hearts -= 1;
            if (state.hearts <= 0) {
                finishStage(false);
                return;
            }
            const rescuePad = state.pads.reduce((best, pad) => {
                if (!best) return pad;
                return Math.abs(pad.y - (state.camY + h * 0.6)) < Math.abs(best.y - (state.camY + h * 0.6)) ? pad : best;
            }, null);
            p.x = rescuePad ? rescuePad.x : aw * 0.5;
            p.y = rescuePad ? rescuePad.y - 36 : state.camY + h * 0.5;
            p.vy = diff.jumpVy * 1.15;
            p.invulnTimer = 2.1;
            audio.playShield();
            addBurst(p.x, p.y, 82);
            addPopup(p.x, p.y - 32, "🫧 泡泡托回来啦！小心踩稳！", "#7dd3fc");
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

        ctx.fillStyle = "#0b3b36";
        ctx.fillRect(0, 0, w, h);

        // Seamless vertical pond backdrop (mirror-tiled to eliminate seams between scroll tiles)
        if (imgReady(images.bgPond)) {
            const bgW = Math.max(w, h * 0.68);
            const bgH = bgW * 1.5;
            const bgX = (w - bgW) * 0.5;
            const totalScroll = -state.camY * 0.35;
            const firstTile = Math.floor(-totalScroll / bgH) - 1;
            const lastTile = Math.ceil((h - totalScroll) / bgH) + 1;
            for (let tIdx = firstTile; tIdx <= lastTile; tIdx++) {
                const dy = totalScroll + tIdx * bgH;
                ctx.save();
                if (Math.abs(tIdx) % 2 === 1) {
                    ctx.translate(0, dy + bgH);
                    ctx.scale(1, -1);
                    ctx.drawImage(images.bgPond, bgX, 0, bgW, bgH);
                } else {
                    ctx.drawImage(images.bgPond, bgX, dy, bgW, bgH);
                }
                ctx.restore();
            }
        }

        ctx.save();
        ctx.translate(offsetX + shake.x, -Math.round(state.camY) + shake.y);

        // 1. Lilypads, Lotus trampolines & Top Goal Shrine
        for (const pad of state.pads) {
            if (pad.y < state.camY - 140 || pad.y > state.camY + h + 140) continue;
            const squashY = 1 - pad.bounceAnim * 0.18;
            if (pad.kind === "goal") {
                const pw = pad.w;
                const ph = pw * 0.62;
                if (imgReady(images.padLily)) {
                    ctx.drawImage(images.padLily, pad.x - pw * 0.5, pad.y - ph * 0.35, pw, ph);
                }
                if (imgReady(images.goalShrine)) {
                    const sw = 128;
                    ctx.drawImage(images.goalShrine, pad.x - sw * 0.5, pad.y - sw * 0.85, sw, sw);
                }
            } else {
                const sprite = pad.kind === "lotus" ? images.padLotus : images.padLily;
                if (imgReady(sprite)) {
                    const pw = pad.w;
                    const ph = (pad.kind === "lotus" ? pw * 0.78 : pw * 0.62) * squashY;
                    ctx.save();
                    ctx.fillStyle = "rgba(2, 44, 34, 0.28)";
                    ctx.beginPath();
                    ctx.ellipse(pad.x, pad.y + 10, pw * 0.44, ph * 0.28, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.drawImage(sprite, pad.x - pw * 0.5, pad.y - ph * 0.48, pw, ph);
                    ctx.restore();
                }
            }
        }

        // 2. Collectible Golden Dewdrop Stars
        if (imgReady(images.dewStar)) {
            const sz = 42;
            for (const s of state.stars) {
                if (s.collected || s.y < state.camY - 90 || s.y > state.camY + h + 90) continue;
                const bob = Math.sin(state.elapsed * 5 + s.x) * 4;
                ctx.drawImage(images.dewStar, s.x - sz * 0.5, s.y - sz * 0.5 + bob, sz, sz);
            }
        }

        // 3. Cruising Pond Turtles
        if (imgReady(images.turtle)) {
            const tw = 64;
            for (const t of state.turtles) {
                if (t.y < state.camY - 90 || t.y > state.camY + h + 90) continue;
                ctx.save();
                if (t.sleepTimer > 0) ctx.globalAlpha = 0.55;
                ctx.translate(t.x, t.y + Math.sin(state.elapsed * 4 + t.x * 0.05) * 3);
                ctx.scale(t.vx < 0 ? -1 : 1, 1);
                ctx.drawImage(images.turtle, -tw * 0.5, -tw * 0.5, tw, tw);
                ctx.restore();
            }
        }

        // 4. Player Jumper Frog
        const p = state.player;
        const frogSz = 68;
        ctx.save();
        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.58;
        }
        ctx.translate(p.x, p.y);
        ctx.scale(p.facing * (2 - p.squash), p.squash);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -frogSz * 0.5, -frogSz * 0.52, frogSz, frogSz);
        }
        ctx.restore();

        if ((p.floatTimer > 0 || p.invulnTimer > 0) && imgReady(images.vfxShield)) {
            const sh = frogSz * 1.42;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(state.elapsed * 2.2);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = p.floatTimer > 0 ? 0.82 : 0.45;
            ctx.drawImage(images.vfxShield, -sh * 0.5, -sh * 0.5, sh, sh);
            ctx.restore();
        }

        // 5. Sparkle bursts & floating score popups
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
        if (shouldPause) {
            stage.pause();
        } else {
            stage.resume();
        }
        if (state.phase === "playing") {
            pauseOverlay.classList.toggle("is-hidden", !shouldPause);
            pauseBtn.setAttribute("aria-pressed", shouldPause ? "true" : "false");
            syncHud();
        }
    }

    Kit.createStudioBridge("frog-lilypad-hop", audio, stage, {
        onExternalPause(paused) {
            if (state.phase === "playing") {
                setGamePaused(paused);
            }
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

    startBtn.addEventListener("click", () => {
        startHopLevel(true);
    });

    nextStageBtn.addEventListener("click", () => {
        state.level += 1;
        startHopLevel(false);
    });

    replayBtn.addEventListener("click", () => {
        startHopLevel(false);
    });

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
                altitudePct: getProgressPct(),
                doubleJumpReady: state.player.doubleJumpReady,
                floatActive: state.player.floatTimer > 0,
                turtlesCount: state.turtles.length,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
