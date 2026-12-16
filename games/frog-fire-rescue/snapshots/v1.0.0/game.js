/**
 * games/frog-fire-rescue/game.js - 《🚒 消防员小青蛙：彩虹大救援》
 * 全 AI 精绘 3D 儿童友好型动作救援游戏：
 * 1. 左手 360° 摇杆操控戴着红消防帽的小青蛙穿梭童话小镇、甜品街与城堡广场；
 * 2. 右手【💦 彩虹水柱】（可长按连喷或点击水面）自动锁定附近火苗，拾取金水滴开启三连水柱；
 * 3. 【🫧 泡泡风暴】爆发护盾泡泡波，秒灭四周火苗与火星并牵引小鸭与水滴；
 * 4. 救出小鸭子、浇灭调皮小火苗，并在第三关迎战萌趣调皮火龙大王 Boss！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-fire-rescue/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgTown: `${ASSET_BASE}bg_town.webp`,
        frog: `${ASSET_BASE}frog_firefighter.png`,
        fireImp: `${ASSET_BASE}fire_imp.png`,
        fireBig: `${ASSET_BASE}fire_big.png`,
        bossDragon: `${ASSET_BASE}boss_dragon.png`,
        duckling: `${ASSET_BASE}duckling.png`,
        waterDrop: `${ASSET_BASE}water_drop.png`,
        projWater: `${ASSET_BASE}proj_water.png`,
        projSpark: `${ASSET_BASE}proj_spark.png`,
        vfxExplosion: "/shared/assets/vfx_explosion.webp",
        vfxShield: "/shared/assets/vfx_shield.webp"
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
    const retryOverlay = document.getElementById("retryOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");

    const levelText = document.getElementById("levelText");
    const stageNameText = document.getElementById("stageNameText");
    const heartsText = document.getElementById("heartsText");
    const extinguishedText = document.getElementById("extinguishedText");
    const goalFlamesText = document.getElementById("goalFlamesText");
    const rescuedText = document.getElementById("rescuedText");
    const goalDucklingsText = document.getElementById("goalDucklingsText");
    const scoreText = document.getElementById("scoreText");

    const startBtn = document.getElementById("startBtn");
    const nextLevelBtn = document.getElementById("nextLevelBtn");
    const replayBtn = document.getElementById("replayBtn");
    const retryBtn = document.getElementById("retryBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");
    const restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
    const diffPicker = document.getElementById("difficultyPicker");

    const clearTitle = document.getElementById("clearTitle");
    const clearSubtitle = document.getElementById("clearSubtitle");
    const finalLevelText = document.getElementById("finalLevelText");
    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");

    const STAGES = [
        {
            shortName: "蘑菇小镇",
            fullName: "阳光蘑菇小镇",
            goalFlames: 10,
            goalDucklings: 3,
            hasBoss: false,
            tint: null,
            bigChance: 0.25,
            maxFlames: 5
        },
        {
            shortName: "彩虹甜品街",
            fullName: "彩虹甜品美食街",
            goalFlames: 14,
            goalDucklings: 4,
            hasBoss: false,
            tint: "rgba(251, 146, 60, 0.08)",
            bigChance: 0.42,
            maxFlames: 6
        },
        {
            shortName: "童话城堡",
            fullName: "童话城堡广场",
            goalFlames: 8,
            goalDucklings: 3,
            hasBoss: true,
            tint: "rgba(244, 63, 94, 0.09)",
            bigChance: 0.45,
            maxFlames: 5
        }
    ];

    const DIFFICULTY_CFG = {
        easy: { label: "🌷 轻松救火", hearts: 5, waterDmg: 36, flameSpeedMul: 0.78, bossHp: 320, spawnMul: 1.18, moveSpeed: 295 },
        normal: { label: "🚒 消防英雄", hearts: 4, waterDmg: 30, flameSpeedMul: 0.92, bossHp: 420, spawnMul: 1.0, moveSpeed: 315 },
        master: { label: "🔥 烈焰挑战", hearts: 3, waterDmg: 26, flameSpeedMul: 1.08, bossHp: 520, spawnMul: 0.88, moveSpeed: 335 }
    };

    const FOAM_COOLDOWN = 7.5;
    const SPRAY_INTERVAL = 0.13;

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-fire-rescue");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        buttons: [
            { id: "spray", icon: "💦", label: "彩虹水柱", color: "#0ea5e9", size: "lg", key: "Space" },
            { id: "foam", icon: "🫧", label: "泡泡风暴", color: "#facc15", size: "md", key: "KeyQ" }
        ]
    });

    const hudCache = {
        level: "",
        stageName: "",
        hearts: "",
        extinguished: "",
        goalFlames: "",
        rescued: "",
        goalDucklings: "",
        score: ""
    };

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "lost"
        difficulty: "normal",
        level: 1,
        stageName: "蘑菇小镇",
        hearts: 4,
        maxHearts: 4,
        combo: 0,
        comboTimer: 0,
        score: 0,
        highScore: storage.getHighScore(),
        extinguished: 0,
        goalFlames: 10,
        rescued: 0,
        goalDucklings: 3,
        bossSpawned: false,
        boss: null,
        arenaW: 560,
        arenaH: 820,
        frameCount: 0,
        elapsed: 0,
        foamCd: 0,
        sprayCd: 0,
        flameSpawnCd: 0.8,
        duckSpawnCd: 1.2,
        bannerText: "",
        bannerTimer: 0,
        flashAlpha: 0,
        flashColor: "#38bdf8",
        shakeTime: 0,
        player: {
            x: 280,
            y: 440,
            vx: 0,
            vy: 0,
            faceAngle: -Math.PI * 0.5,
            invulnTimer: 0,
            shieldTimer: 0,
            tripleTimer: 0,
            cheerTimer: 0
        },
        flames: [],
        ducklings: [],
        waterDrops: [],
        waterShots: [],
        sparks: [],
        bursts: [],
        ripples: [],
        popups: []
    };

    function getStageCfg(lvl) {
        const idx = Math.max(0, Math.min(STAGES.length - 1, lvl - 1));
        return STAGES[idx];
    }

    function getArenaBounds() {
        const w = state.arenaW || 560;
        const h = state.arenaH || 820;
        return {
            left: 34,
            right: w - 34,
            top: Math.max(58, h * 0.11),
            bottom: Math.min(h - 92, h * 0.86)
        };
    }

    function setBanner(text, duration = 2.4) {
        state.bannerText = text;
        state.bannerTimer = duration;
    }

    function addScore(delta) {
        if (delta <= 0) return;
        state.score += delta;
        if (state.score > state.highScore) {
            const res = storage.submitScore(state.score);
            state.highScore = res.highScore;
        }
    }

    function addPopup(x, y, text, color = "#fde047") {
        if (state.popups.length >= 20) state.popups.shift();
        state.popups.push({ x, y, text, color, yOff: 0, life: 0.9 });
    }

    function addBurst(x, y, kind = "shield", size = 76) {
        if (state.bursts.length >= 28) state.bursts.shift();
        state.bursts.push({ x, y, kind, size, life: 0.36, maxLife: 0.36 });
    }

    function addRipple(x, y, maxRadius = 72, color = "rgba(56, 189, 248, 0.72)") {
        if (state.ripples.length >= 24) state.ripples.shift();
        state.ripples.push({ x, y, radius: 14, maxRadius, color, life: 0.52, maxLife: 0.52 });
    }

    function pushWaterShot(x, y, angle, triple = false) {
        if (state.waterShots.length >= 48) state.waterShots.shift();
        const speed = 560;
        state.waterShots.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1.15,
            spin: 0,
            triple
        });
    }

    function pushSpark(x, y, angle, speed = 165, dmg = 1) {
        if (state.sparks.length >= 24) state.sparks.shift();
        state.sparks.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 4.0,
            spin: 0,
            dmg
        });
    }

    function syncHud() {
        const nextLevel = String(state.level);
        if (hudCache.level !== nextLevel) {
            hudCache.level = nextLevel;
            levelText.textContent = nextLevel;
        }
        if (hudCache.stageName !== state.stageName) {
            hudCache.stageName = state.stageName;
            stageNameText.textContent = state.stageName;
        }
        const nextHearts = String(state.hearts);
        if (hudCache.hearts !== nextHearts) {
            hudCache.hearts = nextHearts;
            heartsText.textContent = nextHearts;
        }
        const nextExt = String(state.extinguished);
        if (hudCache.extinguished !== nextExt) {
            hudCache.extinguished = nextExt;
            extinguishedText.textContent = nextExt;
        }
        const nextGoalF = String(state.goalFlames);
        if (hudCache.goalFlames !== nextGoalF) {
            hudCache.goalFlames = nextGoalF;
            goalFlamesText.textContent = nextGoalF;
        }
        const nextRes = String(state.rescued);
        if (hudCache.rescued !== nextRes) {
            hudCache.rescued = nextRes;
            rescuedText.textContent = nextRes;
        }
        const nextGoalD = String(state.goalDucklings);
        if (hudCache.goalDucklings !== nextGoalD) {
            hudCache.goalDucklings = nextGoalD;
            goalDucklingsText.textContent = nextGoalD;
        }
        const nextScore = String(state.score);
        if (hudCache.score !== nextScore) {
            hudCache.score = nextScore;
            scoreText.textContent = nextScore;
        }
    }

    function syncSkillMeters() {
        controls.setCooldown("foam", Math.max(0, state.foamCd), FOAM_COOLDOWN);
        controls.setCharge("spray", state.player.tripleTimer > 0 ? 1 : 0);
    }

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((chip) => {
            const active = chip.getAttribute("data-diff") === state.difficulty;
            chip.classList.toggle("is-selected", active);
            chip.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    function spawnFlame() {
        const bounds = getArenaBounds();
        const stCfg = getStageCfg(state.level);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const isBig = Math.random() < stCfg.bigChance;
        const edge = Math.floor(Math.random() * 4);
        let x = bounds.left + 20;
        let y = bounds.top + 20;
        if (edge === 0) {
            x = bounds.left + 24 + Math.random() * Math.max(40, bounds.right - bounds.left - 48);
            y = bounds.top + 16;
        } else if (edge === 1) {
            x = bounds.right - 16;
            y = bounds.top + 24 + Math.random() * Math.max(40, bounds.bottom - bounds.top - 48);
        } else if (edge === 2) {
            x = bounds.left + 24 + Math.random() * Math.max(40, bounds.right - bounds.left - 48);
            y = bounds.bottom - 16;
        } else {
            x = bounds.left + 16;
            y = bounds.top + 24 + Math.random() * Math.max(40, bounds.bottom - bounds.top - 48);
        }
        const baseSpeed = isBig ? 54 : 74;
        const angle = Math.atan2(state.arenaH * 0.5 - y, state.arenaW * 0.5 - x) + (Math.random() - 0.5) * 0.7;
        const hp = isBig ? 95 : 45;
        state.flames.push({
            id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: isBig ? "big" : "imp",
            hp,
            maxHp: hp,
            x,
            y,
            vx: Math.cos(angle) * baseSpeed * diffCfg.flameSpeedMul,
            vy: Math.sin(angle) * baseSpeed * diffCfg.flameSpeedMul,
            speed: baseSpeed * diffCfg.flameSpeedMul,
            size: isBig ? 68 : 50,
            turnTimer: 0.9 + Math.random() * 1.1,
            tossTimer: isBig ? 3.2 + Math.random() * 1.2 : 99,
            hurtFlash: 0,
            seed: Math.random() * Math.PI * 2,
            pullTimer: 0
        });
    }

    function spawnDuckling() {
        const bounds = getArenaBounds();
        const pl = state.player;
        let bestX = (bounds.left + bounds.right) * 0.5;
        let bestY = (bounds.top + bounds.bottom) * 0.5;
        for (let tries = 0; tries < 8; tries++) {
            const cx = bounds.left + 44 + Math.random() * Math.max(40, bounds.right - bounds.left - 88);
            const cy = bounds.top + 44 + Math.random() * Math.max(40, bounds.bottom - bounds.top - 88);
            const distPlayer = Math.hypot(cx - pl.x, cy - pl.y);
            const nearFlame = state.flames.some((f) => Math.hypot(cx - f.x, cy - f.y) < 72);
            if (distPlayer >= 95 && !nearFlame) {
                bestX = cx;
                bestY = cy;
                break;
            }
        }
        state.ducklings.push({
            x: bestX,
            y: bestY,
            size: 54,
            age: 0,
            seed: Math.random() * Math.PI * 2
        });
    }

    function spawnWaterDrop(x, y) {
        if (state.waterDrops.length >= 6) state.waterDrops.shift();
        state.waterDrops.push({
            x,
            y,
            size: 46,
            age: 0,
            maxAge: 10.5
        });
    }

    function spawnDragonBoss() {
        const bounds = getArenaBounds();
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        state.bossSpawned = true;
        state.boss = {
            x: (bounds.left + bounds.right) * 0.5,
            y: bounds.top + 68,
            dir: 1,
            hp: diffCfg.bossHp,
            maxHp: diffCfg.bossHp,
            size: 108,
            sparkTimer: 2.3,
            dropTimer: 5.5,
            hurtFlash: 0
        };
        state.flashColor = "#fb923c";
        state.flashAlpha = 0.28;
        state.shakeTime = 0.35;
        audio.playBigLaser();
        setBanner("🔥 调皮火龙大王登场！用彩虹水柱浇灭它吧！", 2.8);
    }

    function setupLevel(lvl, resetScore) {
        const stCfg = getStageCfg(lvl);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        state.level = lvl;
        state.stageName = stCfg.shortName;
        state.maxHearts = diffCfg.hearts;
        state.hearts = diffCfg.hearts;
        state.combo = 0;
        state.comboTimer = 0;
        if (resetScore) state.score = 0;
        state.extinguished = 0;
        state.goalFlames = stCfg.goalFlames;
        state.rescued = 0;
        state.goalDucklings = stCfg.goalDucklings;
        state.bossSpawned = false;
        state.boss = null;
        state.foamCd = 0;
        state.sprayCd = 0;
        state.flameSpawnCd = 0.5;
        state.duckSpawnCd = 0.7;
        state.bannerTimer = 0;
        state.flashAlpha = 0;
        state.shakeTime = 0;

        const bounds = getArenaBounds();
        state.player = {
            x: (bounds.left + bounds.right) * 0.5,
            y: (bounds.top + bounds.bottom) * 0.62,
            vx: 0,
            vy: 0,
            faceAngle: -Math.PI * 0.5,
            invulnTimer: 0,
            shieldTimer: 0,
            tripleTimer: 0,
            cheerTimer: 0
        };

        state.flames = [];
        state.ducklings = [];
        state.waterDrops = [];
        state.waterShots = [];
        state.sparks = [];
        state.bursts = [];
        state.ripples = [];
        state.popups = [];

        for (let k = 0; k < 3; k++) spawnFlame();
        spawnDuckling();
        syncSkillMeters();
        syncHud();
    }

    function startLevel(lvl, resetScore) {
        audio.unlock();
        audio.playButton();
        setupLevel(lvl, resetScore);
        state.phase = "playing";
        startOverlay.classList.add("is-hidden");
        clearOverlay.classList.add("is-hidden");
        retryOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        stage.resume();
        setBanner(`🚒 第 ${state.level} 关·${getStageCfg(state.level).fullName} 出发！`, 2.4);
    }

    function findBestAimAngle(fallbackAngle) {
        const pl = state.player;
        let bestDist = 290;
        let bestTarget = null;
        for (const f of state.flames) {
            if (f.hp <= 0) continue;
            const d = Math.hypot(f.x - pl.x, f.y - pl.y);
            if (d < bestDist) {
                bestDist = d;
                bestTarget = f;
            }
        }
        if (state.boss && state.boss.hp > 0) {
            const db = Math.hypot(state.boss.x - pl.x, state.boss.y - pl.y);
            if (db < 340 && (!bestTarget || db < bestDist + 30)) {
                bestTarget = state.boss;
            }
        }
        if (bestTarget) {
            return Math.atan2(bestTarget.y - pl.y, bestTarget.x - pl.x);
        }
        return fallbackAngle;
    }

    function fireWaterBurst(explicitAngle = null, forceExtra = false) {
        if (state.phase !== "playing" || stage.isPaused()) return;
        const pl = state.player;
        const angle = explicitAngle !== null ? explicitAngle : findBestAimAngle(pl.faceAngle);
        pl.faceAngle = angle;
        const muzzleX = pl.x + Math.cos(angle) * 24;
        const muzzleY = pl.y + Math.sin(angle) * 24;

        if (pl.tripleTimer > 0) {
            [-0.22, 0, 0.22].forEach((offset) => {
                pushWaterShot(muzzleX, muzzleY, angle + offset, true);
            });
        } else if (forceExtra) {
            [-0.1, 0.1].forEach((offset) => {
                pushWaterShot(muzzleX, muzzleY, angle + offset, false);
            });
        } else {
            pushWaterShot(muzzleX, muzzleY, angle, false);
        }
        addRipple(muzzleX, muzzleY, 34, "rgba(103, 232, 249, 0.65)");
        audio.playShoot();
    }

    function extinguishFlame(f) {
        if (f.hp <= 0) return;
        f.hp = 0;
        state.extinguished += 1;
        state.combo += 1;
        state.comboTimer = 3.2;
        const mult = Math.min(3.5, 1 + (state.combo - 1) * 0.25);
        const basePts = f.kind === "big" ? 80 : 40;
        const pts = Math.round(basePts * mult);
        addScore(pts);
        addBurst(f.x, f.y, "shield", f.kind === "big" ? 88 : 66);
        addRipple(f.x, f.y, f.kind === "big" ? 78 : 56, "rgba(56, 189, 248, 0.72)");
        addPopup(f.x, f.y - 18, `+${pts}`, "#67e8f9");
        audio.playPickup();

        const dropChance = f.kind === "big" ? 0.35 : 0.22;
        if (Math.random() < dropChance) {
            spawnWaterDrop(f.x, f.y);
        }
    }

    function damageFlame(f, dmg) {
        if (!f || f.hp <= 0) return;
        f.hp -= dmg;
        f.hurtFlash = 0.14;
        if (f.hp <= 0) {
            extinguishFlame(f);
        } else {
            audio.playHit();
        }
    }

    function damageBoss(dmg) {
        const b = state.boss;
        if (!b || b.hp <= 0) return;
        b.hp = Math.max(0, b.hp - dmg);
        b.hurtFlash = 0.14;
        if (b.hp <= 0) {
            addScore(450);
            addBurst(b.x, b.y, "shield", 150);
            addRipple(b.x, b.y, 160, "rgba(56, 189, 248, 0.85)");
            addPopup(b.x, b.y - 26, "+450 🔥火龙大王熄灭啦!", "#fde047");
            audio.playExplosion();
            state.sparks = [];
            finishStageClear();
        } else {
            audio.playHit();
        }
    }

    function triggerFoamStorm() {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.foamCd > 0) {
            audio.playButton();
            return;
        }
        const pl = state.player;
        state.foamCd = FOAM_COOLDOWN;
        pl.shieldTimer = Math.max(pl.shieldTimer, 4.0);
        state.flashColor = "#38bdf8";
        state.flashAlpha = 0.28;
        state.shakeTime = 0.22;

        addRipple(pl.x, pl.y, 225, "rgba(125, 211, 252, 0.9)");
        addBurst(pl.x, pl.y, "shield", 156);
        audio.playShield();
        setBanner("🫧 超级泡泡风暴！火苗快快熄灭！", 2.0);

        state.flames.forEach((f) => {
            if (f.hp > 0 && Math.hypot(f.x - pl.x, f.y - pl.y) <= 220) {
                damageFlame(f, 120);
            }
        });
        if (state.boss && state.boss.hp > 0 && Math.hypot(state.boss.x - pl.x, state.boss.y - pl.y) <= 240) {
            damageBoss(120);
        }
        state.sparks = state.sparks.filter((sp) => Math.hypot(sp.x - pl.x, sp.y - pl.y) > 230);
        state.ducklings.forEach((d) => {
            if (Math.hypot(d.x - pl.x, d.y - pl.y) <= 270) d.pullToPlayer = true;
        });
        state.waterDrops.forEach((wd) => {
            if (Math.hypot(wd.x - pl.x, wd.y - pl.y) <= 270) wd.pullToPlayer = true;
        });

        syncSkillMeters();
    }

    function damagePlayer(amount = 1) {
        const pl = state.player;
        if (pl.invulnTimer > 0 || pl.shieldTimer > 0 || state.phase !== "playing") return;
        state.hearts = Math.max(0, state.hearts - amount);
        pl.invulnTimer = 1.3;
        state.combo = 0;
        state.flashColor = "#fb7185";
        state.flashAlpha = 0.3;
        state.shakeTime = 0.24;
        audio.playHurt();
        addBurst(pl.x, pl.y, "explosion", 82);
        addPopup(pl.x, pl.y - 26, "❤️ -1 小心火星!", "#fda4af");
        if (state.hearts <= 0) {
            state.phase = "lost";
            retryOverlay.classList.remove("is-hidden");
        }
        syncHud();
    }

    function finishStageClear() {
        if (state.phase !== "playing") return;
        state.phase = "cleared";
        const allCleared = state.level >= STAGES.length;
        clearTitle.textContent = allCleared
            ? "👑 小青蛙消防大英雄！"
            : `🎉 第 ${state.level} 关·${state.stageName} 救援成功！`;
        clearSubtitle.textContent = allCleared
            ? "太棒了川川！你救出了所有小鸭子，还浇灭了调皮火龙大王，守护了整个童话王国！"
            : "太厉害啦！所有小鸭子都安全救回，下一站有更有趣的新街道等着消防小青蛙哦！";
        finalLevelText.textContent = `第${state.level}关`;
        finalScoreText.textContent = String(state.score);
        finalHighScoreText.textContent = String(state.highScore);
        nextLevelBtn.classList.toggle("is-hidden", allCleared);
        replayBtn.classList.toggle("is-hidden", !allCleared);
        audio.playLevelUp();
        clearOverlay.classList.remove("is-hidden");
        syncHud();
    }

    controls.onButtonPress("spray", () => {
        audio.unlock();
        if (state.phase === "playing" && !stage.isPaused() && state.sprayCd <= 0) {
            state.sprayCd = SPRAY_INTERVAL;
            fireWaterBurst(null, false);
        }
    });
    controls.onButtonPress("foam", triggerFoamStorm);

    canvas.addEventListener("pointerdown", (e) => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const pl = state.player;
        const angle = Math.atan2(py - pl.y, px - pl.x);
        fireWaterBurst(angle, true);
    });

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;

        if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
        if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
        if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
        if (state.foamCd > 0) state.foamCd = Math.max(0, state.foamCd - dt);
        if (state.sprayCd > 0) state.sprayCd = Math.max(0, state.sprayCd - dt);
        if (state.comboTimer > 0) {
            state.comboTimer = Math.max(0, state.comboTimer - dt);
            if (state.comboTimer === 0) state.combo = 0;
        }

        const pl = state.player;
        if (pl.invulnTimer > 0) pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
        if (pl.shieldTimer > 0) pl.shieldTimer = Math.max(0, pl.shieldTimer - dt);
        if (pl.tripleTimer > 0) pl.tripleTimer = Math.max(0, pl.tripleTimer - dt);
        if (pl.cheerTimer > 0) pl.cheerTimer = Math.max(0, pl.cheerTimer - dt);

        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const stCfg = getStageCfg(state.level);
        const bounds = getArenaBounds();

        // 1. 摇杆移动
        const joy = controls.getVector();
        const speedBoost = pl.cheerTimer > 0 ? 1.2 : 1.0;
        const speed = diffCfg.moveSpeed * speedBoost;
        pl.vx = joy.x * speed;
        pl.vy = joy.y * speed;
        pl.x = Math.max(bounds.left, Math.min(bounds.right, pl.x + pl.vx * dt));
        pl.y = Math.max(bounds.top, Math.min(bounds.bottom, pl.y + pl.vy * dt));
        if (Math.hypot(joy.x, joy.y) > 0.16) {
            pl.faceAngle = Math.atan2(joy.y, joy.x);
        }

        // 长按彩虹水柱连喷
        if (controls.isPressed("spray") && state.sprayCd <= 0) {
            state.sprayCd = SPRAY_INTERVAL;
            fireWaterBurst(null, false);
        }

        if (state.frameCount % 4 === 0) {
            syncSkillMeters();
        }

        // 2. 火焰与小鸭子生成
        const needMoreFlames = state.extinguished + state.flames.length < state.goalFlames || (stCfg.hasBoss && !state.bossSpawned);
        state.flameSpawnCd -= dt;
        if (needMoreFlames && state.flameSpawnCd <= 0 && state.flames.length < stCfg.maxFlames) {
            spawnFlame();
            state.flameSpawnCd = 1.15 * diffCfg.spawnMul;
        }

        const needMoreDucks = state.rescued + state.ducklings.length < state.goalDucklings;
        state.duckSpawnCd -= dt;
        if (needMoreDucks && state.duckSpawnCd <= 0 && state.ducklings.length < 2) {
            spawnDuckling();
            state.duckSpawnCd = 1.6;
        }

        // 3. 更新彩虹水柱射弹
        for (let i = state.waterShots.length - 1; i >= 0; i--) {
            const ws = state.waterShots[i];
            ws.x += ws.vx * dt;
            ws.y += ws.vy * dt;
            ws.life -= dt;
            ws.spin += dt * 10;
            if (ws.life <= 0 || ws.x < -40 || ws.x > state.arenaW + 40 || ws.y < -40 || ws.y > state.arenaH + 40) {
                state.waterShots.splice(i, 1);
                continue;
            }
            let hit = false;
            for (const f of state.flames) {
                if (f.hp > 0 && Math.hypot(ws.x - f.x, ws.y - f.y) <= f.size * 0.56 + 14) {
                    damageFlame(f, diffCfg.waterDmg);
                    addRipple(ws.x, ws.y, 32, "rgba(56, 189, 248, 0.7)");
                    hit = true;
                    break;
                }
            }
            if (!hit && state.boss && state.boss.hp > 0) {
                if (Math.hypot(ws.x - state.boss.x, ws.y - state.boss.y) <= state.boss.size * 0.52 + 16) {
                    damageBoss(diffCfg.waterDmg);
                    addRipple(ws.x, ws.y, 44, "rgba(56, 189, 248, 0.85)");
                    hit = true;
                }
            }
            if (hit) state.waterShots.splice(i, 1);
        }

        // 4. 更新火焰敌人
        for (const f of state.flames) {
            if (f.hp <= 0) continue;
            if (f.hurtFlash > 0) f.hurtFlash = Math.max(0, f.hurtFlash - dt);
            f.turnTimer -= dt;
            if (f.turnTimer <= 0) {
                f.turnTimer = 0.85 + Math.random() * 1.15;
                const toPl = Math.atan2(pl.y - f.y, pl.x - f.x);
                const drift = (Math.random() - 0.5) * 1.7;
                const ang = Math.random() < 0.55 ? toPl + drift : Math.random() * Math.PI * 2;
                f.vx = Math.cos(ang) * f.speed;
                f.vy = Math.sin(ang) * f.speed;
            }
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            if (f.x < bounds.left + 14) { f.x = bounds.left + 14; f.vx = Math.abs(f.vx); }
            if (f.x > bounds.right - 14) { f.x = bounds.right - 14; f.vx = -Math.abs(f.vx); }
            if (f.y < bounds.top + 14) { f.y = bounds.top + 14; f.vy = Math.abs(f.vy); }
            if (f.y > bounds.bottom - 14) { f.y = bounds.bottom - 14; f.vy = -Math.abs(f.vy); }

            if (f.kind === "big" && state.level >= 2) {
                f.tossTimer -= dt;
                if (f.tossTimer <= 0) {
                    f.tossTimer = 3.6;
                    const ang = Math.atan2(pl.y - f.y, pl.x - f.x);
                    pushSpark(f.x, f.y, ang, 155, 1);
                }
            }

            const distToPl = Math.hypot(f.x - pl.x, f.y - pl.y);
            if (distToPl <= f.size * 0.42 + 24) {
                if (pl.shieldTimer > 0) {
                    if (f.kind === "imp") {
                        extinguishFlame(f);
                    } else {
                        const pushAng = Math.atan2(f.y - pl.y, f.x - pl.x);
                        f.x += Math.cos(pushAng) * 32;
                        f.y += Math.sin(pushAng) * 32;
                        damageFlame(f, 45);
                    }
                } else {
                    damagePlayer(1);
                }
            }
        }
        state.flames = state.flames.filter((f) => f.hp > 0);

        // 5. 更新火星射弹
        for (let i = state.sparks.length - 1; i >= 0; i--) {
            const sp = state.sparks[i];
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.life -= dt;
            sp.spin += dt * 7;
            if (sp.life <= 0 || sp.x < -30 || sp.x > state.arenaW + 30 || sp.y < -30 || sp.y > state.arenaH + 30) {
                state.sparks.splice(i, 1);
                continue;
            }
            if (Math.hypot(sp.x - pl.x, sp.y - pl.y) <= 26) {
                if (pl.shieldTimer > 0) {
                    addRipple(sp.x, sp.y, 40, "rgba(103, 232, 249, 0.8)");
                    audio.playShield();
                } else {
                    damagePlayer(sp.dmg || 1);
                }
                state.sparks.splice(i, 1);
            }
        }

        // 6. 更新等待救援的小鸭子与金水滴道具
        for (let i = state.ducklings.length - 1; i >= 0; i--) {
            const d = state.ducklings[i];
            d.age += dt;
            if (d.pullToPlayer) {
                const ang = Math.atan2(pl.y - d.y, pl.x - d.x);
                d.x += Math.cos(ang) * 380 * dt;
                d.y += Math.sin(ang) * 380 * dt;
            }
            if (Math.hypot(d.x - pl.x, d.y - pl.y) <= 52) {
                state.rescued += 1;
                addScore(120);
                pl.cheerTimer = 1.6;
                pl.shieldTimer = Math.max(pl.shieldTimer, 1.2);
                addBurst(d.x, d.y, "shield", 76);
                addPopup(d.x, d.y - 20, "+120 🐤获救啦!", "#fde047");
                audio.playPickup();
                state.ducklings.splice(i, 1);
            }
        }

        for (let i = state.waterDrops.length - 1; i >= 0; i--) {
            const wd = state.waterDrops[i];
            wd.age += dt;
            if (wd.age >= wd.maxAge) {
                state.waterDrops.splice(i, 1);
                continue;
            }
            if (wd.pullToPlayer) {
                const ang = Math.atan2(pl.y - wd.y, pl.x - wd.x);
                wd.x += Math.cos(ang) * 380 * dt;
                wd.y += Math.sin(ang) * 380 * dt;
            }
            if (Math.hypot(wd.x - pl.x, wd.y - pl.y) <= 46) {
                pl.tripleTimer = Math.max(pl.tripleTimer, 8.0);
                addScore(50);
                addBurst(wd.x, wd.y, "shield", 70);
                addPopup(wd.x, wd.y - 22, "💦 三连彩虹水柱!", "#38bdf8");
                setBanner("💦 拾取结晶水滴！三连彩虹水柱火力全开！", 2.0);
                audio.playPickup();
                state.waterDrops.splice(i, 1);
            }
        }

        // 7. 第三关火龙大王 Boss
        if (stCfg.hasBoss && !state.bossSpawned && state.extinguished >= state.goalFlames && state.rescued >= state.goalDucklings) {
            spawnDragonBoss();
        }
        if (state.boss && state.boss.hp > 0) {
            const b = state.boss;
            if (b.hurtFlash > 0) b.hurtFlash = Math.max(0, b.hurtFlash - dt);
            b.x += b.dir * 105 * dt;
            if (b.x < bounds.left + 58) { b.x = bounds.left + 58; b.dir = 1; }
            if (b.x > bounds.right - 58) { b.x = bounds.right - 58; b.dir = -1; }
            b.y = bounds.top + 66 + Math.sin(state.elapsed * 2.1) * 16;

            b.sparkTimer -= dt;
            if (b.sparkTimer <= 0) {
                b.sparkTimer = 2.9;
                const aim = Math.atan2(pl.y - b.y, pl.x - b.x);
                [-0.28, 0, 0.28].forEach((offset) => {
                    pushSpark(b.x, b.y + 18, aim + offset, 175, 1);
                });
                audio.playShoot();
            }

            b.dropTimer -= dt;
            if (b.dropTimer <= 0) {
                b.dropTimer = 6.0;
                const rx = bounds.left + 48 + Math.random() * Math.max(40, bounds.right - bounds.left - 96);
                const ry = bounds.top + (bounds.bottom - bounds.top) * (0.42 + Math.random() * 0.35);
                spawnWaterDrop(rx, ry);
            }

            if (Math.hypot(b.x - pl.x, b.y - pl.y) <= b.size * 0.45 + 24) {
                damagePlayer(1);
            }
        }

        // 8. 粒子特效更新
        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.ripples.length - 1; i >= 0; i--) {
            const rp = state.ripples[i];
            rp.life -= dt;
            const prog = 1 - Math.max(0, rp.life / rp.maxLife);
            rp.radius = 14 + (rp.maxRadius - 14) * prog;
            if (rp.life <= 0) state.ripples.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            const pp = state.popups[i];
            pp.life -= dt;
            pp.yOff -= 34 * dt;
            if (pp.life <= 0) state.popups.splice(i, 1);
        }

        // 9. 关卡过关检查
        if (!stCfg.hasBoss && state.extinguished >= state.goalFlames && state.rescued >= state.goalDucklings) {
            finishStageClear();
        }
        syncHud();
    }

    function drawContainedSprite(ctx, img, cx, cy, maxW, maxH, rotation = 0, flipX = false) {
        if (!imgReady(img)) return;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.save();
        ctx.translate(cx, cy);
        if (flipX) ctx.scale(-1, 1);
        if (rotation !== 0) ctx.rotate(rotation);
        ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width;
        const h = metrics.height;
        state.arenaW = w;
        state.arenaH = h;

        ctx.save();
        if (state.shakeTime > 0) {
            const amp = 4.2 * (state.shakeTime / 0.35);
            ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
        }

        if (imgReady(images.bgTown)) {
            const bg = images.bgTown;
            const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
            const dw = bg.naturalWidth * scale;
            const dh = bg.naturalHeight * scale;
            ctx.drawImage(bg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
        } else {
            ctx.fillStyle = "#0ea5e9";
            ctx.fillRect(0, 0, w, h);
        }

        const stCfg = getStageCfg(state.level);
        if (stCfg.tint) {
            ctx.fillStyle = stCfg.tint;
            ctx.fillRect(0, 0, w, h);
        }

        state.ripples.forEach((rp) => {
            const alpha = Math.max(0, rp.life / rp.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha * 0.85;
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        });

        state.ducklings.forEach((d) => {
            const bobY = Math.sin(state.elapsed * 4.5 + d.seed) * 3.5;
            ctx.save();
            ctx.fillStyle = "rgba(250, 204, 21, 0.34)";
            ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(d.x, d.y + bobY, 30, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            drawContainedSprite(ctx, images.duckling, d.x, d.y + bobY, d.size, d.size, 0);
            ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
            ctx.beginPath();
            ctx.roundRect(d.x - 20, d.y + bobY - 40, 40, 16, 8);
            ctx.fill();
            ctx.fillStyle = "#fde047";
            ctx.font = "800 10px 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("救我!", d.x, d.y + bobY - 32);
            ctx.restore();
        });

        state.waterDrops.forEach((wd) => {
            const pulse = 1 + Math.sin(state.elapsed * 6) * 0.08;
            ctx.save();
            ctx.fillStyle = "rgba(56, 189, 248, 0.32)";
            ctx.beginPath();
            ctx.arc(wd.x, wd.y, 26 * pulse, 0, Math.PI * 2);
            ctx.fill();
            drawContainedSprite(ctx, images.waterDrop, wd.x, wd.y, wd.size * pulse, wd.size * pulse, 0);
            ctx.restore();
        });

        state.flames.forEach((f) => {
            const bob = Math.sin(state.elapsed * 6 + f.seed) * 2.5;
            const img = f.kind === "big" ? images.fireBig : images.fireImp;
            ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
            ctx.beginPath();
            ctx.ellipse(f.x, f.y + f.size * 0.4, f.size * 0.34, f.size * 0.11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.save();
            if (f.hurtFlash > 0) ctx.globalAlpha = 0.7;
            drawContainedSprite(ctx, img, f.x, f.y + bob, f.size, f.size, Math.sin(state.elapsed * 5 + f.seed) * 0.06);
            ctx.restore();
            if (f.hp < f.maxHp) {
                const bw = f.size * 0.72;
                ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
                ctx.fillRect(f.x - bw * 0.5, f.y - f.size * 0.56, bw, 5);
                ctx.fillStyle = "#fb923c";
                ctx.fillRect(f.x - bw * 0.5, f.y - f.size * 0.56, bw * Math.max(0, f.hp / f.maxHp), 5);
            }
        });

        if (state.boss && state.boss.hp > 0) {
            const b = state.boss;
            ctx.save();
            ctx.fillStyle = "rgba(249, 115, 22, 0.26)";
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.size * 0.56, 0, Math.PI * 2);
            ctx.fill();
            if (b.hurtFlash > 0) ctx.globalAlpha = 0.72;
            drawContainedSprite(ctx, images.bossDragon, b.x, b.y, b.size, b.size, Math.sin(state.elapsed * 3) * 0.04, b.dir > 0);
            ctx.restore();
        }

        state.waterShots.forEach((ws) => {
            const sz = ws.triple ? 32 : 26;
            drawContainedSprite(ctx, images.projWater, ws.x, ws.y, sz, sz, ws.spin);
        });

        state.sparks.forEach((sp) => {
            drawContainedSprite(ctx, images.projSpark, sp.x, sp.y, 30, 30, sp.spin);
        });

        const pl = state.player;
        const flipFrog = Math.cos(pl.faceAngle) < -0.15;
        ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
        ctx.beginPath();
        ctx.ellipse(pl.x, pl.y + 28, 24, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        if (pl.invulnTimer > 0 && Math.floor(state.elapsed * 14) % 2 === 0) ctx.globalAlpha = 0.55;
        const frogSize = pl.cheerTimer > 0 ? 74 : 68;
        drawContainedSprite(ctx, images.frog, pl.x, pl.y, frogSize, frogSize, 0, flipFrog);
        ctx.restore();

        if (pl.shieldTimer > 0) {
            ctx.save();
            ctx.globalAlpha = 0.72;
            drawContainedSprite(ctx, images.vfxShield, pl.x, pl.y, 92, 92, state.elapsed * 1.6);
            ctx.restore();
        }

        state.bursts.forEach((bt) => {
            const alpha = Math.max(0, bt.life / bt.maxLife);
            const img = bt.kind === "explosion" ? images.vfxExplosion : images.vfxShield;
            const sz = bt.size * (1.28 - alpha * 0.28);
            ctx.save();
            ctx.globalAlpha = alpha * 0.9;
            drawContainedSprite(ctx, img, bt.x, bt.y, sz, sz, 0);
            ctx.restore();
        });

        state.popups.forEach((pp) => {
            const alpha = Math.max(0, Math.min(1, pp.life * 1.4));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = "900 15px 'PingFang SC', 'Microsoft YaHei', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(15, 23, 42, 0.88)";
            ctx.strokeText(pp.text, pp.x, pp.y + pp.yOff);
            ctx.fillStyle = pp.color;
            ctx.fillText(pp.text, pp.x, pp.y + pp.yOff);
            ctx.restore();
        });

        if (state.boss && state.boss.hp > 0) {
            const barW = Math.min(w - 36, 340);
            const barH = 24;
            const bx = (w - barW) * 0.5;
            const by = 48;
            const ratio = Math.max(0, state.boss.hp / state.boss.maxHp);
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
            ctx.strokeStyle = "#fb923c";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx, by, barW, barH, 12);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#f97316";
            ctx.beginPath();
            ctx.roundRect(bx + 5, by + 5, Math.max(8, (barW - 10) * ratio), barH - 10, 7);
            ctx.fill();

            ctx.fillStyle = "#ffffff";
            ctx.font = "800 11px 'PingFang SC', sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText("🐉 调皮火龙大王", bx + 10, by + barH * 0.5 + 0.5);
            ctx.textAlign = "right";
            ctx.fillText(`${Math.ceil(state.boss.hp)}/${state.boss.maxHp}`, bx + barW - 10, by + barH * 0.5 + 0.5);
            ctx.restore();
        }

        if (state.flashAlpha > 0) {
            ctx.save();
            ctx.globalAlpha = state.flashAlpha;
            ctx.fillStyle = state.flashColor;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }

        if (state.bannerTimer > 0 && state.bannerText) {
            const bw = Math.min(w - 28, 360);
            const bx = (w - bw) * 0.5;
            const by = Math.max(82, h * 0.22);
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 36, 18);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#e0f2fe";
            ctx.font = "800 14px 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(state.bannerText, w * 0.5, by + 18);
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

    Kit.createStudioBridge("frog-fire-rescue", audio, stage, {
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

    startBtn.addEventListener("click", () => startLevel(1, true));
    nextLevelBtn.addEventListener("click", () => startLevel(Math.min(STAGES.length, state.level + 1), false));
    replayBtn.addEventListener("click", () => startLevel(1, true));
    retryBtn.addEventListener("click", () => startLevel(state.level, false));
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
    restartFromPauseBtn.addEventListener("click", () => startLevel(state.level, false));

    setupLevel(1, true);
    syncDifficultyUi();
    syncHud();
    stage.start(
        (dt) => updateGame(dt),
        (ctx, metrics) => renderGame(ctx, metrics)
    );

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        enumerable: true,
        get() {
            const activeBoss = state.boss && state.boss.hp > 0 ? state.boss : null;
            return {
                phase: state.phase,
                level: state.level,
                stageName: state.stageName,
                difficulty: state.difficulty,
                hearts: state.hearts,
                combo: state.combo,
                score: state.score,
                highScore: state.highScore,
                extinguished: state.extinguished,
                goalFlames: state.goalFlames,
                rescued: state.rescued,
                goalDucklings: state.goalDucklings,
                bossActive: Boolean(activeBoss),
                bossHp: activeBoss ? Math.ceil(activeBoss.hp) : 0,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
