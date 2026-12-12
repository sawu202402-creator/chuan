/**
 * games/pvz2-garden/game.js - 《🌻 植物大战僵尸2：时空花园》
 * 全 AI 精绘 3D 儿童友好型植物塔防：
 * 1. 5x7 阳光草坪方格，兼容 iPad 分屏 (560x820) 与全屏 (1180x820)；
 * 2. 5 种植物（向日葵、豌豆射手、寒冰射手、火龙草、坚果墙）+ 铲除整理 + 每行割草机守护；
 * 3. 4 种搞怪卡通时空僵尸（普通、路障、神秘埃及、海盗港湾）跨越三大时空关卡；
 * 4. 🍃 能量豆大招（强化整排植物狂飙特技）& 🍒 樱桃炸弹（轰炸扎堆僵尸）。
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/pvz2-garden/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgLawn: `${ASSET_BASE}bg_lawn.webp`,
        plantSunflower: `${ASSET_BASE}plant_sunflower.png`,
        plantPeashooter: `${ASSET_BASE}plant_peashooter.png`,
        plantSnowpea: `${ASSET_BASE}plant_snowpea.png`,
        plantSnapdragon: `${ASSET_BASE}plant_snapdragon.png`,
        plantWallnut: `${ASSET_BASE}plant_wallnut.png`,
        zombieBasic: `${ASSET_BASE}zombie_basic.png`,
        zombieCone: `${ASSET_BASE}zombie_cone.png`,
        zombieEgypt: `${ASSET_BASE}zombie_egypt.png`,
        zombiePirate: `${ASSET_BASE}zombie_pirate.png`,
        itemSun: `${ASSET_BASE}item_sun.png`,
        itemPlantfood: `${ASSET_BASE}item_plantfood.png`,
        propMower: `${ASSET_BASE}prop_mower.png`,
        projPea: `${ASSET_BASE}proj_pea.png`,
        projIce: `${ASSET_BASE}proj_ice.png`,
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
    const seedDock = document.getElementById("seedDock");
    const startOverlay = document.getElementById("startOverlay");
    const clearOverlay = document.getElementById("clearOverlay");
    const retryOverlay = document.getElementById("retryOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");

    const stageNumText = document.getElementById("stageNumText");
    const worldNameText = document.getElementById("worldNameText");
    const sunText = document.getElementById("sunText");
    const foodText = document.getElementById("foodText");
    const waveText = document.getElementById("waveText");
    const scoreText = document.getElementById("scoreText");

    const startBtn = document.getElementById("startBtn");
    const nextStageBtn = document.getElementById("nextStageBtn");
    const retryBtn = document.getElementById("retryBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");
    const restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
    const diffPicker = document.getElementById("difficultyPicker");

    const clearTitle = document.getElementById("clearTitle");
    const clearSubtitle = document.getElementById("clearSubtitle");
    const finalStageText = document.getElementById("finalStageText");
    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");

    const ROWS = 5;
    const COLS = 7;
    const CHERRY_COOLDOWN = 18;

    const PLANT_DEFS = {
        sunflower: {
            name: "向日葵",
            cost: 50,
            cooldown: 5.0,
            hp: 90,
            imgKey: "plantSunflower",
            sunInterval: 7.5
        },
        peashooter: {
            name: "豌豆射手",
            cost: 100,
            cooldown: 4.5,
            hp: 100,
            imgKey: "plantPeashooter",
            fireInterval: 1.35,
            dmg: 24
        },
        snowpea: {
            name: "寒冰射手",
            cost: 150,
            cooldown: 6.0,
            hp: 100,
            imgKey: "plantSnowpea",
            fireInterval: 1.45,
            dmg: 24
        },
        snapdragon: {
            name: "火龙草",
            cost: 150,
            cooldown: 7.0,
            hp: 130,
            imgKey: "plantSnapdragon",
            fireInterval: 1.75,
            dmg: 38
        },
        wallnut: {
            name: "坚果墙",
            cost: 50,
            cooldown: 10.0,
            hp: 520,
            imgKey: "plantWallnut"
        }
    };

    const ZOMBIE_DEFS = {
        basic: { imgKey: "zombieBasic", hp: 110, speed: 22, dps: 22, score: 60 },
        cone: { imgKey: "zombieCone", hp: 210, speed: 21, dps: 24, score: 100 },
        egypt: { imgKey: "zombieEgypt", hp: 270, speed: 24, dps: 28, score: 140 },
        pirate: { imgKey: "zombiePirate", hp: 360, speed: 26, dps: 32, score: 190 }
    };

    const STAGES = [
        {
            stage: 1,
            worldName: "阳光草坪",
            totalZombies: 14,
            types: ["basic", "basic", "cone"],
            skyTint: null,
            spawnBase: 4.2,
            nextCta: "🚀 闯下一关：神秘埃及！"
        },
        {
            stage: 2,
            worldName: "神秘埃及",
            totalZombies: 20,
            types: ["basic", "cone", "egypt", "cone"],
            skyTint: "rgba(245, 158, 11, 0.14)",
            spawnBase: 3.6,
            nextCta: "🏴‍☠️ 闯最终关：海盗港湾！"
        },
        {
            stage: 3,
            worldName: "海盗港湾",
            totalZombies: 26,
            types: ["cone", "egypt", "pirate", "basic"],
            skyTint: "rgba(56, 189, 248, 0.12)",
            spawnBase: 3.1,
            nextCta: "🌟 再来一轮时空花园大挑战！"
        }
    ];

    const DIFFICULTY_CFG = {
        easy: { label: "🌷 阳光多", startSun: 225, skySunInterval: 5.2, speedMul: 0.85, hpMul: 0.85, spawnMul: 1.15 },
        normal: { label: "🌻 时空战", startSun: 175, skySunInterval: 6.5, speedMul: 1.0, hpMul: 1.0, spawnMul: 1.0 },
        master: { label: "🔥 僵尸潮", startSun: 150, skySunInterval: 7.4, speedMul: 1.18, hpMul: 1.18, spawnMul: 0.84 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("pvz2-garden");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: false,
        buttons: [
            { id: "plantfood", icon: "🍃", label: "能量豆大招", color: "#22c55e", size: "lg", key: "Space" },
            { id: "cherry", icon: "🍒", label: "樱桃炸弹", color: "#ef4444", size: "md", key: "KeyQ" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "lost"
        difficulty: "normal",
        stage: 1,
        worldName: "阳光草坪",
        sun: 175,
        plantFood: 1,
        maxPlantFood: 3,
        score: 0,
        highScore: storage.getHighScore(),
        selectedPlant: null,
        cooldowns: { sunflower: 0, peashooter: 0, snowpea: 0, snapdragon: 0, wallnut: 0 },
        cherryCd: 0,
        plants: [],
        zombies: [],
        projectiles: [],
        collectibles: [],
        vfx: [],
        mowers: [],
        zombiesTotal: 14,
        zombiesSpawned: 0,
        zombiesDefeated: 0,
        spawnTimer: 2.2,
        skySunTimer: 3.0,
        bannerText: "",
        bannerTimer: 0,
        flashAlpha: 0,
        flashColor: "#4ade80",
        shakeTime: 0,
        frameCount: 0,
        elapsed: 0,
        arenaW: 560,
        arenaH: 820,
        board: { x: 48, y: 128, w: 490, h: 550, cellW: 70, cellH: 110 }
    };

    function computeBoardRect(width, height) {
        const w = Math.max(320, width);
        const h = Math.max(420, height);
        const leftMargin = Math.max(44, Math.min(92, Math.round(w * 0.088)));
        const rightMargin = Math.max(14, Math.round(w * 0.028));
        const topMargin = w < 640 ? 116 : 128;
        const bottomMargin = w < 640 ? 106 : 122;

        const availW = Math.max(240, w - leftMargin - rightMargin);
        const availH = Math.max(220, h - topMargin - bottomMargin);

        let cellW = availW / COLS;
        let cellH = availH / ROWS;
        if (w < 640) {
            cellH = Math.min(cellH, cellW * 1.32);
        } else {
            cellW = Math.min(cellW, cellH * 1.18);
        }

        const boardW = cellW * COLS;
        const boardH = cellH * ROWS;
        const boardX = leftMargin + (availW - boardW) * 0.5;
        const boardY = topMargin + (availH - boardH) * 0.5;

        return { x: boardX, y: boardY, w: boardW, h: boardH, cellW, cellH };
    }

    function cellCenter(row, col) {
        const b = state.board;
        return {
            x: b.x + (col + 0.5) * b.cellW,
            y: b.y + (row + 0.5) * b.cellH
        };
    }

    function stageConfigFor(stageNum) {
        const idx = ((stageNum - 1) % STAGES.length + STAGES.length) % STAGES.length;
        return STAGES[idx];
    }

    function setBanner(text, duration = 2.4) {
        state.bannerText = text;
        state.bannerTimer = duration;
    }

    function spawnVfx(kind, x, y, scale = 1, duration = 0.55) {
        state.vfx.push({
            kind,
            x,
            y,
            scale,
            life: duration,
            maxLife: duration
        });
    }

    function plantAt(row, col) {
        return state.plants.find((p) => p.row === row && p.col === col && p.hp > 0);
    }

    function placePlant(type, row, col, free = false) {
        const def = PLANT_DEFS[type];
        if (!def) return null;
        if (!free && plantAt(row, col)) return null;
        const p = {
            id: `${type}_${row}_${col}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            row,
            col,
            hp: def.hp,
            maxHp: def.hp,
            armored: 0,
            actionTimer: type === "sunflower" ? 3.2 : 0.45,
            superBursts: 0,
            superTick: 0,
            animSeed: Math.random() * Math.PI * 2,
            hurtFlash: 0
        };
        state.plants.push(p);
        return p;
    }

    function buildStage(stageNum, resetScore) {
        const stCfg = stageConfigFor(stageNum);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        state.stage = stageNum;
        state.worldName = stCfg.worldName;
        state.sun = diffCfg.startSun;
        state.plantFood = Math.max(1, state.plantFood);
        if (resetScore) {
            state.score = 0;
            state.plantFood = 1;
        }
        state.selectedPlant = null;
        state.cooldowns = { sunflower: 0, peashooter: 0, snowpea: 0, snapdragon: 0, wallnut: 0 };
        state.cherryCd = 0;
        state.plants = [];
        state.zombies = [];
        state.projectiles = [];
        state.collectibles = [];
        state.vfx = [];
        state.mowers = [];
        for (let r = 0; r < ROWS; r++) {
            state.mowers.push({ row: r, active: true, state: "idle", xCol: -0.45 });
        }
        state.zombiesTotal = stCfg.totalZombies;
        state.zombiesSpawned = 0;
        state.zombiesDefeated = 0;
        state.spawnTimer = 2.0;
        state.skySunTimer = 2.4;
        state.bannerTimer = 0;
        state.flashAlpha = 0;

        // Starter sunflower so frame 1 is vibrant and generating sun
        placePlant("sunflower", 2, 0, true);
        syncSeedCards();
        syncSkillMeters();
        syncHud();
    }

    function startStage(stageNum, resetScore) {
        audio.unlock();
        audio.playButton();
        buildStage(stageNum, resetScore);
        state.phase = "playing";
        startOverlay.classList.add("is-hidden");
        clearOverlay.classList.add("is-hidden");
        retryOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        stage.resume();
        setBanner(`🌻 第 ${state.stage} 关·${state.worldName} 开始！`, 2.6);
        syncHud();
    }

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((chip) => {
            const active = chip.getAttribute("data-diff") === state.difficulty;
            chip.classList.toggle("is-selected", active);
            chip.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    function syncSeedCards() {
        if (!seedDock) return;
        seedDock.querySelectorAll(".seed-card").forEach((card) => {
            const key = card.getAttribute("data-plant");
            const isSelected = state.selectedPlant === key;
            card.classList.toggle("is-selected", isSelected);
            const veil = card.querySelector(".cd-veil");
            if (key === "shovel") {
                card.classList.remove("is-disabled");
                if (veil) veil.style.height = "0%";
                return;
            }
            const def = PLANT_DEFS[key];
            const cd = state.cooldowns[key] || 0;
            const cantAfford = !def || state.sun < def.cost;
            card.classList.toggle("is-disabled", cantAfford || cd > 0.05);
            if (veil && def) {
                const pct = cd > 0 ? Math.min(100, Math.round((cd / def.cooldown) * 100)) : 0;
                veil.style.height = `${pct}%`;
            }
        });
    }

    function syncSkillMeters() {
        controls.setCooldown("cherry", Math.max(0, state.cherryCd), CHERRY_COOLDOWN);
        controls.setCharge("plantfood", state.plantFood > 0 ? 1 : 0);
        controls.setCooldown("plantfood", state.plantFood > 0 ? 0 : 1, 1);
    }

    function syncHud() {
        stageNumText.textContent = String(state.stage);
        worldNameText.textContent = state.worldName;
        sunText.textContent = String(Math.floor(state.sun));
        foodText.textContent = String(state.plantFood);
        waveText.textContent = `${state.zombiesDefeated}/${state.zombiesTotal}`;
        scoreText.textContent = String(state.score);
    }

    function spawnCollectible(kind, x, y, targetY, value) {
        state.collectibles.push({
            kind,
            x,
            y,
            targetY,
            value,
            age: 0,
            maxAge: kind === "sun" ? 9.5 : 8.5,
            autoDelay: kind === "sun" ? 4.2 : 3.4,
            collecting: false
        });
    }

    function collectDrop(c) {
        if (c.collecting) return;
        c.collecting = true;
        audio.playPickup();
        if (c.kind === "sun") {
            state.sun = Math.min(999, state.sun + c.value);
            state.score += 10;
        } else {
            state.plantFood = Math.min(state.maxPlantFood, state.plantFood + 1);
            state.score += 35;
            setBanner("🍃 收集到能量豆！按绿色大按钮放大招！", 2.1);
        }
        if (state.score > state.highScore) {
            state.highScore = state.score;
            storage.saveHighScore(state.highScore);
        }
        syncSeedCards();
        syncSkillMeters();
        syncHud();
    }

    function spawnZombieWaveUnit() {
        const stCfg = stageConfigFor(state.stage);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const idx = state.zombiesSpawned;
        state.zombiesSpawned += 1;

        let type = stCfg.types[idx % stCfg.types.length];
        if (idx < 2 && state.stage === 1) type = "basic";
        if (idx === stCfg.totalZombies - 1 && state.stage >= 3) type = "pirate";

        const def = ZOMBIE_DEFS[type];
        const stageScale = 1 + (state.stage - 1) * 0.14;
        const hp = Math.round(def.hp * diffCfg.hpMul * stageScale);
        const row = Math.floor(Math.random() * ROWS);
        const dropsFood = idx % 4 === 2;

        state.zombies.push({
            id: `z_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            row,
            colPos: COLS + 0.35 + Math.random() * 0.25,
            hp,
            maxHp: hp,
            speedCols: (def.speed / 110) * diffCfg.speedMul * (1 + (state.stage - 1) * 0.06),
            dps: def.dps,
            score: def.score,
            dropsFood,
            chillTimer: 0,
            hurtFlash: 0,
            waddleSeed: Math.random() * Math.PI * 2,
            dead: false
        });
    }

    function damageZombie(z, dmg, applyChill = false, pushCols = 0) {
        if (!z || z.dead) return;
        z.hp -= dmg;
        z.hurtFlash = 0.16;
        if (applyChill) z.chillTimer = Math.max(z.chillTimer, 4.0);
        if (pushCols > 0) z.colPos = Math.min(COLS + 0.4, z.colPos + pushCols);
        if (z.hp <= 0) {
            z.dead = true;
            state.zombiesDefeated += 1;
            state.score += z.score;
            if (state.score > state.highScore) {
                state.highScore = state.score;
                storage.saveHighScore(state.highScore);
            }
            const b = state.board;
            const zx = b.x + Math.min(COLS, z.colPos) * b.cellW;
            const zy = b.y + (z.row + 0.5) * b.cellH;
            spawnVfx("explosion", zx, zy, 0.85, 0.42);
            if (z.dropsFood) {
                spawnCollectible("food", zx, zy - 12, zy + 10, 1);
            } else if (Math.random() < 0.25) {
                spawnCollectible("sun", zx, zy - 10, zy + 12, 25);
            }
            audio.playHit();
        }
    }

    function triggerPlantFoodSuper() {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.plantFood <= 0) {
            audio.playButton();
            setBanner("🍃 还没有能量豆，打倒发光僵尸就会掉落！", 1.8);
            return;
        }
        if (state.plants.length === 0) {
            audio.playButton();
            setBanner("🌱 先在草坪上种一颗植物吧！", 1.8);
            return;
        }

        state.plantFood -= 1;
        audio.playBigLaser();
        state.flashAlpha = 0.36;
        state.flashColor = "#4ade80";
        state.shakeTime = 0.28;
        setBanner("🍃 能量豆大招全开！", 2.2);

        // Find the most threatened row that actually has plants, or boost all plants
        let bestRow = -1;
        let minCol = Infinity;
        state.zombies.forEach((z) => {
            if (!z.dead && state.plants.some((p) => p.row === z.row) && z.colPos < minCol) {
                minCol = z.colPos;
                bestRow = z.row;
            }
        });
        const targets = bestRow >= 0 ? state.plants.filter((p) => p.row === bestRow) : state.plants;

        targets.forEach((p) => {
            const c = cellCenter(p.row, p.col);
            spawnVfx("shield", c.x, c.y, 1.15, 0.65);
            if (p.type === "sunflower") {
                for (let k = 0; k < 4; k++) {
                    spawnCollectible("sun", c.x + (k - 1.5) * 18, c.y - 12, c.y + 14, 25);
                }
            } else if (p.type === "peashooter") {
                p.superBursts = Math.max(p.superBursts, 14);
                p.superTick = 0;
            } else if (p.type === "snowpea") {
                p.superBursts = Math.max(p.superBursts, 10);
                p.superTick = 0;
                state.zombies.forEach((z) => {
                    if (!z.dead && z.row === p.row) damageZombie(z, 65, true, 0.55);
                });
            } else if (p.type === "snapdragon") {
                spawnVfx("explosion", c.x + state.board.cellW * 1.1, c.y, 2.2, 0.72);
                audio.playExplosion();
                state.zombies.forEach((z) => {
                    if (!z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.3 && z.colPos <= p.col + 3.2) {
                        damageZombie(z, 190, false, 0.25);
                    }
                });
            } else if (p.type === "wallnut") {
                p.armored = 520;
                p.hp = p.maxHp;
                audio.playShield();
            }
        });

        syncSkillMeters();
        syncHud();
    }

    function triggerCherryBomb() {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.cherryCd > 0) {
            audio.playButton();
            return;
        }
        state.cherryCd = CHERRY_COOLDOWN;
        audio.playExplosion();
        state.flashAlpha = 0.42;
        state.flashColor = "#fb7185";
        state.shakeTime = 0.35;

        let targetRow = 2;
        let targetCol = 4.5;
        let bestCount = -1;
        state.zombies.forEach((z) => {
            if (z.dead) return;
            let count = 0;
            state.zombies.forEach((o) => {
                if (!o.dead && Math.abs(o.row - z.row) <= 1 && Math.abs(o.colPos - z.colPos) <= 1.6) count += 1;
            });
            if (count > bestCount) {
                bestCount = count;
                targetRow = z.row;
                targetCol = Math.max(0.5, Math.min(COLS - 0.5, z.colPos));
            }
        });

        const b = state.board;
        const bx = b.x + targetCol * b.cellW;
        const by = b.y + (targetRow + 0.5) * b.cellH;
        spawnVfx("explosion", bx, by, 2.5, 0.78);
        setBanner("🍒 樱桃炸弹大轰炸！", 2.0);

        state.zombies.forEach((z) => {
            if (!z.dead && Math.abs(z.row - targetRow) <= 1 && Math.abs(z.colPos - targetCol) <= 1.75) {
                damageZombie(z, 270, false, 0.2);
            }
        });

        syncSkillMeters();
        syncHud();
    }

    controls.onButtonPress("plantfood", triggerPlantFoodSuper);
    controls.onButtonPress("cherry", triggerCherryBomb);

    if (seedDock) {
        seedDock.querySelectorAll(".seed-card").forEach((card) => {
            card.addEventListener("click", (e) => {
                e.stopPropagation();
                audio.unlock();
                if (state.phase !== "playing" || stage.isPaused()) return;
                const key = card.getAttribute("data-plant");
                if (key !== "shovel") {
                    const def = PLANT_DEFS[key];
                    if (!def || state.sun < def.cost || (state.cooldowns[key] || 0) > 0.05) {
                        audio.playHurt();
                        return;
                    }
                }
                audio.playButton();
                state.selectedPlant = state.selectedPlant === key ? null : key;
                syncSeedCards();
            });
        });
    }

    canvas.addEventListener("pointerdown", (e) => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;

        // 1. Check drops (sun & plant food) first with generous radius
        for (let i = state.collectibles.length - 1; i >= 0; i--) {
            const c = state.collectibles[i];
            if (!c.collecting && Math.hypot(px - c.x, py - c.y) <= 58) {
                collectDrop(c);
                return;
            }
        }

        // 2. Check lawn grid interaction
        const b = state.board;
        if (px < b.x || px > b.x + b.w || py < b.y || py > b.y + b.h) return;
        const col = Math.max(0, Math.min(COLS - 1, Math.floor((px - b.x) / b.cellW)));
        const row = Math.max(0, Math.min(ROWS - 1, Math.floor((py - b.y) / b.cellH)));
        const existing = plantAt(row, col);

        if (state.selectedPlant === "shovel") {
            if (existing) {
                existing.hp = 0;
                state.plants = state.plants.filter((p) => p.hp > 0);
                audio.playButton();
                state.selectedPlant = null;
                syncSeedCards();
            }
            return;
        }

        if (state.selectedPlant) {
            const key = state.selectedPlant;
            const def = PLANT_DEFS[key];
            if (!def || existing || state.sun < def.cost || (state.cooldowns[key] || 0) > 0.05) {
                audio.playHurt();
                return;
            }
            state.sun -= def.cost;
            state.cooldowns[key] = def.cooldown;
            placePlant(key, row, col, false);
            state.score += 15;
            const center = cellCenter(row, col);
            spawnVfx("shield", center.x, center.y, 0.72, 0.32);
            audio.playButton();
            state.selectedPlant = null;
            syncSeedCards();
            syncHud();
        }
    });

    function finishStageClear() {
        state.phase = "cleared";
        const stCfg = stageConfigFor(state.stage);
        const nextCfg = stageConfigFor(state.stage + 1);
        clearTitle.textContent = state.stage >= STAGES.length
            ? "👑 时空花园全通关大英雄！"
            : `🎉 第 ${state.stage} 关·${stCfg.worldName} 守卫成功！`;
        clearSubtitle.textContent = state.stage >= STAGES.length
            ? "太棒了川川！阳光草坪、神秘埃及和海盗港湾的僵尸全被你打跑啦！"
            : `植物小分队太厉害啦！下一站将前往【${nextCfg.worldName}】继续冒险！`;
        finalStageText.textContent = `第${state.stage}关`;
        finalScoreText.textContent = String(state.score);
        finalHighScoreText.textContent = String(state.highScore);
        nextStageBtn.textContent = stCfg.nextCta;
        audio.playLevelUp();
        clearOverlay.classList.remove("is-hidden");
    }

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;

        if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
        if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
        if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

        // Cooldowns
        let cdDirty = false;
        Object.keys(state.cooldowns).forEach((k) => {
            if (state.cooldowns[k] > 0) {
                state.cooldowns[k] = Math.max(0, state.cooldowns[k] - dt);
                cdDirty = true;
            }
        });
        if (state.cherryCd > 0) state.cherryCd = Math.max(0, state.cherryCd - dt);
        if (cdDirty || state.frameCount % 6 === 0) {
            syncSeedCards();
            syncSkillMeters();
        }

        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const stCfg = stageConfigFor(state.stage);

        // Sky sun drops
        state.skySunTimer -= dt;
        if (state.skySunTimer <= 0) {
            state.skySunTimer = diffCfg.skySunInterval;
            const col = 0.6 + Math.random() * (COLS - 1.2);
            const row = 0.5 + Math.random() * (ROWS - 1.0);
            const b = state.board;
            spawnCollectible("sun", b.x + col * b.cellW, b.y - 18, b.y + row * b.cellH, 25);
        }

        // Zombie spawning
        if (state.zombiesSpawned < state.zombiesTotal) {
            state.spawnTimer -= dt;
            if (state.spawnTimer <= 0) {
                spawnZombieWaveUnit();
                const progress = state.zombiesSpawned / state.zombiesTotal;
                const pacing = Math.max(1.35, stCfg.spawnBase * diffCfg.spawnMul * (1 - progress * 0.35));
                state.spawnTimer = pacing;
            }
        }

        // Update collectibles (gentle fall + auto collect after brief stay for friendly UX)
        for (let i = state.collectibles.length - 1; i >= 0; i--) {
            const c = state.collectibles[i];
            c.age += dt;
            if (c.y < c.targetY) {
                c.y = Math.min(c.targetY, c.y + dt * 95);
            }
            if (!c.collecting && c.age >= c.autoDelay) {
                collectDrop(c);
            }
            if (c.collecting || c.age >= c.maxAge) {
                state.collectibles.splice(i, 1);
            }
        }

        // Update plants
        for (let i = state.plants.length - 1; i >= 0; i--) {
            const p = state.plants[i];
            if (p.hp <= 0) continue;
            if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt);
            const def = PLANT_DEFS[p.type];
            const center = cellCenter(p.row, p.col);

            // Plant food turbo bursts
            if (p.superBursts > 0) {
                p.superTick -= dt;
                if (p.superTick <= 0) {
                    p.superTick = 0.085;
                    p.superBursts -= 1;
                    state.projectiles.push({
                        kind: p.type === "snowpea" ? "ice" : "pea",
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 5.4,
                        dmg: 28,
                        chill: p.type === "snowpea"
                    });
                    audio.playShoot();
                }
            }

            if (p.type === "sunflower") {
                p.actionTimer -= dt;
                if (p.actionTimer <= 0) {
                    p.actionTimer = def.sunInterval;
                    spawnCollectible("sun", center.x + (Math.random() - 0.5) * 20, center.y - 18, center.y + 12, 25);
                }
            } else if (p.type === "peashooter" || p.type === "snowpea") {
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: p.type === "snowpea" ? "ice" : "pea",
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 4.5,
                        dmg: def.dmg,
                        chill: p.type === "snowpea"
                    });
                    audio.playShoot();
                }
            } else if (p.type === "snapdragon") {
                const targets = state.zombies.filter(
                    (z) => !z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.25 && z.colPos <= p.col + 2.45
                );
                p.actionTimer -= dt;
                if (targets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const fx = center.x + state.board.cellW * 1.1;
                    spawnVfx("explosion", fx, center.y, 1.35, 0.44);
                    audio.playExplosion();
                    targets.forEach((z) => damageZombie(z, def.dmg, false, 0));
                }
            }
        }
        state.plants = state.plants.filter((p) => p.hp > 0);

        // Update projectiles
        for (let i = state.projectiles.length - 1; i >= 0; i--) {
            const pr = state.projectiles[i];
            pr.colPos += pr.speedCols * dt;
            let hitTarget = null;
            let bestCol = Infinity;
            for (const z of state.zombies) {
                if (!z.dead && z.row === pr.row && Math.abs(z.colPos - pr.colPos) < 0.36 && z.colPos < bestCol) {
                    bestCol = z.colPos;
                    hitTarget = z;
                }
            }
            if (hitTarget) {
                damageZombie(hitTarget, pr.dmg, pr.chill, 0);
                state.projectiles.splice(i, 1);
            } else if (pr.colPos > COLS + 0.8) {
                state.projectiles.splice(i, 1);
            }
        }

        // Update zombies
        for (let i = state.zombies.length - 1; i >= 0; i--) {
            const z = state.zombies[i];
            if (z.dead) continue;
            if (z.hurtFlash > 0) z.hurtFlash = Math.max(0, z.hurtFlash - dt);
            if (z.chillTimer > 0) z.chillTimer = Math.max(0, z.chillTimer - dt);

            const blocker = state.plants.find(
                (p) => p.hp > 0 && p.row === z.row && z.colPos >= p.col - 0.15 && z.colPos <= p.col + 0.55
            );
            if (blocker) {
                const dmg = z.dps * (z.chillTimer > 0 ? 0.6 : 1) * dt;
                if (blocker.armored > 0) {
                    blocker.armored = Math.max(0, blocker.armored - dmg);
                } else {
                    blocker.hp -= dmg;
                }
                blocker.hurtFlash = 0.12;
                if (blocker.hp <= 0) {
                    audio.playHurt();
                }
            } else {
                const moveMul = z.chillTimer > 0 ? 0.5 : 1.0;
                z.colPos -= z.speedCols * moveMul * dt;
            }

            // Lawnmower check at left border
            if (z.colPos <= -0.05) {
                const mower = state.mowers[z.row];
                if (mower && mower.active && mower.state === "idle") {
                    mower.state = "running";
                    audio.playExplosion();
                    setBanner("🚜 割草机启动！扫平这一整行僵尸！", 2.0);
                } else if (!mower || !mower.active) {
                    state.phase = "lost";
                    audio.playHurt();
                    retryOverlay.classList.remove("is-hidden");
                    syncHud();
                    return;
                }
            }
        }
        state.zombies = state.zombies.filter((z) => !z.dead);

        // Update running mowers
        state.mowers.forEach((m) => {
            if (!m.active || m.state !== "running") return;
            m.xCol += 5.8 * dt;
            state.zombies.forEach((z) => {
                if (!z.dead && z.row === m.row && z.colPos <= m.xCol + 0.55) {
                    damageZombie(z, 9999, false, 0);
                }
            });
            if (m.xCol > COLS + 0.8) {
                m.active = false;
                m.state = "used";
            }
        });
        state.zombies = state.zombies.filter((z) => !z.dead);

        // VFX lifetime
        for (let i = state.vfx.length - 1; i >= 0; i--) {
            state.vfx[i].life -= dt;
            if (state.vfx[i].life <= 0) state.vfx.splice(i, 1);
        }

        if (state.zombiesSpawned >= state.zombiesTotal && state.zombies.length === 0) {
            finishStageClear();
        }
        syncHud();
    }

    function drawContainedSprite(ctx, img, cx, cy, maxW, maxH, rotation = 0) {
        if (!imgReady(img)) return;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.save();
        ctx.translate(cx, cy);
        if (rotation !== 0) ctx.rotate(rotation);
        ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width;
        const h = metrics.height;
        state.arenaW = w;
        state.arenaH = h;
        state.board = computeBoardRect(w, h);
        const b = state.board;

        ctx.save();
        if (state.shakeTime > 0) {
            const amp = 4.5 * (state.shakeTime / 0.35);
            ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
        }

        // 1. Cover-fit AI lawn backdrop
        if (imgReady(images.bgLawn)) {
            const bg = images.bgLawn;
            const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
            const dw = bg.naturalWidth * scale;
            const dh = bg.naturalHeight * scale;
            ctx.drawImage(bg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
        } else {
            ctx.fillStyle = "#166534";
            ctx.fillRect(0, 0, w, h);
        }

        // Subtle world mood tint
        const stCfg = stageConfigFor(state.stage);
        if (stCfg.skyTint) {
            ctx.fillStyle = stCfg.skyTint;
            ctx.fillRect(0, 0, w, h);
        }

        // 2. Interactive 5x7 lawn grid tiles
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const tx = b.x + c * b.cellW;
                const ty = b.y + r * b.cellH;
                const even = (r + c) % 2 === 0;
                ctx.fillStyle = even ? "rgba(255, 255, 255, 0.08)" : "rgba(6, 78, 59, 0.10)";
                ctx.fillRect(tx + 1.5, ty + 1.5, b.cellW - 3, b.cellH - 3);
                if (state.selectedPlant && state.phase === "playing") {
                    const occupied = Boolean(plantAt(r, c));
                    if (state.selectedPlant === "shovel" && occupied) {
                        ctx.strokeStyle = "rgba(248, 113, 113, 0.78)";
                        ctx.lineWidth = 2;
                        ctx.strokeRect(tx + 3, ty + 3, b.cellW - 6, b.cellH - 6);
                    } else if (state.selectedPlant !== "shovel" && !occupied) {
                        ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
                        ctx.lineWidth = 1.5;
                        ctx.strokeRect(tx + 3, ty + 3, b.cellW - 6, b.cellH - 6);
                    }
                }
            }
        }

        // 3. Lawnmowers on left edge
        const unitSize = Math.min(b.cellW * 0.92, b.cellH * 0.86);
        state.mowers.forEach((m) => {
            if (!m.active) return;
            const mx = b.x + m.xCol * b.cellW;
            const my = b.y + (m.row + 0.56) * b.cellH;
            drawContainedSprite(ctx, images.propMower, mx, my, unitSize * 0.84, unitSize * 0.84, 0);
        });

        // 4. Plants
        state.plants.forEach((p) => {
            const def = PLANT_DEFS[p.type];
            const center = cellCenter(p.row, p.col);
            const bobY = Math.sin(state.elapsed * 3.2 + p.animSeed) * 2.4;
            ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
            ctx.beginPath();
            ctx.ellipse(center.x, center.y + unitSize * 0.36, unitSize * 0.3, unitSize * 0.1, 0, 0, Math.PI * 2);
            ctx.fill();

            if (p.hurtFlash > 0) ctx.globalAlpha = 0.72;
            drawContainedSprite(ctx, images[def.imgKey], center.x, center.y + bobY, unitSize * 0.94, unitSize * 0.94, 0);
            ctx.globalAlpha = 1;

            if (p.armored > 0) {
                ctx.globalAlpha = 0.72;
                drawContainedSprite(ctx, images.vfxShield, center.x, center.y, unitSize * 1.05, unitSize * 1.05, 0);
                ctx.globalAlpha = 1;
            }
            if (p.hp < p.maxHp) {
                const ratio = Math.max(0, p.hp / p.maxHp);
                const bw = unitSize * 0.68;
                ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
                ctx.fillRect(center.x - bw * 0.5, center.y + unitSize * 0.4, bw, 5);
                ctx.fillStyle = ratio > 0.4 ? "#4ade80" : "#f87171";
                ctx.fillRect(center.x - bw * 0.5, center.y + unitSize * 0.4, bw * ratio, 5);
            }
        });

        // 5. Projectiles
        state.projectiles.forEach((pr) => {
            const px = b.x + (pr.colPos + 0.5) * b.cellW;
            const py = b.y + (pr.row + 0.45) * b.cellH;
            const pSize = Math.max(20, unitSize * 0.38);
            const pImg = pr.kind === "ice" ? images.projIce : images.projPea;
            drawContainedSprite(ctx, pImg, px, py, pSize, pSize, 0);
        });

        // 6. Zombies (sorted gently by row)
        state.zombies.forEach((z) => {
            const def = ZOMBIE_DEFS[z.type];
            const zx = b.x + (z.colPos + 0.5) * b.cellW;
            const zy = b.y + (z.row + 0.48) * b.cellH;
            const rot = Math.sin(state.elapsed * (z.chillTimer > 0 ? 3.2 : 6.0) + z.waddleSeed) * 0.06;

            if (z.dropsFood) {
                ctx.save();
                ctx.fillStyle = "rgba(74, 222, 128, 0.36)";
                ctx.beginPath();
                ctx.ellipse(zx, zy + unitSize * 0.35, unitSize * 0.4, unitSize * 0.14, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else {
                ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
                ctx.beginPath();
                ctx.ellipse(zx, zy + unitSize * 0.36, unitSize * 0.32, unitSize * 0.1, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            if (z.hurtFlash > 0) ctx.globalAlpha = 0.72;
            drawContainedSprite(ctx, images[def.imgKey], zx, zy, unitSize * 1.02, unitSize * 1.02, rot);
            ctx.globalAlpha = 1;

            if (z.chillTimer > 0) {
                ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
                ctx.beginPath();
                ctx.arc(zx, zy, unitSize * 0.42, 0, Math.PI * 2);
                ctx.fill();
            }

            if (z.hp < z.maxHp) {
                const ratio = Math.max(0, z.hp / z.maxHp);
                const bw = unitSize * 0.7;
                ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
                ctx.fillRect(zx - bw * 0.5, zy - unitSize * 0.52, bw, 5);
                ctx.fillStyle = z.chillTimer > 0 ? "#38bdf8" : "#facc15";
                ctx.fillRect(zx - bw * 0.5, zy - unitSize * 0.52, bw * ratio, 5);
            }
        });

        // 7. Collectibles (Sun & Plant Food)
        state.collectibles.forEach((c) => {
            const pulse = 1 + Math.sin(state.elapsed * 5) * 0.08;
            const cImg = c.kind === "sun" ? images.itemSun : images.itemPlantfood;
            const cSize = Math.max(38, unitSize * 0.72) * pulse;
            drawContainedSprite(ctx, cImg, c.x, c.y, cSize, cSize, 0);
        });

        // 8. VFX layers
        state.vfx.forEach((v) => {
            const alpha = Math.max(0, v.life / v.maxLife);
            const vImg = v.kind === "shield" ? images.vfxShield : images.vfxExplosion;
            const sz = unitSize * v.scale * (1.25 - alpha * 0.25);
            ctx.save();
            ctx.globalAlpha = alpha * 0.92;
            drawContainedSprite(ctx, vImg, v.x, v.y, sz, sz, 0);
            ctx.restore();
        });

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
            const by = Math.max(b.y - 6, h * 0.44);
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
            ctx.strokeStyle = "#facc15";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 36, 18);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#fef08a";
            ctx.font = "800 14px 'PingFang SC', 'Microsoft YaHei', sans-serif";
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

    Kit.createStudioBridge("pvz2-garden", audio, stage, {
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

    startBtn.addEventListener("click", () => startStage(1, true));
    nextStageBtn.addEventListener("click", () => startStage(state.stage + 1, false));
    retryBtn.addEventListener("click", () => startStage(state.stage, false));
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
    restartFromPauseBtn.addEventListener("click", () => startStage(state.stage, false));

    buildStage(1, true);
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
                stage: state.stage,
                worldName: state.worldName,
                difficulty: state.difficulty,
                sun: Math.floor(state.sun),
                plantFood: state.plantFood,
                score: state.score,
                highScore: state.highScore,
                plantsCount: state.plants.length,
                zombiesRemaining: Math.max(0, state.zombiesTotal - state.zombiesDefeated),
                activeZombies: state.zombies.length,
                mowersLeft: state.mowers.filter((m) => m.active).length,
                selectedPlant: state.selectedPlant,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
