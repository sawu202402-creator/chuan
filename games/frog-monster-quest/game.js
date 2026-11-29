/**
 * games/frog-monster-quest/game.js - 《⚔️ 青蛙勇士打怪兽》
 * 全 AI 精绘 3D 绘本草地勇士动作冒险游戏：
 * 1. 全向摇杆控制披风青蛙勇士走位，按住/点击【✨ 魔法泡泡炮】自动锁定最近怪兽连射星光魔法弹；
 * 2. 击败果冻史莱姆与呆萌蝙蝠精灵，拾取掉落魔法宝石激活三连发扩散魔法弹；
 * 3. 击退清场波次后迎战戴皇冠的【👑 蘑菇王大Boss】，善用【🛡️ 旋风护盾】即可大获全胜！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-monster-quest/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgArena: `${ASSET_BASE}bg_meadow_arena.webp`,
        frog: `${ASSET_BASE}frog_knight.png`,
        slime: `${ASSET_BASE}enemy_slime.png`,
        imp: `${ASSET_BASE}enemy_imp.png`,
        boss: `${ASSET_BASE}boss_shroom.png`,
        gem: `${ASSET_BASE}item_gem.png`,
        magicOrb: `${ASSET_BASE}vfx_magic_orb.png`,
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
    const bossBarWrap = document.getElementById("bossBarWrap");
    const bossFill = document.getElementById("bossFill");

    const levelText = document.getElementById("levelText");
    const heartsText = document.getElementById("heartsText");
    const monstersText = document.getElementById("monstersText");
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
        easy: { label: "🌟 勇者", speed: 265, enemySpeed: 68, hearts: 5, waveCount: 4, bossHp: 12 },
        normal: { label: "⚔️ 冒险", speed: 285, enemySpeed: 90, hearts: 4, waveCount: 6, bossHp: 18 },
        master: { label: "🔥 传说", speed: 310, enemySpeed: 118, hearts: 4, waveCount: 8, bossHp: 24 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-monster-quest");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "fire", label: "魔法泡泡炮", icon: "✨", size: "lg", color: "#22c55e", key: "Space" },
            { id: "shield", label: "旋风护盾", icon: "🛡️", size: "md", color: "#facc15", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "over"
        difficulty: "normal",
        level: 1,
        score: 0,
        highScore: storage.getHighScore(),
        hearts: 4,
        maxHearts: 4,
        frameCount: 0,
        elapsed: 0,
        arenaW: 560,
        arenaH: 820,
        bossSpawned: false,
        enemiesRemainingToSpawn: 0,
        spawnCd: 0.8,
        enemies: [],
        orbs: [],
        gems: [],
        bursts: [],
        popups: [],
        player: {
            x: 280,
            y: 520,
            facing: 1,
            fireCd: 0,
            tripleTimer: 0,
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

    function spawnMonster(isBoss = false) {
        const diff = currentDiffCfg();
        const aw = state.arenaW;
        if (isBoss) {
            const maxHp = diff.bossHp + (state.level - 1) * 6;
            state.enemies.push({
                kind: "boss",
                key: "boss",
                x: aw * 0.5,
                y: 96,
                hp: maxHp,
                maxHp,
                radius: 52,
                size: 112,
                speed: diff.enemySpeed * 0.65,
                pts: 300,
                hitFlash: 0,
                phase: 0
            });
            addPopup(aw * 0.5, 160, "👑 呆萌蘑菇王登场啦！", "#fca5a5");
            audio.playBigLaser();
            return;
        }

        const isImp = Math.random() < 0.42;
        const sideRoll = Math.random();
        const sx = sideRoll < 0.35 ? 36 : (sideRoll > 0.65 ? aw - 36 : 48 + Math.random() * (aw - 96));
        const sy = sx > 44 && sx < aw - 44 ? 76 : (90 + Math.random() * 240);
        const hp = (isImp ? 2 : 3) + Math.floor((state.level - 1) / 2);
        state.enemies.push({
            kind: isImp ? "imp" : "slime",
            key: isImp ? "imp" : "slime",
            x: sx,
            y: sy,
            hp,
            maxHp: hp,
            radius: 26,
            size: isImp ? 62 : 58,
            speed: diff.enemySpeed * (isImp ? 1.15 : 0.92),
            pts: isImp ? 40 : 30,
            hitFlash: 0,
            phase: Math.random() * Math.PI * 2
        });
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        const dims = getArenaDims();
        state.arenaW = dims.w;
        state.arenaH = dims.h;

        state.enemies = [];
        state.orbs = [];
        state.gems = [];
        state.bursts = [];
        state.popups = [];
        state.bossSpawned = false;

        const totalWave = diff.waveCount + (levelNum - 1) * 2;
        const initCount = Math.min(3, totalWave);
        state.enemiesRemainingToSpawn = Math.max(0, totalWave - initCount);
        state.spawnCd = 1.4;

        for (let i = 0; i < initCount; i++) {
            spawnMonster(false);
        }

        state.player.x = dims.w * 0.5;
        state.player.y = dims.h * 0.66;
        state.player.facing = 1;
        state.player.fireCd = 0;
        state.player.tripleTimer = 0;
        state.player.shieldTimer = 0;
        state.player.shieldCd = 0;
        state.player.invulnTimer = 1.4;
    }

    function fireMagicOrbs() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.fireCd > 0) return false;

        let targetAng = -Math.PI * 0.5;
        if (state.enemies.length > 0) {
            let nearest = state.enemies[0];
            let bestD = Infinity;
            for (const en of state.enemies) {
                const d = Math.hypot(en.x - p.x, en.y - p.y);
                if (d < bestD) {
                    bestD = d;
                    nearest = en;
                }
            }
            targetAng = Math.atan2(nearest.y - p.y, nearest.x - p.x);
            if (Math.abs(Math.cos(targetAng)) > 0.15) {
                p.facing = Math.cos(targetAng) >= 0 ? 1 : -1;
            }
        }

        const angles = p.tripleTimer > 0 ? [targetAng - 0.24, targetAng, targetAng + 0.24] : [targetAng];
        for (const a of angles) {
            state.orbs.push({
                x: p.x + Math.cos(a) * 24,
                y: p.y + Math.sin(a) * 24,
                vx: Math.cos(a) * 560,
                vy: Math.sin(a) * 560,
                life: 1.5
            });
        }
        p.fireCd = 0.22;
        audio.playShoot();
        return true;
    }

    function triggerShield() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.shieldCd > 0) return false;
        p.shieldTimer = 3.2;
        p.shieldCd = 6.5;
        p.invulnTimer = Math.max(p.invulnTimer, 3.2);
        audio.playShield();
        addPopup(p.x, p.y - 38, "🛡️ 旋风护盾开启！", "#fde047");
        return true;
    }

    let fireHeld = false;

    controls.onButtonPress("fire", () => {
        fireHeld = true;
        fireMagicOrbs();
    });
    controls.onButtonRelease("fire", () => {
        fireHeld = false;
    });
    controls.onButtonPress("shield", () => triggerShield());

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        levelText.textContent = String(state.level);
        heartsText.textContent = String(Math.max(0, state.hearts));
        const boss = state.enemies.find((e) => e.kind === "boss");
        const aliveTotal = state.enemies.length + state.enemiesRemainingToSpawn;
        monstersText.textContent = String(aliveTotal);
        scoreText.textContent = String(state.score);

        if (boss && state.phase === "playing") {
            bossBarWrap.classList.remove("is-hidden");
            const pct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
            bossFill.style.width = `${pct}%`;
        } else {
            bossBarWrap.classList.add("is-hidden");
        }

        controls.setCooldown("shield", state.player.shieldCd, 6.5);
    }

    function startBattleLevel(resetAll = false) {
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
        fireHeld = false;
        buildLevel(state.level);
        state.phase = "playing";
        stage.resume();
        pauseBtn.setAttribute("aria-pressed", "false");
        startOverlay.classList.add("is-hidden");
        clearOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        syncHud();
    }

    function finishBattleStage(won) {
        if (state.phase !== "playing") return;
        state.phase = won ? "cleared" : "over";
        bossBarWrap.classList.add("is-hidden");
        if (won) {
            const bonus = 260 + state.level * 120 + state.hearts * 60;
            state.score += bonus;
            audio.playLevelUp();
            clearTitle.textContent = `🎉 第 ${state.level} 战打败蘑菇大魔王啦！`;
            clearSubtitle.textContent = `英勇的小青蛙保护了森林草地，赢得奖励 +${bonus} 分！准备迎接更厉害的新挑战吧！`;
            nextLevelBtn.classList.remove("is-hidden");
        } else {
            audio.playHurt();
            clearTitle.textContent = "💫 青蛙勇士休息补血啦！";
            clearSubtitle.textContent = "别忘了走位拉开距离，按住【✨ 魔法泡泡炮】和【🛡️ 旋风护盾】再战！";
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

    function defeatMonster(en, idx) {
        state.enemies.splice(idx, 1);
        state.score += en.pts;
        audio.playExplosion(en.kind === "boss");
        addBurst(en.x, en.y, en.kind === "boss" ? 130 : 82);
        addPopup(en.x, en.y - 24, `+${en.pts} 💥`, "#fde047");

        if (en.kind !== "boss" && (Math.random() < 0.35 || state.gems.length === 0)) {
            state.gems.push({ x: en.x, y: en.y, life: 12.0, phase: state.elapsed });
        }
        if (en.kind === "boss") {
            finishBattleStage(true);
            return true;
        }
        return false;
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
        if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
        if (p.tripleTimer > 0) p.tripleTimer = Math.max(0, p.tripleTimer - dt);
        if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
        if (p.shieldCd > 0) p.shieldCd = Math.max(0, p.shieldCd - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

        if (fireHeld && p.fireCd <= 0) {
            fireMagicOrbs();
        }

        const vec = controls.getVector();
        const mag = Math.hypot(vec.x, vec.y);
        if (mag > 0.05) {
            p.x += vec.x * diff.speed * dt;
            p.y += vec.y * diff.speed * dt;
            if (Math.abs(vec.x) > 0.1) p.facing = vec.x >= 0 ? 1 : -1;
        }
        p.x = Math.max(38, Math.min(dims.w - 38, p.x));
        p.y = Math.max(76, Math.min(dims.h - 86, p.y));

        // Spawn next monster wave or Boss
        if (state.enemiesRemainingToSpawn > 0) {
            state.spawnCd -= dt;
            if (state.spawnCd <= 0 && state.enemies.length < 5) {
                spawnMonster(false);
                state.enemiesRemainingToSpawn -= 1;
                state.spawnCd = 1.6;
            }
        } else if (!state.bossSpawned && state.enemies.length === 0) {
            state.bossSpawned = true;
            spawnMonster(true);
        }

        // Update magic projectiles
        for (let i = state.orbs.length - 1; i >= 0; i--) {
            const o = state.orbs[i];
            o.x += o.vx * dt;
            o.y += o.vy * dt;
            o.life -= dt;
            if (o.life <= 0 || o.x < -30 || o.x > dims.w + 30 || o.y < -30 || o.y > dims.h + 30) {
                state.orbs.splice(i, 1);
                continue;
            }
            let hit = false;
            for (let j = state.enemies.length - 1; j >= 0; j--) {
                const en = state.enemies[j];
                if (Math.hypot(o.x - en.x, o.y - en.y) <= en.radius + 14) {
                    hit = true;
                    en.hp -= 1;
                    en.hitFlash = 0.14;
                    addBurst(o.x, o.y, 46);
                    if (en.hp <= 0) {
                        const ended = defeatMonster(en, j);
                        if (ended) return;
                    } else {
                        audio.playHit();
                    }
                    break;
                }
            }
            if (hit) state.orbs.splice(i, 1);
        }

        // Update gems
        for (let i = state.gems.length - 1; i >= 0; i--) {
            const g = state.gems[i];
            g.life -= dt;
            if (g.life <= 0) {
                state.gems.splice(i, 1);
                continue;
            }
            if (Math.hypot(p.x - g.x, p.y - g.y) < 42) {
                state.gems.splice(i, 1);
                p.tripleTimer = 6.5;
                state.score += 50;
                audio.playPickup();
                addBurst(g.x, g.y, 68);
                addPopup(g.x, g.y - 24, "+50 💎 三连星魔法弹！", "#67e8f9");
            }
        }

        // Update monsters chasing Frog Knight gently
        for (let i = state.enemies.length - 1; i >= 0; i--) {
            const en = state.enemies[i];
            if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
            const dx = p.x - en.x;
            const dy = p.y - en.y;
            const dist = Math.hypot(dx, dy) || 1;
            const wobble = Math.sin(state.elapsed * 3.5 + en.phase) * 0.25;
            const ang = Math.atan2(dy, dx) + wobble;
            en.x += Math.cos(ang) * en.speed * dt;
            en.y += Math.sin(ang) * en.speed * dt;
            en.x = Math.max(36, Math.min(dims.w - 36, en.x));
            en.y = Math.max(76, Math.min(dims.h - 86, en.y));

            if (dist < en.radius + 26) {
                if (p.shieldTimer > 0) {
                    en.x -= (dx / dist) * 58;
                    en.y -= (dy / dist) * 58;
                    en.hp -= 1;
                    en.hitFlash = 0.16;
                    addBurst(en.x, en.y, 66);
                    if (en.hp <= 0) {
                        const ended = defeatMonster(en, i);
                        if (ended) return;
                    }
                } else if (p.invulnTimer <= 0) {
                    state.hearts -= 1;
                    p.invulnTimer = 1.9;
                    en.x -= (dx / dist) * 38;
                    en.y -= (dy / dist) * 38;
                    audio.playHurt();
                    stage.triggerShake(7, 0.22);
                    addBurst(p.x, p.y, 72);
                    addPopup(p.x, p.y - 28, "💥 小心怪兽撞到！", "#fda4af");
                    if (state.hearts <= 0) {
                        finishBattleStage(false);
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

        ctx.fillStyle = "#173b1a";
        ctx.fillRect(0, 0, w, h);

        if (imgReady(images.bgArena)) {
            const scale = Math.max(w / images.bgArena.naturalWidth, h / images.bgArena.naturalHeight);
            const bw = images.bgArena.naturalWidth * scale;
            const bh = images.bgArena.naturalHeight * scale;
            ctx.drawImage(images.bgArena, (w - bw) * 0.5, (h - bh) * 0.5, bw, bh);
        }

        ctx.save();
        ctx.translate(offsetX + shake.x, shake.y);

        // 1. Magic Power Gems
        if (imgReady(images.gem)) {
            const sz = 44;
            for (const g of state.gems) {
                const bob = Math.sin(state.elapsed * 5 + g.phase) * 4;
                ctx.drawImage(images.gem, g.x - sz * 0.5, g.y - sz * 0.5 + bob, sz, sz);
            }
        }

        // 2. Monsters & Boss
        for (const en of state.enemies) {
            const spr = images[en.key];
            if (!imgReady(spr)) continue;
            const hop = Math.abs(Math.sin(state.elapsed * 6 + en.phase)) * 4;
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.30)";
            ctx.beginPath();
            ctx.ellipse(en.x, en.y + en.size * 0.38, en.size * 0.34, en.size * 0.12, 0, 0, Math.PI * 2);
            ctx.fill();
            if (en.hitFlash > 0) ctx.globalAlpha = 0.65;
            ctx.drawImage(spr, en.x - en.size * 0.5, en.y - en.size * 0.5 - hop, en.size, en.size);
            ctx.restore();
        }

        // 3. Magic Star Orb Projectiles
        if (imgReady(images.magicOrb)) {
            const osz = 36;
            for (const o of state.orbs) {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.translate(o.x, o.y);
                ctx.rotate(state.elapsed * 7);
                ctx.drawImage(images.magicOrb, -osz * 0.5, -osz * 0.5, osz, osz);
                ctx.restore();
            }
        }

        // 4. Frog Hero Knight
        const p = state.player;
        const fSz = 78;
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + fSz * 0.40, fSz * 0.34, fSz * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.58;
        }
        ctx.translate(p.x, p.y);
        ctx.scale(p.facing, 1);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -fSz * 0.5, -fSz * 0.5, fSz, fSz);
        }
        ctx.restore();

        if (p.shieldTimer > 0 && imgReady(images.vfxShield)) {
            const sh = fSz * 1.48;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(state.elapsed * 3.0);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = 0.78;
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
        if (shouldPause) {
            fireHeld = false;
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

    Kit.createStudioBridge("frog-monster-quest", audio, stage, {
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

    startBtn.addEventListener("click", () => startBattleLevel(true));
    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startBattleLevel(false);
    });
    replayBtn.addEventListener("click", () => startBattleLevel(false));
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
            const boss = state.enemies.find((e) => e.kind === "boss");
            return {
                phase: state.phase,
                level: state.level,
                difficulty: state.difficulty,
                score: state.score,
                highScore: state.highScore,
                hearts: state.hearts,
                tripleActive: state.player.tripleTimer > 0,
                shieldActive: state.player.shieldTimer > 0,
                enemiesAlive: state.enemies.length + state.enemiesRemainingToSpawn,
                orbsCount: state.orbs.length,
                bossActive: Boolean(boss),
                bossHp: boss ? boss.hp : 0,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
