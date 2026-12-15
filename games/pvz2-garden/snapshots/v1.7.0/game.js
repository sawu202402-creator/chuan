/**
 * games/pvz2-garden/game.js - 《🌻 植物大战僵尸2：时空花园》 v1.7.0
 * 全 AI 精绘 3D 儿童友好型植物塔防：
 * 1. 5x7 阳光草坪方格，兼容 iPad 分屏 (9x3 卡槽 <=1120px) 与宽屏 (14x2 卡槽 >1120px)；
 * 2. 26 种全 AI 精绘植物：向日葵、双子向日葵、回旋镖、星星果、玉米投手、机枪豌豆、仙人掌、火爆辣椒、高坚果、豌豆射手、双发射手、寒冰射手、激光豆、闪电草、火龙草、爆炸瓜、捕蝶花、冰冻生菜、土豆雷、地刺草、坚果墙、火焰莲、三线射手、冰西瓜、椰子加农炮、菜问 + 铲除 + 5 台割草机；
 * 3. 12 种搞怪卡通时空僵尸 + 强化版僵尸博士大机甲 Boss 跨越四大时空关卡；
 * 4. 🍃 能量豆大招（全 26 种植物各自专属爆发特技）& 🍒 樱桃炸弹（轰炸扎堆僵尸）。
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
        plantTwinsunflower: `${ASSET_BASE}plant_twinsunflower.png`,
        plantPeashooter: `${ASSET_BASE}plant_peashooter.png`,
        plantRepeater: `${ASSET_BASE}plant_repeater.png`,
        plantSnowpea: `${ASSET_BASE}plant_snowpea.png`,
        plantLaserbean: `${ASSET_BASE}plant_laserbean.png`,
        plantBloomerang: `${ASSET_BASE}plant_bloomerang_v2.png`,
        plantStarfruit: `${ASSET_BASE}plant_starfruit.png`,
        plantKernelpult: `${ASSET_BASE}plant_kernelpult.png`,
        plantGatlingpea: `${ASSET_BASE}plant_gatlingpea.png`,
        plantCactus: `${ASSET_BASE}plant_cactus.png`,
        plantJalapeno: `${ASSET_BASE}plant_jalapeno.png`,
        plantTallnut: `${ASSET_BASE}plant_tallnut.png`,
        plantLightningreed: `${ASSET_BASE}plant_lightningreed.png`,
        plantSnapdragon: `${ASSET_BASE}plant_snapdragon.png`,
        plantMelonpult: `${ASSET_BASE}plant_melonpult.png`,
        plantChomper: `${ASSET_BASE}plant_chomper.png`,
        plantIceberg: `${ASSET_BASE}plant_iceberg.png`,
        plantPotatomine: `${ASSET_BASE}plant_potatomine.png`,
        plantSpikeweed: `${ASSET_BASE}plant_spikeweed.png`,
        plantWallnut: `${ASSET_BASE}plant_wallnut.png`,
        plantFirelotus: `${ASSET_BASE}plant_firelotus.png`,
        plantThreepeater: `${ASSET_BASE}plant_threepeater.png`,
        plantWintermelon: `${ASSET_BASE}plant_wintermelon.png`,
        plantCoconutcannon: `${ASSET_BASE}plant_coconutcannon.png`,
        plantBonkchoy: `${ASSET_BASE}plant_bonkchoy.png`,
        zombieBasic: `${ASSET_BASE}zombie_basic.png`,
        zombieCone: `${ASSET_BASE}zombie_cone.png`,
        zombieEgypt: `${ASSET_BASE}zombie_egypt.png`,
        zombiePirate: `${ASSET_BASE}zombie_pirate.png`,
        zombieBucket: `${ASSET_BASE}zombie_bucket.png`,
        zombieBalloon: `${ASSET_BASE}zombie_balloon.png`,
        zombieFootball: `${ASSET_BASE}zombie_football.png`,
        zombieCowboy: `${ASSET_BASE}zombie_cowboy.png`,
        zombiePolevaulter: `${ASSET_BASE}zombie_polevaulter.png`,
        zombieWizard: `${ASSET_BASE}zombie_wizard.png`,
        zombieGargantuar: `${ASSET_BASE}zombie_gargantuar.png`,
        zombieMech: `${ASSET_BASE}zombie_mech.png`,
        bossZomboss: `${ASSET_BASE}boss_zomboss.png`,
        itemSun: `${ASSET_BASE}item_sun.png`,
        itemPlantfood: `${ASSET_BASE}item_plantfood.png`,
        propMower: `${ASSET_BASE}prop_mower.png`,
        projPea: `${ASSET_BASE}proj_pea.png`,
        projIce: `${ASSET_BASE}proj_ice.png`,
        projMelon: `${ASSET_BASE}proj_melon.png`,
        projBoomerang: `${ASSET_BASE}proj_boomerang.png`,
        projFireball: `${ASSET_BASE}proj_fireball.png`,
        projWintermelon: `${ASSET_BASE}proj_wintermelon.png`,
        projCoconut: `${ASSET_BASE}proj_coconut.png`,
        projStar: `${ASSET_BASE}proj_star.png`,
        projButter: `${ASSET_BASE}proj_butter.png`,
        projThorn: `${ASSET_BASE}proj_thorn.png`,
        projBossOrb: `${ASSET_BASE}proj_boss_orb.png`,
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
    const CHERRY_COOLDOWN = 11;

    const PLANT_DEFS = {
        sunflower: {
            name: "向日葵",
            cost: 50,
            cooldown: 3.0,
            hp: 140,
            imgKey: "plantSunflower",
            sunInterval: 5.5
        },
        twinsunflower: {
            name: "双子向日葵",
            cost: 125,
            cooldown: 4.5,
            hp: 160,
            imgKey: "plantTwinsunflower",
            sunInterval: 5.8
        },
        peashooter: {
            name: "豌豆射手",
            cost: 100,
            cooldown: 2.5,
            hp: 150,
            imgKey: "plantPeashooter",
            fireInterval: 0.95,
            dmg: 42
        },
        repeater: {
            name: "双发射手",
            cost: 175,
            cooldown: 3.2,
            hp: 170,
            imgKey: "plantRepeater",
            fireInterval: 1.0,
            dmg: 42
        },
        snowpea: {
            name: "寒冰射手",
            cost: 125,
            cooldown: 3.5,
            hp: 150,
            imgKey: "plantSnowpea",
            fireInterval: 1.0,
            dmg: 42
        },
        laserbean: {
            name: "激光豆",
            cost: 175,
            cooldown: 3.8,
            hp: 170,
            imgKey: "plantLaserbean",
            fireInterval: 1.45,
            dmg: 78
        },
        bloomerang: {
            name: "回旋镖射手",
            cost: 125,
            cooldown: 2.8,
            hp: 180,
            imgKey: "plantBloomerang",
            fireInterval: 1.05,
            dmg: 58
        },
        lightningreed: {
            name: "闪电草",
            cost: 100,
            cooldown: 3.2,
            hp: 150,
            imgKey: "plantLightningreed",
            fireInterval: 1.05,
            dmg: 42
        },
        snapdragon: {
            name: "火龙草",
            cost: 125,
            cooldown: 3.8,
            hp: 220,
            imgKey: "plantSnapdragon",
            fireInterval: 1.2,
            dmg: 72
        },
        melonpult: {
            name: "爆炸瓜",
            cost: 200,
            cooldown: 4.5,
            hp: 180,
            imgKey: "plantMelonpult",
            fireInterval: 1.6,
            dmg: 115,
            splashDmg: 75
        },
        chomper: {
            name: "捕蝶花",
            cost: 125,
            cooldown: 4.0,
            hp: 240,
            imgKey: "plantChomper",
            chewDuration: 3.2,
            chompDmg: 650
        },
        iceberg: {
            name: "冰冻生菜",
            cost: 0,
            cooldown: 6.5,
            hp: 110,
            imgKey: "plantIceberg",
            freezeDuration: 7.0
        },
        potatomine: {
            name: "土豆雷",
            cost: 25,
            cooldown: 4.5,
            hp: 120,
            imgKey: "plantPotatomine",
            armDuration: 1.5,
            blastDmg: 520
        },
        spikeweed: {
            name: "地刺草",
            cost: 75,
            cooldown: 3.5,
            hp: 420,
            imgKey: "plantSpikeweed",
            dps: 68,
            heavyDps: 95
        },
        wallnut: {
            name: "坚果墙",
            cost: 50,
            cooldown: 5.0,
            hp: 900,
            imgKey: "plantWallnut"
        },
        firelotus: {
            name: "火焰莲",
            cost: 175,
            cooldown: 3.5,
            hp: 180,
            imgKey: "plantFirelotus",
            fireInterval: 1.15,
            dmg: 72,
            splashDmg: 40
        },
        threepeater: {
            name: "三线射手",
            cost: 225,
            cooldown: 4.0,
            hp: 180,
            imgKey: "plantThreepeater",
            fireInterval: 1.05,
            dmg: 44
        },
        wintermelon: {
            name: "冰西瓜",
            cost: 250,
            cooldown: 4.8,
            hp: 200,
            imgKey: "plantWintermelon",
            fireInterval: 1.75,
            dmg: 145,
            splashDmg: 95
        },
        coconutcannon: {
            name: "椰子加农炮",
            cost: 225,
            cooldown: 5.0,
            hp: 240,
            imgKey: "plantCoconutcannon",
            fireInterval: 2.6,
            dmg: 220,
            splashDmg: 110
        },
        bonkchoy: {
            name: "菜问",
            cost: 125,
            cooldown: 3.2,
            hp: 340,
            imgKey: "plantBonkchoy",
            fireInterval: 0.34,
            dmg: 46
        },
        starfruit: {
            name: "星星果",
            cost: 150,
            cooldown: 3.4,
            hp: 170,
            imgKey: "plantStarfruit",
            fireInterval: 1.25,
            dmg: 52
        },
        kernelpult: {
            name: "玉米投手",
            cost: 100,
            cooldown: 3.0,
            hp: 165,
            imgKey: "plantKernelpult",
            fireInterval: 1.35,
            dmg: 46,
            butterDmg: 75,
            butterStun: 2.6
        },
        gatlingpea: {
            name: "机枪豌豆",
            cost: 250,
            cooldown: 4.5,
            hp: 210,
            imgKey: "plantGatlingpea",
            fireInterval: 1.05,
            dmg: 44
        },
        cactus: {
            name: "仙人掌",
            cost: 125,
            cooldown: 3.2,
            hp: 195,
            imgKey: "plantCactus",
            fireInterval: 1.05,
            dmg: 58
        },
        jalapeno: {
            name: "火爆辣椒",
            cost: 125,
            cooldown: 7.5,
            hp: 260,
            imgKey: "plantJalapeno",
            blastDmg: 720
        },
        tallnut: {
            name: "高坚果",
            cost: 100,
            cooldown: 6.0,
            hp: 1800,
            imgKey: "plantTallnut"
        }
    };

    function createEmptyCooldowns() {
        return {
            sunflower: 0,
            twinsunflower: 0,
            peashooter: 0,
            repeater: 0,
            snowpea: 0,
            laserbean: 0,
            bloomerang: 0,
            starfruit: 0,
            kernelpult: 0,
            gatlingpea: 0,
            cactus: 0,
            jalapeno: 0,
            tallnut: 0,
            lightningreed: 0,
            snapdragon: 0,
            melonpult: 0,
            chomper: 0,
            iceberg: 0,
            potatomine: 0,
            spikeweed: 0,
            wallnut: 0,
            firelotus: 0,
            threepeater: 0,
            wintermelon: 0,
            coconutcannon: 0,
            bonkchoy: 0
        };
    }

    const ZOMBIE_DEFS = {
        basic: { imgKey: "zombieBasic", hp: 85, speed: 17, dps: 14, score: 60 },
        cone: { imgKey: "zombieCone", hp: 150, speed: 16, dps: 16, score: 100 },
        egypt: { imgKey: "zombieEgypt", hp: 195, speed: 18, dps: 18, score: 140 },
        pirate: { imgKey: "zombiePirate", hp: 240, speed: 19, dps: 20, score: 190 },
        bucket: { imgKey: "zombieBucket", hp: 215, speed: 16, dps: 17, score: 130 },
        balloon: { imgKey: "zombieBalloon", hp: 110, speed: 22, dps: 14, score: 120 },
        football: { imgKey: "zombieFootball", hp: 230, speed: 25, dps: 22, score: 170 },
        cowboy: { imgKey: "zombieCowboy", hp: 165, speed: 21, dps: 17, score: 135 },
        polevaulter: { imgKey: "zombiePolevaulter", hp: 175, speed: 27, dps: 18, score: 165, hasPole: true },
        wizard: { imgKey: "zombieWizard", hp: 235, speed: 15, dps: 18, score: 210, isWizard: true },
        gargantuar: { imgKey: "zombieGargantuar", hp: 740, speed: 12.5, dps: 38, score: 340, scale: 1.32 },
        mech: { imgKey: "zombieMech", hp: 580, speed: 14, dps: 32, score: 280, scale: 1.22 },
        zomboss: { imgKey: "bossZomboss", hp: 2200, speed: 10, dps: 48, score: 800, scale: 1.52, isBoss: true }
    };

    const STAGES = [
        {
            stage: 1,
            worldName: "阳光草坪",
            totalZombies: 18,
            bossHpBase: 2200,
            types: ["basic", "cone", "cowboy", "bucket", "polevaulter", "balloon", "wizard", "football"],
            escortTypes: ["cowboy", "polevaulter", "bucket", "balloon"],
            skyTint: null,
            spawnBase: 3.5,
            hasZomboss: true,
            nextCta: "🚀 闯下一关：神秘埃及！"
        },
        {
            stage: 2,
            worldName: "神秘埃及",
            totalZombies: 22,
            bossHpBase: 3000,
            types: ["cone", "egypt", "cowboy", "polevaulter", "wizard", "bucket", "balloon", "football", "gargantuar"],
            escortTypes: ["egypt", "cowboy", "polevaulter", "wizard"],
            skyTint: "rgba(245, 158, 11, 0.14)",
            spawnBase: 3.1,
            hasZomboss: true,
            nextCta: "🏴‍☠️ 闯第三关：海盗港湾！"
        },
        {
            stage: 3,
            worldName: "海盗港湾",
            totalZombies: 26,
            bossHpBase: 3800,
            types: ["pirate", "cowboy", "polevaulter", "wizard", "bucket", "balloon", "football", "gargantuar"],
            escortTypes: ["pirate", "polevaulter", "wizard", "balloon"],
            skyTint: "rgba(56, 189, 248, 0.12)",
            spawnBase: 2.85,
            hasZomboss: true,
            nextCta: "🤖 闯最终关：未来世界！"
        },
        {
            stage: 4,
            worldName: "未来世界",
            totalZombies: 30,
            bossHpBase: 4800,
            types: ["cowboy", "polevaulter", "wizard", "pirate", "football", "mech", "gargantuar"],
            escortTypes: ["polevaulter", "wizard", "mech", "gargantuar"],
            skyTint: "rgba(139, 92, 246, 0.14)",
            spawnBase: 2.6,
            hasZomboss: true,
            nextCta: "🌟 再来一轮全明星时空挑战！"
        }
    ];

    const DIFFICULTY_CFG = {
        easy: { label: "🌷 阳光多", startSun: 450, skySunInterval: 4.2, speedMul: 0.72, hpMul: 0.72, bossHpMul: 0.85, spawnMul: 1.25 },
        normal: { label: "🌻 时空战", startSun: 400, skySunInterval: 5.0, speedMul: 0.84, hpMul: 0.84, bossHpMul: 1.0, spawnMul: 1.1 },
        master: { label: "🔥 僵尸潮", startSun: 325, skySunInterval: 5.8, speedMul: 1.0, hpMul: 1.0, bossHpMul: 1.35, spawnMul: 0.92 }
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
        sun: 400,
        plantFood: 2,
        maxPlantFood: 4,
        score: 0,
        highScore: storage.getHighScore(),
        selectedPlant: null,
        cooldowns: createEmptyCooldowns(),
        cherryCd: 0,
        plants: [],
        zombies: [],
        projectiles: [],
        bossProjectiles: [],
        collectibles: [],
        vfx: [],
        bolts: [],
        mowers: [],
        zombiesTotal: 18,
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
        board: { x: 48, y: 156, w: 490, h: 520, cellW: 70, cellH: 104 }
    };

    let lastBoardW = 0;
    let lastBoardH = 0;
    let cachedBoardRect = null;

    function computeBoardRect(width, height) {
        if (width === lastBoardW && height === lastBoardH && cachedBoardRect) {
            return cachedBoardRect;
        }
        const w = Math.max(320, width);
        const h = Math.max(420, height);
        const leftMargin = Math.max(44, Math.min(92, Math.round(w * 0.088)));
        const rightMargin = Math.max(14, Math.round(w * 0.028));
        const topMargin = w <= 1120 ? 190 : 180;
        const bottomMargin = w < 640 ? 96 : 108;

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

        lastBoardW = width;
        lastBoardH = height;
        cachedBoardRect = { x: boardX, y: boardY, w: boardW, h: boardH, cellW, cellH };
        return cachedBoardRect;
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
        if (state.vfx.length >= 60) {
            state.vfx.shift();
        }
        state.vfx.push({
            kind,
            x,
            y,
            scale,
            life: duration,
            maxLife: duration
        });
    }

    function spawnLightningBolt(x1, y1, x2, y2, color = "#38bdf8", duration = 0.28, width = 6.5, straight = false) {
        if (state.bolts.length >= 36) {
            state.bolts.shift();
        }
        const points = [{ x: x1, y: y1 }];
        if (!straight) {
            const steps = 5;
            for (let i = 1; i < steps; i++) {
                const t = i / steps;
                const jitterX = (Math.random() - 0.5) * 18;
                const jitterY = (Math.random() - 0.5) * 20;
                points.push({
                    x: x1 + (x2 - x1) * t + jitterX,
                    y: y1 + (y2 - y1) * t + jitterY
                });
            }
        }
        points.push({ x: x2, y: y2 });
        state.bolts.push({ points, life: duration, maxLife: duration, color, width });
    }

    function plantAt(row, col) {
        return state.plants.find((p) => p.row === row && p.col === col && p.hp > 0);
    }

    function placePlant(type, row, col, free = false, preArmed = false) {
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
            actionTimer: (type === "sunflower" || type === "twinsunflower") ? 3.2 : 0.45,
            secondPeaPending: false,
            secondPeaTimer: 0,
            burstQueue: 0,
            burstTimer: 0,
            fuseTimer: type === "jalapeno" ? 0.45 : 0,
            chewTimer: 0,
            chompAnim: 0,
            punchAnim: 0,
            punchDir: 1,
            armTimer: type === "potatomine" ? (preArmed ? 0 : def.armDuration) : 0,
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
        state.plantFood = Math.max(2, state.plantFood);
        if (resetScore) {
            state.score = 0;
            state.plantFood = 2;
        }
        state.selectedPlant = null;
        state.cooldowns = createEmptyCooldowns();
        state.cherryCd = 0;
        state.plants = [];
        state.zombies = [];
        state.projectiles = [];
        state.bossProjectiles = [];
        state.collectibles = [];
        state.vfx = [];
        state.bolts = [];
        state.mowers = [];
        for (let r = 0; r < ROWS; r++) {
            state.mowers.push({ row: r, active: true, state: "idle", xCol: -0.45 });
        }
        state.zombiesTotal = stCfg.totalZombies;
        state.zombiesSpawned = 0;
        state.zombiesDefeated = 0;
        state.spawnTimer = 3.2;
        state.skySunTimer = 1.8;
        state.bannerTimer = 0;
        state.flashAlpha = 0;

        placePlant("sunflower", 1, 0, true);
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

    let cachedSeedDock = null;
    let seedCardRefs = [];
    const hudCache = {
        stage: "",
        worldName: "",
        sun: "",
        food: "",
        wave: "",
        score: ""
    };

    function getSeedCardRefs() {
        if (!seedDock) return [];
        if (cachedSeedDock !== seedDock || seedCardRefs.length === 0 || !seedCardRefs[0].card.isConnected) {
            cachedSeedDock = seedDock;
            seedCardRefs = Array.from(seedDock.querySelectorAll(".seed-card"), (card) => ({
                card,
                key: card.getAttribute("data-plant"),
                veil: card.querySelector(".cd-veil"),
                selected: null,
                disabled: null,
                pct: -1
            }));
        }
        return seedCardRefs;
    }

    function syncSeedCards() {
        const refs = getSeedCardRefs();
        for (let i = 0; i < refs.length; i++) {
            const ref = refs[i];
            const isSelected = state.selectedPlant === ref.key;
            if (ref.selected !== isSelected) {
                ref.selected = isSelected;
                ref.card.classList.toggle("is-selected", isSelected);
            }
            if (ref.key === "shovel") {
                if (ref.disabled !== false) {
                    ref.disabled = false;
                    ref.card.classList.remove("is-disabled");
                }
                if (ref.veil && ref.pct !== 0) {
                    ref.pct = 0;
                    ref.veil.style.height = "0%";
                }
                continue;
            }
            const def = PLANT_DEFS[ref.key];
            const cd = state.cooldowns[ref.key] || 0;
            const cantAfford = !def || state.sun < def.cost;
            const isDisabled = cantAfford || cd > 0.05;
            if (ref.disabled !== isDisabled) {
                ref.disabled = isDisabled;
                ref.card.classList.toggle("is-disabled", isDisabled);
            }
            if (ref.veil && def) {
                const pct = cd > 0 ? Math.min(100, Math.round((cd / def.cooldown) * 100)) : 0;
                if (ref.pct !== pct) {
                    ref.pct = pct;
                    ref.veil.style.height = `${pct}%`;
                }
            }
        }
    }

    function syncSkillMeters() {
        controls.setCooldown("cherry", Math.max(0, state.cherryCd), CHERRY_COOLDOWN);
        controls.setCharge("plantfood", state.plantFood > 0 ? 1 : 0);
        controls.setCooldown("plantfood", state.plantFood > 0 ? 0 : 1, 1);
    }

    function syncHud() {
        const nextStage = String(state.stage);
        if (hudCache.stage !== nextStage) {
            hudCache.stage = nextStage;
            stageNumText.textContent = nextStage;
        }
        if (hudCache.worldName !== state.worldName) {
            hudCache.worldName = state.worldName;
            worldNameText.textContent = state.worldName;
        }
        const nextSun = String(Math.floor(state.sun));
        if (hudCache.sun !== nextSun) {
            hudCache.sun = nextSun;
            sunText.textContent = nextSun;
        }
        const nextFood = String(state.plantFood);
        if (hudCache.food !== nextFood) {
            hudCache.food = nextFood;
            foodText.textContent = nextFood;
        }
        const nextWave = `${state.zombiesDefeated}/${state.zombiesTotal}`;
        if (hudCache.wave !== nextWave) {
            hudCache.wave = nextWave;
            waveText.textContent = nextWave;
        }
        const nextScore = String(state.score);
        if (hudCache.score !== nextScore) {
            hudCache.score = nextScore;
            scoreText.textContent = nextScore;
        }
    }

    function addScore(delta) {
        state.score += delta;
        if (state.score > state.highScore) {
            const res = storage.submitScore(state.score);
            state.highScore = res.highScore;
        }
    }

    function spawnCollectible(kind, x, y, targetY, value) {
        if (state.collectibles.length >= 24) {
            const oldest = state.collectibles.shift();
            if (oldest && !oldest.collecting) {
                if (oldest.kind === "sun") {
                    state.sun = Math.min(999, state.sun + oldest.value);
                } else {
                    state.plantFood = Math.min(5, state.plantFood + 1);
                }
            }
        }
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
            addScore(10);
        } else {
            state.plantFood = Math.min(state.maxPlantFood, state.plantFood + 1);
            addScore(35);
            setBanner("🍃 收集到能量豆！按绿色大按钮放大招！", 2.1);
        }
        syncSeedCards();
        syncSkillMeters();
        syncHud();
    }

    function damagePlant(p, rawDmg) {
        if (!p || p.hp <= 0) return;
        let rem = rawDmg;
        if (p.armored > 0) {
            const absorbed = Math.min(p.armored, rem);
            p.armored -= absorbed;
            rem -= absorbed;
        }
        if (rem > 0) p.hp -= rem;
        p.hurtFlash = 0.14;
        if (p.hp <= 0) audio.playHurt();
    }

    function createZombieEntity(type, row, colPos, dropsFood, customHp = null) {
        const stCfg = stageConfigFor(state.stage);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const def = ZOMBIE_DEFS[type];
        const stageScale = 1 + (state.stage - 1) * 0.08;
        const hp = customHp !== null ? customHp : Math.round(def.hp * diffCfg.hpMul * stageScale);
        const isBoss = Boolean(def.isBoss);

        if (isBoss) {
            setBanner("🤖 终极警告：强化僵尸博士降临！", 2.8);
            state.shakeTime = 0.45;
            audio.playBigLaser();
            state.flashColor = "#ef4444";
            state.flashAlpha = 0.32;
        } else if (type === "gargantuar") {
            setBanner("🦖 警告：超级巨人僵尸咚咚登场！", 2.5);
            state.shakeTime = Math.max(state.shakeTime, 0.25);
        } else if (type === "mech") {
            setBanner("🤖 警告：巨型机甲僵尸闪亮登场！", 2.4);
        }

        const speedBoost = isBoss ? 1.0 : (1 + (state.stage - 1) * 0.06);
        const entity = {
            id: `z_${type}_${state.zombiesSpawned}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            row,
            colPos,
            hp,
            maxHp: hp,
            speedCols: (def.speed / 110) * diffCfg.speedMul * speedBoost,
            dps: def.dps,
            score: def.score,
            scale: def.scale || 1.0,
            isBoss,
            hasPole: Boolean(def.hasPole),
            vaultAnim: 0,
            isWizard: Boolean(def.isWizard),
            castTimer: 3.6 + Math.random() * 1.4,
            buttered: 0,
            shieldHp: 0,
            maxShieldHp: Math.round(hp * 0.22),
            shieldTriggers: isBoss ? [0.65, 0.30] : [],
            enraged: false,
            targetRow: row,
            rowVisual: row,
            laneTimer: 4.5,
            summonTimer: 5.5,
            orbTimer: 4.2,
            dropsFood,
            chillTimer: 0,
            freezeTimer: 0,
            hurtFlash: 0,
            waddleSeed: Math.random() * Math.PI * 2,
            dead: false
        };
        state.zombies.push(entity);
        return entity;
    }

    function spawnZombieWaveUnit() {
        const stCfg = stageConfigFor(state.stage);
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const idx = state.zombiesSpawned;
        state.zombiesSpawned += 1;

        let type = stCfg.types[idx % stCfg.types.length];
        if (idx < 3 && state.stage === 1) type = ["basic", "cowboy", "cone"][idx];
        if (idx === stCfg.totalZombies - 3 && state.stage === 1) type = "gargantuar";
        if (idx === stCfg.totalZombies - 1 && stCfg.hasZomboss) type = "zomboss";

        const isBoss = type === "zomboss";
        const row = isBoss ? 2 : Math.floor(Math.random() * ROWS);
        const colPos = isBoss ? COLS - 0.15 : COLS + 0.35 + Math.random() * 0.25;
        const dropsFood = isBoss || type === "mech" || type === "gargantuar" || idx % 3 === 1;
        const customHp = isBoss ? Math.round(stCfg.bossHpBase * (diffCfg.bossHpMul || diffCfg.hpMul)) : null;

        createZombieEntity(type, row, colPos, dropsFood, customHp);
    }

    function detonateJalapeno(p, threeRow = false) {
        const def = PLANT_DEFS.jalapeno;
        const b = state.board;
        const rowsToBlast = threeRow
            ? [-1, 0, 1].map((dr) => p.row + dr).filter((r) => r >= 0 && r < ROWS)
            : [p.row];
        rowsToBlast.forEach((tr) => {
            for (let cc = 0; cc < COLS; cc++) {
                const fx = b.x + (cc + 0.5) * b.cellW;
                const fy = b.y + (tr + 0.5) * b.cellH;
                spawnVfx("explosion", fx, fy, cc % 2 === 0 ? 1.55 : 1.3, 0.52);
            }
        });
        audio.playExplosion();
        state.shakeTime = Math.max(state.shakeTime, threeRow ? 0.42 : 0.3);
        state.flashColor = "#f97316";
        state.flashAlpha = 0.36;
        state.zombies.forEach((z) => {
            if (!z.dead && rowsToBlast.includes(z.row)) {
                const dmg = z.isBoss ? 480 : (threeRow ? 600 : def.blastDmg);
                damageZombie(z, dmg, false, 0.2);
                z.chillTimer = 0;
                z.freezeTimer = 0;
            }
        });
        p.hp = 0;
    }

    function summonBossEscorts(boss) {
        const stCfg = stageConfigFor(state.stage);
        const escorts = state.zombies.filter((o) => !o.dead && !o.isBoss);
        const slots = Math.max(0, 6 - escorts.length);
        const count = Math.min(2, slots);
        if (count <= 0) return;

        const pool = stCfg.escortTypes || ["bucket", "football", "balloon"];
        const b = state.board;
        for (let k = 0; k < count; k++) {
            const erow = (boss.targetRow + (k === 0 ? 1 : 4)) % ROWS;
            const etype = pool[(Math.floor(Math.random() * pool.length))];
            state.zombiesTotal += 1;
            state.zombiesSpawned += 1;
            createZombieEntity(etype, erow, COLS - 0.1, k === 1 && Math.random() < 0.4, null);
            spawnVfx("shield", b.x + (COLS - 0.1) * b.cellW, b.y + (erow + 0.5) * b.cellH, 1.0, 0.45);
        }
        setBanner("🤖 僵尸博士召唤了增援军团！", 2.0);
    }

    function damageZombie(z, dmg, applyChill = false, pushCols = 0, silentHit = false) {
        if (!z || z.dead) return;
        let remDmg = dmg;
        if (z.isBoss && z.shieldHp > 0) {
            const absorbed = Math.min(z.shieldHp, remDmg);
            z.shieldHp -= absorbed;
            remDmg -= absorbed;
        }
        if (remDmg > 0) z.hp -= remDmg;
        if (!silentHit) z.hurtFlash = 0.16;
        if (applyChill) z.chillTimer = Math.max(z.chillTimer, z.isBoss ? 2.5 : 5.0);
        if (pushCols > 0) z.colPos = Math.min(COLS + 0.4, z.colPos + (z.isBoss ? pushCols * 0.35 : pushCols));

        const b = state.board;
        while (z.isBoss && z.hp > 0 && z.shieldTriggers.length > 0 && z.hp <= z.maxHp * z.shieldTriggers[0]) {
            z.shieldTriggers.shift();
            z.shieldHp = Math.round(z.maxHp * 0.22);
            z.maxShieldHp = z.shieldHp;
            spawnVfx("shield", b.x + (z.colPos + 0.5) * b.cellW, b.y + (z.rowVisual + 0.48) * b.cellH, 1.85, 0.72);
            audio.playShield();
            setBanner("🛡️ 僵尸博士开启超级护盾！快用能量豆击破！", 2.4);
        }

        if (z.isBoss && !z.enraged && z.hp > 0 && z.hp <= z.maxHp * 0.45) {
            z.enraged = true;
            state.flashColor = "#ef4444";
            state.flashAlpha = 0.38;
            state.shakeTime = 0.4;
            setBanner("🔥 僵尸博士暴走啦！发射双倍等离子火球！", 2.6);
            spawnCollectible("food", b.x + b.w * 0.45, b.y + b.h * 0.35, b.y + b.h * 0.55, 1);
        }

        if (z.hp <= 0) {
            z.dead = true;
            state.zombiesDefeated += 1;
            addScore(z.score);
            const zx = b.x + Math.min(COLS, z.colPos) * b.cellW;
            const zy = b.y + ((z.isBoss ? z.rowVisual : z.row) + 0.5) * b.cellH;
            spawnVfx("explosion", zx, zy, z.isBoss ? 2.4 : (z.type === "mech" ? 1.55 : 0.85), z.isBoss ? 0.85 : 0.42);
            if (z.isBoss) {
                state.bossProjectiles = [];
                audio.playExplosion();
                setBanner("🎉 太棒了！超级僵尸博士被打飞啦！", 2.5);
            }
            if (z.dropsFood) {
                spawnCollectible("food", zx, zy - 12, zy + 10, 1);
            } else if (Math.random() < 0.25) {
                spawnCollectible("sun", zx, zy - 10, zy + 12, 50);
            }
            audio.playHit();
        }
    }

    function detonateMelonImpact(row, colPos, directDmg, splashDmg, isFrost = false) {
        const b = state.board;
        const mx = b.x + (colPos + 0.5) * b.cellW;
        const my = b.y + (row + 0.5) * b.cellH;
        spawnVfx(isFrost ? "shield" : "explosion", mx, my, isFrost ? 1.58 : 1.48, isFrost ? 0.52 : 0.48);
        audio.playExplosion();

        let closestZ = null;
        let closestDist = Infinity;
        state.zombies.forEach((z) => {
            if (!z.dead && z.row === row) {
                const d = Math.abs(z.colPos - colPos);
                if (d < closestDist && d <= 0.85) {
                    closestDist = d;
                    closestZ = z;
                }
            }
        });
        if (closestZ) {
            damageZombie(closestZ, directDmg, isFrost, 0.15);
        }
        state.zombies.forEach((z) => {
            if (!z.dead && z !== closestZ && Math.abs(z.row - row) <= 1 && Math.abs(z.colPos - colPos) <= 1.25) {
                damageZombie(z, splashDmg, isFrost, 0);
            }
        });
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
        let usedCustomBanner = false;

        let bestRow = -1;
        let minCol = Infinity;
        state.zombies.forEach((z) => {
            if (!z.dead && state.plants.some((p) => p.row === z.row) && z.colPos < minCol) {
                minCol = z.colPos;
                bestRow = z.row;
            }
        });
        const targets = bestRow >= 0 ? state.plants.filter((p) => p.row === bestRow) : state.plants;
        const b = state.board;

        targets.forEach((p) => {
            const c = cellCenter(p.row, p.col);
            spawnVfx("shield", c.x, c.y, 1.15, 0.65);
            if (p.type === "sunflower") {
                for (let k = 0; k < 4; k++) {
                    spawnCollectible("sun", c.x + (k - 1.5) * 18, c.y - 12, c.y + 14, 50);
                }
            } else if (p.type === "twinsunflower") {
                for (let k = 0; k < 6; k++) {
                    spawnCollectible("sun", c.x + (k - 2.5) * 15, c.y - 14, c.y + 16, 50);
                }
            } else if (p.type === "peashooter") {
                p.superBursts = Math.max(p.superBursts, 14);
                p.superTick = 0;
            } else if (p.type === "repeater") {
                p.superBursts = Math.max(p.superBursts, 22);
                p.superTick = 0;
            } else if (p.type === "snowpea") {
                p.superBursts = Math.max(p.superBursts, 10);
                p.superTick = 0;
                state.zombies.forEach((z) => {
                    if (!z.dead && z.row === p.row) damageZombie(z, 95, true, 0.55);
                });
            } else if (p.type === "laserbean") {
                const beamEndX = b.x + (COLS + 0.65) * b.cellW;
                spawnLightningBolt(c.x + 12, c.y, beamEndX, c.y, "#4ade80", 0.55, 16, true);
                state.zombies.forEach((z) => {
                    if (!z.dead && z.row === p.row && z.colPos >= p.col - 0.3) {
                        const zx = b.x + (z.colPos + 0.5) * b.cellW;
                        spawnVfx("explosion", zx, c.y, 1.1, 0.42);
                        damageZombie(z, 320, false, 0.15);
                    }
                });
            } else if (p.type === "bloomerang") {
                usedCustomBanner = true;
                setBanner("🪃 超级星光回旋镖满屏风暴！", 2.4);
                [-2, -1, 0, 1, 2].forEach((dr) => {
                    const tr = p.row + dr;
                    if (tr >= 0 && tr < ROWS) {
                        state.projectiles.push({
                            kind: "boomerang",
                            mega: true,
                            row: tr,
                            colPos: p.col + 0.3,
                            homeCol: p.col + 0.1,
                            maxCol: COLS + 0.25,
                            dir: 1,
                            speedCols: 6.0,
                            dmg: 115,
                            hitOut: new Set(),
                            hitBack: new Set(),
                            spin: 0
                        });
                    }
                });
            } else if (p.type === "lightningreed") {
                const chain = state.zombies.filter((z) => !z.dead).slice(0, 8);
                chain.forEach((z) => {
                    const zx = b.x + (z.colPos + 0.5) * b.cellW;
                    const zy = b.y + (z.row + 0.5) * b.cellH;
                    spawnLightningBolt(c.x, c.y - 10, zx, zy, "#fde047");
                    spawnVfx("shield", zx, zy, 0.85, 0.36);
                    damageZombie(z, 200, false, 0);
                });
            } else if (p.type === "snapdragon") {
                spawnVfx("explosion", c.x + b.cellW * 1.1, c.y, 2.2, 0.72);
                audio.playExplosion();
                state.zombies.forEach((z) => {
                    if (!z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.3 && z.colPos <= p.col + 3.2) {
                        damageZombie(z, 280, false, 0.25);
                    }
                });
            } else if (p.type === "melonpult") {
                const activeRows = state.zombies.filter((z) => !z.dead).map((z) => ({ row: z.row, col: z.colPos }));
                for (let k = 0; k < 5; k++) {
                    const pick = activeRows[k % Math.max(1, activeRows.length)];
                    const tRow = pick ? pick.row : k;
                    const tCol = pick ? Math.min(COLS - 0.3, Math.max(1.2, pick.col)) : 3.5 + (k % 3);
                    state.projectiles.push({
                        kind: "melon",
                        row: tRow,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.65 + k * 0.08,
                        dmg: 220,
                        splashDmg: 145
                    });
                }
            } else if (p.type === "chomper") {
                p.chewTimer = 0;
                p.chompAnim = 0.45;
                const ahead = state.zombies
                    .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.3)
                    .sort((a, b2) => a.colPos - b2.colPos)
                    .slice(0, 3);
                ahead.forEach((z) => damageZombie(z, z.isBoss ? 420 : 650, false, 0));
            } else if (p.type === "iceberg") {
                state.flashColor = "#38bdf8";
                state.flashAlpha = 0.42;
                usedCustomBanner = true;
                setBanner("❄️ 全屏极寒冰冻！", 2.4);
                state.zombies.forEach((z) => {
                    if (!z.dead) {
                        z.freezeTimer = Math.max(z.freezeTimer, z.isBoss ? 2.2 : 5.0);
                        z.chillTimer = Math.max(z.chillTimer, z.isBoss ? 3.0 : 8.0);
                        const zx = b.x + (z.colPos + 0.5) * b.cellW;
                        const zy = b.y + (z.row + 0.5) * b.cellH;
                        spawnVfx("shield", zx, zy, 1.0, 0.5);
                    }
                });
                p.hp = 0;
            } else if (p.type === "potatomine") {
                p.armTimer = 0;
                const openCells = [];
                for (let rr = 0; rr < ROWS; rr++) {
                    for (let cc = 1; cc < COLS - 1; cc++) {
                        if (!plantAt(rr, cc)) openCells.push({ r: rr, c: cc });
                    }
                }
                for (let k = 0; k < 2 && openCells.length > 0; k++) {
                    const pickIdx = Math.floor(Math.random() * openCells.length);
                    const cell = openCells.splice(pickIdx, 1)[0];
                    placePlant("potatomine", cell.r, cell.c, true, true);
                    const mc = cellCenter(cell.r, cell.c);
                    spawnVfx("shield", mc.x, mc.y, 0.85, 0.4);
                }
            } else if (p.type === "spikeweed") {
                state.zombies.forEach((z) => {
                    if (!z.dead && z.row === p.row && !(z.type === "balloon" && z.hp > z.maxHp * 0.5)) {
                        const zx = b.x + (z.colPos + 0.5) * b.cellW;
                        spawnVfx("shield", zx, c.y, 0.9, 0.38);
                        damageZombie(z, 240, false, 0);
                    }
                });
            } else if (p.type === "wallnut") {
                p.armored = 850;
                p.hp = p.maxHp;
                audio.playShield();
            } else if (p.type === "firelotus") {
                usedCustomBanner = true;
                setBanner("🌺 火焰莲三路烈焰狂潮！", 2.4);
                [-1, 0, 1].forEach((dr) => {
                    const tr = p.row + dr;
                    if (tr >= 0 && tr < ROWS) {
                        state.projectiles.push({
                            kind: "fireball",
                            mega: true,
                            row: tr,
                            colPos: p.col + 0.35,
                            speedCols: 5.6,
                            dmg: 145,
                            splashDmg: 80,
                            spin: 0
                        });
                    }
                });
            } else if (p.type === "threepeater") {
                p.superBursts = Math.max(p.superBursts, 10);
                p.superTick = 0;
            } else if (p.type === "wintermelon") {
                const activeRows = state.zombies.filter((z) => !z.dead).map((z) => ({ row: z.row, col: z.colPos }));
                for (let k = 0; k < 6; k++) {
                    const pick = activeRows[k % Math.max(1, activeRows.length)];
                    const tRow = pick ? pick.row : (k % ROWS);
                    const tCol = pick ? Math.min(COLS - 0.3, Math.max(1.2, pick.col)) : 3.5 + (k % 3);
                    state.projectiles.push({
                        kind: "wintermelon",
                        row: tRow,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.65 + k * 0.07,
                        dmg: 240,
                        splashDmg: 155
                    });
                }
            } else if (p.type === "coconutcannon") {
                usedCustomBanner = true;
                audio.playExplosion();
                setBanner("🥥 超级椰子炮弹轰鸣发射！", 2.4);
                state.projectiles.push({
                    kind: "cannon",
                    mega: true,
                    row: p.row,
                    colPos: p.col + 0.35,
                    speedCols: 6.2,
                    dmg: 380,
                    splashDmg: 180,
                    knockback: 1.2,
                    hitIds: new Set(),
                    spin: 0
                });
            } else if (p.type === "bonkchoy") {
                p.punchAnim = 0.45;
                spawnVfx("explosion", c.x, c.y, 1.9, 0.55);
                audio.playExplosion();
                state.zombies.forEach((z) => {
                    if (!z.dead && Math.abs(z.row - p.row) <= 1 && Math.abs(z.colPos - p.col) <= 1.75) {
                        damageZombie(z, 340, false, 0.35);
                    }
                });
            } else if (p.type === "starfruit") {
                usedCustomBanner = true;
                setBanner("⭐ 星星果满屏星光流星雨！", 2.4);
                for (let k = 0; k < 12; k++) {
                    const ang = (k / 12) * Math.PI * 2;
                    state.projectiles.push({
                        kind: "star",
                        mega: true,
                        rowPos: p.row,
                        colPos: p.col + 0.1,
                        vxCols: Math.cos(ang) * 5.2,
                        vyRows: Math.sin(ang) * 3.8,
                        dmg: 120,
                        pierce: 2,
                        hitIds: new Set(),
                        spin: 0
                    });
                }
            } else if (p.type === "kernelpult") {
                usedCustomBanner = true;
                setBanner("🌽 黄金黄油雨定住全场僵尸！", 2.4);
                const activeRows = state.zombies.filter((z) => !z.dead).map((z) => ({ row: z.row, col: z.colPos }));
                for (let k = 0; k < 6; k++) {
                    const pick = activeRows[k % Math.max(1, activeRows.length)];
                    const tRow = pick ? pick.row : (k % ROWS);
                    const tCol = pick ? Math.min(COLS - 0.2, Math.max(1.0, pick.col)) : 3.5 + (k % 3);
                    state.projectiles.push({
                        kind: "butter",
                        mega: true,
                        row: tRow,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.62 + k * 0.06,
                        dmg: 130,
                        stun: 3.5
                    });
                }
            } else if (p.type === "gatlingpea") {
                p.superBursts = Math.max(p.superBursts, 28);
                p.superTick = 0;
            } else if (p.type === "cactus") {
                usedCustomBanner = true;
                setBanner("🌵 仙人掌三路穿刺针雨！", 2.4);
                [-1, 0, 1].forEach((dr) => {
                    const tr = p.row + dr;
                    if (tr >= 0 && tr < ROWS) {
                        state.projectiles.push({
                            kind: "thorn",
                            mega: true,
                            row: tr,
                            colPos: p.col + 0.35,
                            speedCols: 6.4,
                            dmg: 145,
                            pierce: 99,
                            hitIds: new Set()
                        });
                    }
                });
            } else if (p.type === "jalapeno") {
                usedCustomBanner = true;
                setBanner("🌶️ 超级火爆辣椒三路烈焰风暴！", 2.4);
                detonateJalapeno(p, true);
            } else if (p.type === "tallnut") {
                p.armored = 1500;
                p.hp = p.maxHp;
                audio.playShield();
                state.zombies.forEach((z) => {
                    if (!z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.2 && z.colPos <= p.col + 1.8) {
                        damageZombie(z, 60, false, 0.85);
                    }
                });
            }
        });

        state.plants = state.plants.filter((p) => p.hp > 0);
        if (!usedCustomBanner) {
            setBanner("🍃 能量豆大招全开！", 2.2);
        }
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
                damageZombie(z, 420, false, 0.2);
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

        for (let i = state.collectibles.length - 1; i >= 0; i--) {
            const c = state.collectibles[i];
            if (!c.collecting && Math.hypot(px - c.x, py - c.y) <= 58) {
                collectDrop(c);
                return;
            }
        }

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
            placePlant(key, row, col, false, false);
            addScore(15);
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
            ? "太棒了川川！阳光草坪、神秘埃及、海盗港湾和未来世界的僵尸全被你打跑啦！"
            : `26 种植物小分队太厉害啦！下一站将前往【${nextCfg.worldName}】继续冒险！`;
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
        const b = state.board;

        state.skySunTimer -= dt;
        if (state.skySunTimer <= 0) {
            state.skySunTimer = diffCfg.skySunInterval;
            const col = 0.6 + Math.random() * (COLS - 1.2);
            const row = 0.5 + Math.random() * (ROWS - 1.0);
            spawnCollectible("sun", b.x + col * b.cellW, b.y - 18, b.y + row * b.cellH, 50);
        }

        if (state.zombiesSpawned < state.zombiesTotal) {
            state.spawnTimer -= dt;
            if (state.spawnTimer <= 0) {
                spawnZombieWaveUnit();
                const progress = state.zombiesSpawned / state.zombiesTotal;
                const pacing = Math.max(1.8, stCfg.spawnBase * diffCfg.spawnMul * (1 - progress * 0.35));
                state.spawnTimer = pacing;
            }
        }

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

        for (let i = state.plants.length - 1; i >= 0; i--) {
            const p = state.plants[i];
            if (p.hp <= 0) continue;
            if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt);
            if (p.chompAnim > 0) p.chompAnim = Math.max(0, p.chompAnim - dt);
            if (p.punchAnim > 0) p.punchAnim = Math.max(0, p.punchAnim - dt);
            const def = PLANT_DEFS[p.type];
            const center = cellCenter(p.row, p.col);

            if (p.superBursts > 0) {
                p.superTick -= dt;
                if (p.superTick <= 0) {
                    p.superTick = 0.08;
                    p.superBursts -= 1;
                    if (p.type === "threepeater") {
                        [-1, 0, 1].forEach((dr) => {
                            const tr = p.row + dr;
                            if (tr >= 0 && tr < ROWS) {
                                state.projectiles.push({
                                    kind: "pea",
                                    row: tr,
                                    colPos: p.col + 0.35,
                                    speedCols: 5.5,
                                    dmg: 44,
                                    chill: false
                                });
                            }
                        });
                    } else {
                        state.projectiles.push({
                            kind: p.type === "snowpea" ? "ice" : "pea",
                            row: p.row,
                            colPos: p.col + 0.35,
                            speedCols: p.type === "gatlingpea" ? 5.8 : 5.5,
                            dmg: p.type === "gatlingpea" ? 54 : 42,
                            chill: p.type === "snowpea"
                        });
                    }
                    audio.playShoot();
                }
            }

            if (p.type === "sunflower") {
                p.actionTimer -= dt;
                if (p.actionTimer <= 0) {
                    p.actionTimer = def.sunInterval;
                    spawnCollectible("sun", center.x + (Math.random() - 0.5) * 20, center.y - 18, center.y + 12, 50);
                }
            } else if (p.type === "twinsunflower") {
                p.actionTimer -= dt;
                if (p.actionTimer <= 0) {
                    p.actionTimer = def.sunInterval;
                    spawnCollectible("sun", center.x - 16, center.y - 18, center.y + 12, 50);
                    spawnCollectible("sun", center.x + 16, center.y - 14, center.y + 16, 50);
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
            } else if (p.type === "repeater") {
                if (p.secondPeaPending) {
                    p.secondPeaTimer -= dt;
                    if (p.secondPeaTimer <= 0) {
                        p.secondPeaPending = false;
                        state.projectiles.push({
                            kind: "pea",
                            row: p.row,
                            colPos: p.col + 0.35,
                            speedCols: 4.6,
                            dmg: def.dmg,
                            chill: false
                        });
                        audio.playShoot();
                    }
                }
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "pea",
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 4.6,
                        dmg: def.dmg,
                        chill: false
                    });
                    p.secondPeaPending = true;
                    p.secondPeaTimer = 0.14;
                    audio.playShoot();
                }
            } else if (p.type === "laserbean") {
                const rowTargets = state.zombies.filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (rowTargets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const beamEndX = b.x + (COLS + 0.65) * b.cellW;
                    spawnLightningBolt(center.x + 12, center.y - 4, beamEndX, center.y - 4, "#22d3ee", 0.32, 9, true);
                    rowTargets.forEach((z) => {
                        const zx = b.x + (z.colPos + 0.5) * b.cellW;
                        spawnVfx("shield", zx, center.y, 0.56, 0.24);
                        damageZombie(z, def.dmg, false, 0);
                    });
                    audio.playBigLaser();
                }
            } else if (p.type === "bloomerang") {
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "boomerang",
                        row: p.row,
                        colPos: p.col + 0.3,
                        homeCol: p.col + 0.1,
                        maxCol: Math.min(COLS + 0.2, p.col + 4.8),
                        dir: 1,
                        speedCols: 5.2,
                        dmg: def.dmg,
                        hitOut: new Set(),
                        hitBack: new Set(),
                        spin: 0
                    });
                    audio.playShoot();
                }
            } else if (p.type === "lightningreed") {
                const chain = state.zombies
                    .filter((z) => !z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.2)
                    .sort((a, b2) => a.colPos - b2.colPos)
                    .slice(0, 5);
                p.actionTimer -= dt;
                if (chain.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    let prevX = center.x + 8;
                    let prevY = center.y - b.cellH * 0.16;
                    chain.forEach((z) => {
                        const zx = b.x + (z.colPos + 0.5) * b.cellW;
                        const zy = b.y + (z.row + 0.5) * b.cellH;
                        spawnLightningBolt(prevX, prevY, zx, zy, "#38bdf8");
                        spawnVfx("shield", zx, zy, 0.52, 0.24);
                        damageZombie(z, def.dmg, false, 0);
                        prevX = zx;
                        prevY = zy;
                    });
                }
            } else if (p.type === "snapdragon") {
                const targets = state.zombies.filter(
                    (z) => !z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.25 && z.colPos <= p.col + 2.45
                );
                p.actionTimer -= dt;
                if (targets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    spawnVfx("explosion", center.x + b.cellW * 1.1, center.y, 1.35, 0.44);
                    audio.playExplosion();
                    targets.forEach((z) => damageZombie(z, def.dmg, false, 0));
                }
            } else if (p.type === "melonpult") {
                const rowTargets = state.zombies
                    .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.1)
                    .sort((a, b2) => a.colPos - b2.colPos);
                p.actionTimer -= dt;
                if (rowTargets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const tCol = Math.min(COLS + 0.15, rowTargets[0].colPos);
                    state.projectiles.push({
                        kind: "melon",
                        row: p.row,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.78,
                        dmg: def.dmg,
                        splashDmg: def.splashDmg
                    });
                    audio.playShoot();
                }
            } else if (p.type === "chomper") {
                if (p.chewTimer > 0) {
                    p.chewTimer = Math.max(0, p.chewTimer - dt);
                } else {
                    const biteTarget = state.zombies
                        .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.25 && z.colPos <= p.col + 1.55)
                        .sort((a, b2) => a.colPos - b2.colPos)[0];
                    if (biteTarget) {
                        const zx = b.x + (biteTarget.colPos + 0.5) * b.cellW;
                        const zy = b.y + (biteTarget.row + 0.5) * b.cellH;
                        spawnVfx("shield", zx, zy, 0.9, 0.35);
                        damageZombie(biteTarget, biteTarget.isBoss ? 340 : def.chompDmg, false, 0);
                        p.chewTimer = def.chewDuration;
                        p.chompAnim = 0.35;
                        audio.playExplosion();
                    }
                }
            } else if (p.type === "iceberg") {
                const triggerZ = state.zombies.find(
                    (z) => !z.dead && z.row === p.row && Math.abs(z.colPos - p.col) <= 0.65
                );
                if (triggerZ) {
                    triggerZ.freezeTimer = Math.max(triggerZ.freezeTimer, triggerZ.isBoss ? 2.2 : def.freezeDuration);
                    state.zombies.forEach((z) => {
                        if (!z.dead && Math.abs(z.row - p.row) <= 1 && Math.abs(z.colPos - p.col) <= 1.5) {
                            z.chillTimer = Math.max(z.chillTimer, z.isBoss ? 3.0 : 5.0);
                        }
                    });
                    spawnVfx("shield", center.x, center.y, 1.7, 0.6);
                    audio.playShield();
                    p.hp = 0;
                }
            } else if (p.type === "potatomine") {
                if (p.armTimer > 0) {
                    p.armTimer = Math.max(0, p.armTimer - dt);
                } else {
                    const triggerZ = state.zombies.some(
                        (z) => !z.dead && z.row === p.row && Math.abs(z.colPos - p.col) <= 0.65
                    );
                    if (triggerZ) {
                        spawnVfx("explosion", center.x, center.y, 2.1, 0.68);
                        audio.playExplosion();
                        state.shakeTime = 0.28;
                        state.zombies.forEach((z) => {
                            if (!z.dead && Math.abs(z.row - p.row) <= 0.5 && Math.abs(z.colPos - p.col) <= 1.45) {
                                damageZombie(z, z.isBoss ? 420 : def.blastDmg, false, 0.15);
                            }
                        });
                        p.hp = 0;
                    }
                }
            } else if (p.type === "spikeweed") {
                const overZombies = state.zombies.filter(
                    (z) => !z.dead && z.row === p.row && Math.abs(z.colPos - p.col) <= 0.55 && !(z.type === "balloon" && z.hp > z.maxHp * 0.5)
                );
                if (overZombies.length > 0) {
                    overZombies.forEach((z) => {
                        const rate = (z.type === "football" || z.type === "mech") ? def.heavyDps : def.dps;
                        damageZombie(z, rate * dt, false, 0, true);
                    });
                    p.hp -= 4 * dt;
                }
            } else if (p.type === "firelotus") {
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "fireball",
                        mega: false,
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 4.8,
                        dmg: def.dmg,
                        splashDmg: def.splashDmg,
                        spin: 0
                    });
                    audio.playShoot();
                }
            } else if (p.type === "threepeater") {
                const enemyNear = state.zombies.some(
                    (z) => !z.dead && Math.abs(z.row - p.row) <= 1 && z.colPos >= p.col - 0.2
                );
                p.actionTimer -= dt;
                if (enemyNear && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    [-1, 0, 1].forEach((dr) => {
                        const tr = p.row + dr;
                        if (tr >= 0 && tr < ROWS) {
                            state.projectiles.push({
                                kind: "pea",
                                row: tr,
                                colPos: p.col + 0.35,
                                speedCols: 4.6,
                                dmg: def.dmg,
                                chill: false
                            });
                        }
                    });
                    audio.playShoot();
                }
            } else if (p.type === "wintermelon") {
                const rowTargets = state.zombies
                    .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.1)
                    .sort((a, b2) => a.colPos - b2.colPos);
                p.actionTimer -= dt;
                if (rowTargets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const tCol = Math.min(COLS + 0.15, rowTargets[0].colPos);
                    state.projectiles.push({
                        kind: "wintermelon",
                        row: p.row,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.8,
                        dmg: def.dmg,
                        splashDmg: def.splashDmg
                    });
                    audio.playShoot();
                }
            } else if (p.type === "coconutcannon") {
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.1);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "cannon",
                        mega: false,
                        row: p.row,
                        colPos: p.col + 0.4,
                        speedCols: 5.4,
                        dmg: def.dmg,
                        splashDmg: def.splashDmg,
                        knockback: 0.45,
                        hitIds: new Set(),
                        spin: 0
                    });
                    audio.playExplosion();
                }
            } else if (p.type === "bonkchoy") {
                p.actionTimer -= dt;
                if (p.actionTimer <= 0) {
                    const meleeTarget = state.zombies
                        .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 1.25 && z.colPos <= p.col + 1.55)
                        .sort((a, b2) => Math.abs(a.colPos - p.col) - Math.abs(b2.colPos - p.col))[0];
                    if (meleeTarget) {
                        p.actionTimer = def.fireInterval;
                        p.punchAnim = 0.2;
                        p.punchDir = meleeTarget.colPos >= p.col ? 1 : -1;
                        const zx = b.x + (meleeTarget.colPos + 0.5) * b.cellW;
                        const zy = b.y + (meleeTarget.row + 0.5) * b.cellH;
                        spawnVfx("shield", zx, zy, 0.58, 0.2);
                        damageZombie(meleeTarget, def.dmg, false, 0.08);
                        audio.playHit();
                    }
                }
            } else if (p.type === "starfruit") {
                const anyEnemy = state.zombies.some((z) => !z.dead);
                p.actionTimer -= dt;
                if (anyEnemy && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const dirs = [
                        [4.8, 0],
                        [3.8, -2.2],
                        [3.8, 2.2],
                        [0, -3.5],
                        [0, 3.5]
                    ];
                    dirs.forEach(([vx, vy]) => {
                        state.projectiles.push({
                            kind: "star",
                            rowPos: p.row,
                            colPos: p.col + 0.1,
                            vxCols: vx,
                            vyRows: vy,
                            dmg: def.dmg,
                            pierce: 1,
                            hitIds: new Set(),
                            spin: 0
                        });
                    });
                    audio.playShoot();
                }
            } else if (p.type === "kernelpult") {
                const rowTargets = state.zombies
                    .filter((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.1)
                    .sort((a, b2) => a.colPos - b2.colPos);
                p.actionTimer -= dt;
                if (rowTargets.length > 0 && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    const isButter = Math.random() < 0.4;
                    const tCol = Math.min(COLS + 0.15, rowTargets[0].colPos);
                    state.projectiles.push({
                        kind: isButter ? "butter" : "kernel",
                        row: p.row,
                        startCol: p.col + 0.25,
                        targetCol: tCol,
                        colPos: p.col + 0.25,
                        progress: 0,
                        flightDuration: 0.72,
                        dmg: isButter ? def.butterDmg : def.dmg,
                        stun: isButter ? def.butterStun : 0
                    });
                    audio.playShoot();
                }
            } else if (p.type === "gatlingpea") {
                if (p.burstQueue > 0) {
                    p.burstTimer -= dt;
                    if (p.burstTimer <= 0) {
                        p.burstQueue -= 1;
                        p.burstTimer = 0.1;
                        state.projectiles.push({
                            kind: "pea",
                            row: p.row,
                            colPos: p.col + 0.35,
                            speedCols: 4.9,
                            dmg: def.dmg,
                            chill: false
                        });
                        audio.playShoot();
                    }
                }
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "pea",
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 4.9,
                        dmg: def.dmg,
                        chill: false
                    });
                    p.burstQueue = 3;
                    p.burstTimer = 0.1;
                    audio.playShoot();
                }
            } else if (p.type === "cactus") {
                const enemyAhead = state.zombies.some((z) => !z.dead && z.row === p.row && z.colPos >= p.col - 0.2);
                p.actionTimer -= dt;
                if (enemyAhead && p.actionTimer <= 0) {
                    p.actionTimer = def.fireInterval;
                    state.projectiles.push({
                        kind: "thorn",
                        row: p.row,
                        colPos: p.col + 0.35,
                        speedCols: 5.8,
                        dmg: def.dmg,
                        pierce: 3,
                        hitIds: new Set()
                    });
                    audio.playShoot();
                }
            } else if (p.type === "jalapeno") {
                p.fuseTimer -= dt;
                if (p.fuseTimer <= 0) {
                    detonateJalapeno(p, false);
                }
            }
        }
        state.plants = state.plants.filter((p) => p.hp > 0);
        if (state.projectiles.length > 140) {
            state.projectiles.splice(0, state.projectiles.length - 140);
        }

        for (let i = state.projectiles.length - 1; i >= 0; i--) {
            const pr = state.projectiles[i];
            if (pr.kind === "melon" || pr.kind === "wintermelon") {
                pr.progress += dt / pr.flightDuration;
                pr.colPos = pr.startCol + (pr.targetCol - pr.startCol) * pr.progress;
                if (pr.progress >= 1) {
                    detonateMelonImpact(pr.row, pr.targetCol, pr.dmg, pr.splashDmg, pr.kind === "wintermelon");
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
            if (pr.kind === "fireball") {
                pr.colPos += pr.speedCols * dt;
                pr.spin += dt * 9;
                let hitTarget = null;
                let bestCol = Infinity;
                for (const z of state.zombies) {
                    if (!z.dead && z.row === pr.row && Math.abs(z.colPos - pr.colPos) < 0.42 && z.colPos < bestCol) {
                        bestCol = z.colPos;
                        hitTarget = z;
                    }
                }
                if (hitTarget) {
                    const fx = b.x + (hitTarget.colPos + 0.5) * b.cellW;
                    const fy = b.y + (pr.row + 0.5) * b.cellH;
                    spawnVfx("explosion", fx, fy, pr.mega ? 1.55 : 1.15, 0.36);
                    audio.playExplosion();
                    damageZombie(hitTarget, pr.dmg, false, pr.mega ? 0.25 : 0.08);
                    state.zombies.forEach((z) => {
                        if (!z.dead && z !== hitTarget && z.row === pr.row && Math.abs(z.colPos - hitTarget.colPos) <= 0.95) {
                            damageZombie(z, pr.splashDmg, false, 0);
                        }
                    });
                    state.projectiles.splice(i, 1);
                } else if (pr.colPos > COLS + 0.8) {
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
            if (pr.kind === "cannon") {
                pr.colPos += pr.speedCols * dt;
                pr.spin += dt * 11;
                if (pr.mega) {
                    for (const z of state.zombies) {
                        if (!z.dead && z.row === pr.row && !pr.hitIds.has(z.id) && Math.abs(z.colPos - pr.colPos) < 0.55) {
                            pr.hitIds.add(z.id);
                            const cx = b.x + (z.colPos + 0.5) * b.cellW;
                            const cy = b.y + (pr.row + 0.5) * b.cellH;
                            spawnVfx("explosion", cx, cy, 1.5, 0.45);
                            audio.playExplosion();
                            damageZombie(z, pr.dmg, false, pr.knockback || 1.2);
                            state.zombies.forEach((o) => {
                                if (!o.dead && o !== z && Math.abs(o.row - pr.row) <= 1 && Math.abs(o.colPos - z.colPos) <= 1.2) {
                                    damageZombie(o, pr.splashDmg, false, 0.25);
                                }
                            });
                        }
                    }
                    if (pr.colPos > COLS + 0.9) state.projectiles.splice(i, 1);
                } else {
                    let hitTarget = null;
                    let bestCol = Infinity;
                    for (const z of state.zombies) {
                        if (!z.dead && z.row === pr.row && Math.abs(z.colPos - pr.colPos) < 0.48 && z.colPos < bestCol) {
                            bestCol = z.colPos;
                            hitTarget = z;
                        }
                    }
                    if (hitTarget) {
                        const cx = b.x + (hitTarget.colPos + 0.5) * b.cellW;
                        const cy = b.y + (pr.row + 0.5) * b.cellH;
                        spawnVfx("explosion", cx, cy, 1.85, 0.52);
                        audio.playExplosion();
                        state.shakeTime = Math.max(state.shakeTime, 0.18);
                        damageZombie(hitTarget, pr.dmg, false, pr.knockback || 0.45);
                        state.zombies.forEach((o) => {
                            if (!o.dead && o !== hitTarget && Math.abs(o.row - pr.row) <= 1 && Math.abs(o.colPos - hitTarget.colPos) <= 1.35) {
                                damageZombie(o, pr.splashDmg, false, 0.15);
                            }
                        });
                        state.projectiles.splice(i, 1);
                    } else if (pr.colPos > COLS + 0.8) {
                        state.projectiles.splice(i, 1);
                    }
                }
                continue;
            }
            if (pr.kind === "boomerang") {
                pr.spin += dt * 14;
                pr.colPos += pr.dir * pr.speedCols * dt;
                const hitSet = pr.dir > 0 ? pr.hitOut : pr.hitBack;
                const pierceCap = pr.mega ? 5 : 4;
                if (hitSet.size < pierceCap) {
                    for (const z of state.zombies) {
                        if (!z.dead && z.row === pr.row && !hitSet.has(z.id) && Math.abs(z.colPos - pr.colPos) < 0.44) {
                            hitSet.add(z.id);
                            damageZombie(z, pr.dmg, false, 0);
                            if (hitSet.size >= pierceCap) break;
                        }
                    }
                }
                if (pr.dir > 0 && pr.colPos >= pr.maxCol) {
                    pr.dir = -1;
                } else if (pr.dir < 0 && pr.colPos <= pr.homeCol) {
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
            if (pr.kind === "star") {
                pr.colPos += pr.vxCols * dt;
                pr.rowPos += pr.vyRows * dt;
                pr.spin += dt * 12;
                let removed = false;
                for (const z of state.zombies) {
                    if (!z.dead && !pr.hitIds.has(z.id) && Math.abs(z.row - pr.rowPos) < 0.58 && Math.abs(z.colPos - pr.colPos) < 0.46) {
                        pr.hitIds.add(z.id);
                        damageZombie(z, pr.dmg, false, 0);
                        if (pr.hitIds.size >= (pr.pierce || 1)) {
                            state.projectiles.splice(i, 1);
                            removed = true;
                            break;
                        }
                    }
                }
                if (!removed && (pr.colPos < -0.6 || pr.colPos > COLS + 0.8 || pr.rowPos < -0.8 || pr.rowPos > ROWS - 0.1)) {
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
            if (pr.kind === "butter" || pr.kind === "kernel") {
                pr.progress += dt / pr.flightDuration;
                pr.colPos = pr.startCol + (pr.targetCol - pr.startCol) * pr.progress;
                if (pr.progress >= 1) {
                    let hitZ = null;
                    let bestD = Infinity;
                    for (const z of state.zombies) {
                        if (!z.dead && z.row === pr.row) {
                            const d = Math.abs(z.colPos - pr.targetCol);
                            if (d < bestD && d <= 0.95) {
                                bestD = d;
                                hitZ = z;
                            }
                        }
                    }
                    if (!hitZ) {
                        hitZ = state.zombies.find((z) => !z.dead && z.row === pr.row && z.colPos >= pr.startCol - 0.2) || null;
                    }
                    if (hitZ) {
                        damageZombie(hitZ, pr.dmg, false, 0);
                        if (pr.kind === "butter") {
                            const stunSec = hitZ.isBoss ? 1.5 : (pr.stun || 2.6);
                            hitZ.freezeTimer = Math.max(hitZ.freezeTimer, stunSec);
                            hitZ.buttered = Math.max(hitZ.buttered, stunSec);
                            const zx = b.x + (hitZ.colPos + 0.5) * b.cellW;
                            const zy = b.y + (hitZ.row + 0.45) * b.cellH;
                            spawnVfx("shield", zx, zy, pr.mega ? 1.25 : 0.85, 0.38);
                            audio.playPickup();
                        }
                    }
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
            if (pr.kind === "thorn") {
                pr.colPos += pr.speedCols * dt;
                let removed = false;
                for (const z of state.zombies) {
                    if (!z.dead && z.row === pr.row && !pr.hitIds.has(z.id) && Math.abs(z.colPos - pr.colPos) < 0.42) {
                        pr.hitIds.add(z.id);
                        const dmg = z.type === "balloon" ? Math.round(pr.dmg * 2.5) : pr.dmg;
                        damageZombie(z, dmg, false, 0);
                        if (pr.hitIds.size >= (pr.pierce || 3)) {
                            state.projectiles.splice(i, 1);
                            removed = true;
                            break;
                        }
                    }
                }
                if (!removed && pr.colPos > COLS + 0.8) {
                    state.projectiles.splice(i, 1);
                }
                continue;
            }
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

        for (let i = state.zombies.length - 1; i >= 0; i--) {
            const z = state.zombies[i];
            if (z.dead) continue;
            if (z.hurtFlash > 0) z.hurtFlash = Math.max(0, z.hurtFlash - dt);
            if (z.chillTimer > 0) z.chillTimer = Math.max(0, z.chillTimer - dt);
            if (z.buttered > 0) z.buttered = Math.max(0, z.buttered - dt);
            if (z.vaultAnim > 0) z.vaultAnim = Math.max(0, z.vaultAnim - dt);
            if (z.freezeTimer > 0) {
                z.freezeTimer = Math.max(0, z.freezeTimer - dt);
                continue;
            }

            if (z.isWizard && z.colPos < COLS - 0.2 && z.colPos > 1.2) {
                z.castTimer -= dt;
                if (z.castTimer <= 0) {
                    const targetAhead = state.plants.some(
                        (p) => p.hp > 0 && p.type !== "spikeweed" && p.row === z.row && p.col < z.colPos
                    );
                    if (targetAhead && state.bossProjectiles.length < 18) {
                        state.bossProjectiles.push({
                            row: z.row,
                            colPos: z.colPos - 0.3,
                            speedCols: 2.35,
                            dmg: 65,
                            spin: 0,
                            isWizardOrb: true
                        });
                        audio.playShoot();
                    }
                    z.castTimer = 5.2 + Math.random() * 1.4;
                }
            }

            if (z.isBoss) {
                z.rowVisual += (z.targetRow - z.rowVisual) * Math.min(1, dt * 4.5);
                z.row = Math.max(0, Math.min(ROWS - 1, Math.round(z.rowVisual)));
                const skillPace = z.enraged ? 0.72 : 1.0;

                z.laneTimer -= dt;
                if (z.laneTimer <= 0) {
                    const nextRow = (z.targetRow + 1 + Math.floor(Math.random() * (ROWS - 1))) % ROWS;
                    z.targetRow = nextRow;
                    z.laneTimer = (3.8 + Math.random() * 1.4) * skillPace;
                }

                z.summonTimer -= dt;
                if (z.summonTimer <= 0) {
                    summonBossEscorts(z);
                    z.summonTimer = (6.2 + Math.random() * 1.6) * skillPace;
                }

                z.orbTimer -= dt;
                if (z.orbTimer <= 0) {
                    const b = state.board;
                    const shotCount = z.enraged ? 2 : 1;
                    for (let s = 0; s < shotCount; s++) {
                        const orbRow = s === 0 ? z.row : (z.row + 1 + Math.floor(Math.random() * 2)) % ROWS;
                        if (state.bossProjectiles.length >= 18) state.bossProjectiles.shift();
                        state.bossProjectiles.push({
                            row: orbRow,
                            colPos: Math.max(1.2, z.colPos - 0.35),
                            speedCols: z.enraged ? 2.65 : 2.3,
                            dmg: z.enraged ? 155 : 120,
                            spin: 0
                        });
                        spawnVfx("explosion", b.x + (z.colPos + 0.1) * b.cellW, b.y + (orbRow + 0.5) * b.cellH, 0.85, 0.3);
                    }
                    audio.playShoot();
                    setBanner(z.enraged ? "🔥 僵尸博士双发等离子火球！" : "💥 小心！僵尸博士发射火球了！", 1.8);
                    z.orbTimer = (4.6 + Math.random() * 1.3) * skillPace;
                }
            }

            const blocker = state.plants.find(
                (p) => p.hp > 0 && p.type !== "spikeweed" && p.row === z.row && z.colPos >= p.col - 0.15 && z.colPos <= p.col + 0.55
            );
            if (blocker) {
                if (z.hasPole) {
                    if (blocker.type === "tallnut") {
                        z.hasPole = false;
                        z.speedCols *= 0.65;
                        z.colPos = Math.min(COLS + 0.2, z.colPos + 0.28);
                        const bx = state.board.x + (blocker.col + 0.5) * state.board.cellW;
                        const by = state.board.y + (blocker.row + 0.5) * state.board.cellH;
                        spawnVfx("shield", bx, by, 0.9, 0.4);
                        audio.playShield();
                        setBanner("🛡️ 高坚果稳稳拦住了撑杆跳僵尸！", 1.8);
                    } else {
                        z.hasPole = false;
                        z.vaultAnim = 0.42;
                        z.speedCols *= 0.68;
                        z.colPos = Math.max(0.15, blocker.col - 0.65);
                        audio.playPickup();
                    }
                } else {
                    const dmg = z.dps * (z.chillTimer > 0 ? 0.6 : 1) * dt;
                    damagePlant(blocker, dmg);
                }
            } else {
                const moveMul = z.chillTimer > 0 ? 0.42 : (z.isBoss && z.enraged ? 1.25 : 1.0);
                const frontLimit = z.isBoss ? (z.enraged ? 3.8 : 4.9) : -1;
                if (!z.isBoss || z.colPos > frontLimit) {
                    z.colPos -= z.speedCols * moveMul * dt;
                }
            }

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

        const bNow = state.board;
        for (let i = state.bossProjectiles.length - 1; i >= 0; i--) {
            const orb = state.bossProjectiles[i];
            orb.colPos -= orb.speedCols * dt;
            orb.spin += dt * 7.5;
            if (orb.colPos < -0.45) {
                state.bossProjectiles.splice(i, 1);
                continue;
            }
            const hitPlant = state.plants.find(
                (p) => p.hp > 0 && p.type !== "spikeweed" && p.row === orb.row && Math.abs(p.col - orb.colPos) <= 0.48
            );
            if (hitPlant) {
                damagePlant(hitPlant, orb.dmg);
                const hx = bNow.x + (hitPlant.col + 0.5) * bNow.cellW;
                const hy = bNow.y + (hitPlant.row + 0.5) * bNow.cellH;
                spawnVfx("explosion", hx, hy, 1.25, 0.42);
                audio.playExplosion();
                state.bossProjectiles.splice(i, 1);
            }
        }

        state.mowers.forEach((m) => {
            if (!m.active || m.state !== "running") return;
            if (!m.hitBossIds) m.hitBossIds = new Set();
            m.xCol += 5.8 * dt;
            state.zombies.forEach((z) => {
                if (!z.dead && z.row === m.row && z.colPos <= m.xCol + 0.55) {
                    if (z.isBoss) {
                        if (!m.hitBossIds.has(z.id)) {
                            m.hitBossIds.add(z.id);
                            damageZombie(z, 550, false, 0);
                            z.colPos = Math.min(COLS - 0.15, z.colPos + 1.8);
                            setBanner("🚜 割草机撞退了僵尸博士！", 1.8);
                        }
                    } else {
                        damageZombie(z, 9999, false, 0);
                    }
                }
            });
            if (m.xCol > COLS + 0.8) {
                m.active = false;
                m.state = "used";
            }
        });
        state.zombies = state.zombies.filter((z) => !z.dead);

        for (let i = state.vfx.length - 1; i >= 0; i--) {
            state.vfx[i].life -= dt;
            if (state.vfx[i].life <= 0) state.vfx.splice(i, 1);
        }
        for (let i = state.bolts.length - 1; i >= 0; i--) {
            state.bolts[i].life -= dt;
            if (state.bolts[i].life <= 0) state.bolts.splice(i, 1);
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

        const stCfg = stageConfigFor(state.stage);
        if (stCfg.skyTint) {
            ctx.fillStyle = stCfg.skyTint;
            ctx.fillRect(0, 0, w, h);
        }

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

        const unitSize = Math.min(b.cellW * 0.92, b.cellH * 0.86);
        state.mowers.forEach((m) => {
            if (!m.active) return;
            const mx = b.x + m.xCol * b.cellW;
            const my = b.y + (m.row + 0.56) * b.cellH;
            drawContainedSprite(ctx, images.propMower, mx, my, unitSize * 0.84, unitSize * 0.84, 0);
        });

        state.plants.forEach((p) => {
            const def = PLANT_DEFS[p.type];
            const center = cellCenter(p.row, p.col);
            let bobY = Math.sin(state.elapsed * 3.2 + p.animSeed) * 2.4;
            let spriteScale = 0.94;
            let rot = 0;

            if (p.type === "potatomine" && p.armTimer > 0) {
                bobY += 5;
                spriteScale = 0.78;
            } else if (p.type === "potatomine") {
                const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 8);
                ctx.fillStyle = `rgba(248, 113, 113, ${0.18 + pulse * 0.22})`;
                ctx.beginPath();
                ctx.arc(center.x, center.y - unitSize * 0.25, unitSize * 0.22, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.type === "spikeweed") {
                bobY = unitSize * 0.14;
                spriteScale = 0.9;
            } else if (p.type === "tallnut") {
                bobY = -3 + Math.sin(state.elapsed * 2.4 + p.animSeed) * 1.6;
                spriteScale = 1.06;
            } else if (p.type === "jalapeno") {
                const pulse = Math.sin(state.elapsed * 26) * 0.08;
                spriteScale = 0.96 + pulse;
                ctx.fillStyle = "rgba(249, 115, 22, 0.34)";
                ctx.beginPath();
                ctx.arc(center.x, center.y, unitSize * 0.46, 0, Math.PI * 2);
                ctx.fill();
            }

            if (p.type === "chomper" && p.chewTimer > 0) {
                bobY = Math.sin(state.elapsed * 9) * 3.2;
                rot = Math.sin(state.elapsed * 8) * 0.05;
            }
            let offsetX = 0;
            if (p.chompAnim > 0) spriteScale = 1.06;
            if (p.punchAnim > 0) {
                offsetX = (p.punchDir || 1) * 7;
                spriteScale = 1.05;
            }

            ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
            ctx.beginPath();
            ctx.ellipse(center.x, center.y + unitSize * 0.36, unitSize * 0.3, unitSize * 0.1, 0, 0, Math.PI * 2);
            ctx.fill();

            if (p.hurtFlash > 0 || (p.type === "potatomine" && p.armTimer > 0)) ctx.globalAlpha = 0.78;
            drawContainedSprite(ctx, images[def.imgKey], center.x + offsetX, center.y + bobY, unitSize * spriteScale, unitSize * spriteScale, rot);
            ctx.globalAlpha = 1;

            if (p.armored > 0) {
                ctx.globalAlpha = 0.72;
                drawContainedSprite(ctx, images.vfxShield, center.x, center.y, unitSize * 1.05, unitSize * 1.05, 0);
                ctx.globalAlpha = 1;
            }

            if (p.type === "chomper" && p.chewTimer > 0) {
                const ratio = Math.max(0, 1 - p.chewTimer / def.chewDuration);
                const bw = unitSize * 0.64;
                ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
                ctx.fillRect(center.x - bw * 0.5, center.y - unitSize * 0.48, bw, 5);
                ctx.fillStyle = "#e879f9";
                ctx.fillRect(center.x - bw * 0.5, center.y - unitSize * 0.48, bw * ratio, 5);
            } else if (p.type === "potatomine" && p.armTimer > 0) {
                const ratio = Math.max(0, 1 - p.armTimer / def.armDuration);
                const bw = unitSize * 0.62;
                ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
                ctx.fillRect(center.x - bw * 0.5, center.y - unitSize * 0.48, bw, 5);
                ctx.fillStyle = "#facc15";
                ctx.fillRect(center.x - bw * 0.5, center.y - unitSize * 0.48, bw * ratio, 5);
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

        state.projectiles.forEach((pr) => {
            if (pr.kind === "melon" || pr.kind === "wintermelon") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const arcY = Math.sin(Math.min(1, pr.progress) * Math.PI) * b.cellH * 0.92;
                const py = b.y + (pr.row + 0.45) * b.cellH - arcY;
                const mSize = Math.max(26, unitSize * 0.56);
                const mImg = pr.kind === "wintermelon" ? images.projWintermelon : images.projMelon;
                drawContainedSprite(ctx, mImg, px, py, mSize, mSize, pr.progress * Math.PI * 2.2);
                return;
            }
            if (pr.kind === "fireball") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const py = b.y + (pr.row + 0.45) * b.cellH;
                const fSize = Math.max(24, unitSize * (pr.mega ? 0.62 : 0.46));
                drawContainedSprite(ctx, images.projFireball, px, py, fSize, fSize, Math.sin(pr.spin) * 0.14);
                return;
            }
            if (pr.kind === "cannon") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const py = b.y + (pr.row + 0.45) * b.cellH;
                const cSize = Math.max(28, unitSize * (pr.mega ? 0.68 : 0.52));
                drawContainedSprite(ctx, images.projCoconut, px, py, cSize, cSize, pr.spin);
                return;
            }
            if (pr.kind === "boomerang") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const py = b.y + (pr.row + 0.45) * b.cellH;
                const bSize = Math.max(24, unitSize * 0.48);
                drawContainedSprite(ctx, images.projBoomerang, px, py, bSize, bSize, pr.spin);
                return;
            }
            if (pr.kind === "star") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const py = b.y + (pr.rowPos + 0.48) * b.cellH;
                const sSize = Math.max(22, unitSize * (pr.mega ? 0.56 : 0.44));
                drawContainedSprite(ctx, images.projStar, px, py, sSize, sSize, pr.spin);
                return;
            }
            if (pr.kind === "butter" || pr.kind === "kernel") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const arcY = Math.sin(Math.min(1, pr.progress) * Math.PI) * b.cellH * 0.85;
                const py = b.y + (pr.row + 0.45) * b.cellH - arcY;
                const kSize = pr.kind === "butter"
                    ? Math.max(24, unitSize * (pr.mega ? 0.56 : 0.46))
                    : Math.max(16, unitSize * 0.28);
                drawContainedSprite(ctx, images.projButter, px, py, kSize, kSize, pr.progress * Math.PI * 1.6);
                return;
            }
            if (pr.kind === "thorn") {
                const px = b.x + (pr.colPos + 0.5) * b.cellW;
                const py = b.y + (pr.row + 0.45) * b.cellH;
                const tSize = Math.max(22, unitSize * (pr.mega ? 0.58 : 0.44));
                drawContainedSprite(ctx, images.projThorn, px, py, tSize, tSize, 0);
                return;
            }
            const px = b.x + (pr.colPos + 0.5) * b.cellW;
            const py = b.y + (pr.row + 0.45) * b.cellH;
            const pSize = Math.max(20, unitSize * 0.38);
            const pImg = pr.kind === "ice" ? images.projIce : images.projPea;
            drawContainedSprite(ctx, pImg, px, py, pSize, pSize, 0);
        });

        state.zombies.forEach((z) => {
            const def = ZOMBIE_DEFS[z.type];
            const zScale = z.scale || 1.0;
            const zRow = z.isBoss ? z.rowVisual : z.row;
            const zx = b.x + (z.colPos + 0.5) * b.cellW;
            const floatLift = (z.type === "balloon" && z.hp > z.maxHp * 0.5) ? -14 + Math.sin(state.elapsed * 4 + z.waddleSeed) * 3 : 0;
            const vaultLift = z.vaultAnim > 0 ? -Math.sin((z.vaultAnim / 0.42) * Math.PI) * b.cellH * 0.65 : 0;
            const zy = b.y + (zRow + 0.48) * b.cellH + floatLift + vaultLift;
            const rot = z.freezeTimer > 0
                ? 0
                : Math.sin(state.elapsed * (z.chillTimer > 0 ? 3.2 : 6.0) + z.waddleSeed) * (z.isBoss ? 0.035 : 0.06);

            if (z.isBoss && z.enraged) {
                const pulse = 1 + Math.sin(state.elapsed * 9) * 0.08;
                ctx.save();
                ctx.fillStyle = "rgba(239, 68, 68, 0.34)";
                ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(zx, zy, unitSize * 0.66 * zScale * pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }

            if (z.dropsFood) {
                ctx.save();
                ctx.fillStyle = "rgba(74, 222, 128, 0.36)";
                ctx.beginPath();
                ctx.ellipse(zx, b.y + (zRow + 0.48) * b.cellH + unitSize * 0.35, unitSize * 0.42 * zScale, unitSize * 0.14, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else {
                ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
                ctx.beginPath();
                ctx.ellipse(zx, b.y + (zRow + 0.48) * b.cellH + unitSize * 0.36, unitSize * 0.32 * zScale, unitSize * 0.1, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            if (z.hurtFlash > 0) ctx.globalAlpha = 0.72;
            drawContainedSprite(ctx, images[def.imgKey], zx, zy, unitSize * 1.02 * zScale, unitSize * 1.02 * zScale, rot);
            ctx.globalAlpha = 1;

            if (z.isBoss && z.shieldHp > 0) {
                ctx.save();
                ctx.globalAlpha = 0.78;
                drawContainedSprite(ctx, images.vfxShield, zx, zy, unitSize * 1.48 * zScale, unitSize * 1.48 * zScale, state.elapsed * 1.4);
                ctx.restore();
            }

            if (z.freezeTimer > 0) {
                ctx.fillStyle = "rgba(125, 211, 252, 0.44)";
                ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(zx, zy, unitSize * 0.48 * zScale, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else if (z.chillTimer > 0) {
                ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
                ctx.beginPath();
                ctx.arc(zx, zy, unitSize * 0.42 * zScale, 0, Math.PI * 2);
                ctx.fill();
            }

            if (z.buttered > 0) {
                drawContainedSprite(ctx, images.projButter, zx, zy - unitSize * 0.42 * zScale, unitSize * 0.48, unitSize * 0.48, 0);
            }

            if (!z.isBoss && z.hp < z.maxHp) {
                const ratio = Math.max(0, z.hp / z.maxHp);
                const bw = unitSize * 0.7 * zScale;
                ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
                ctx.fillRect(zx - bw * 0.5, zy - unitSize * 0.54 * zScale, bw, 5);
                ctx.fillStyle = (z.freezeTimer > 0 || z.chillTimer > 0) ? "#38bdf8" : "#facc15";
                ctx.fillRect(zx - bw * 0.5, zy - unitSize * 0.54 * zScale, bw * ratio, 5);
            }
        });

        state.bossProjectiles.forEach((orb) => {
            const ox = b.x + (orb.colPos + 0.5) * b.cellW;
            const oy = b.y + (orb.row + 0.48) * b.cellH;
            const oSize = Math.max(20, unitSize * (orb.isWizardOrb ? 0.44 : 0.62));
            drawContainedSprite(ctx, images.projBossOrb, ox, oy, oSize, oSize, orb.spin);
        });

        state.bolts.forEach((bolt) => {
            const alpha = Math.max(0, bolt.life / bolt.maxLife);
            const bw = bolt.width || 6.5;
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.globalAlpha = alpha * 0.88;
            ctx.strokeStyle = bolt.color;
            ctx.lineWidth = bw;
            ctx.beginPath();
            bolt.points.forEach((pt, idx) => {
                if (idx === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
            });
            ctx.stroke();

            ctx.globalAlpha = alpha;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(2.2, bw * 0.36);
            ctx.stroke();
            ctx.restore();
        });

        state.collectibles.forEach((c) => {
            const pulse = 1 + Math.sin(state.elapsed * 5) * 0.08;
            const cImg = c.kind === "sun" ? images.itemSun : images.itemPlantfood;
            const cSize = Math.max(38, unitSize * 0.72) * pulse;
            drawContainedSprite(ctx, cImg, c.x, c.y, cSize, cSize, 0);
        });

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

        const activeBoss = state.zombies.find((z) => !z.dead && z.isBoss);
        if (activeBoss) {
            const barW = Math.min(w - 36, 360);
            const barH = 26;
            const bx = (w - barW) * 0.5;
            const by = Math.max(6, b.y + 4);
            const hpRatio = Math.max(0, activeBoss.hp / activeBoss.maxHp);
            const shieldRatio = activeBoss.shieldHp > 0 && activeBoss.maxShieldHp > 0
                ? Math.min(1, activeBoss.shieldHp / activeBoss.maxShieldHp)
                : 0;
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
            ctx.strokeStyle = activeBoss.enraged ? "#ef4444" : "#facc15";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx, by, barW, barH, 13);
            ctx.fill();
            ctx.stroke();

            const innerX = bx + 6;
            const innerY = by + 5;
            const innerW = barW - 12;
            const innerH = barH - 10;
            ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
            ctx.beginPath();
            ctx.roundRect(innerX, innerY, innerW, innerH, 8);
            ctx.fill();

            if (hpRatio > 0) {
                const hpGrad = ctx.createLinearGradient(innerX, 0, innerX + innerW, 0);
                hpGrad.addColorStop(0, activeBoss.enraged ? "#dc2626" : "#ea580c");
                hpGrad.addColorStop(1, activeBoss.enraged ? "#f97316" : "#facc15");
                ctx.fillStyle = hpGrad;
                ctx.beginPath();
                ctx.roundRect(innerX, innerY, Math.max(8, innerW * hpRatio), innerH, 8);
                ctx.fill();
            }

            if (shieldRatio > 0) {
                ctx.fillStyle = "rgba(56, 189, 248, 0.78)";
                ctx.beginPath();
                ctx.roundRect(innerX, innerY, Math.max(6, innerW * shieldRatio), innerH, 8);
                ctx.fill();
            }

            ctx.fillStyle = "#ffffff";
            ctx.font = "800 11px 'PingFang SC', 'Microsoft YaHei', sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            const bossTitle = activeBoss.enraged ? "🔥 狂暴僵尸博士" : "🤖 僵尸博士";
            ctx.fillText(bossTitle, innerX + 6, by + barH * 0.5 + 0.5);
            ctx.textAlign = "right";
            const hpLabel = activeBoss.shieldHp > 0
                ? `🛡️${Math.ceil(activeBoss.shieldHp)} | ${Math.ceil(activeBoss.hp)}`
                : `${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp}`;
            ctx.fillText(hpLabel, innerX + innerW - 6, by + barH * 0.5 + 0.5);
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
            const activeBoss = state.zombies.find((z) => !z.dead && z.isBoss);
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
                bossActive: Boolean(activeBoss),
                bossHp: activeBoss ? Math.ceil(activeBoss.hp) : 0,
                mowersLeft: state.mowers.filter((m) => m.active).length,
                selectedPlant: state.selectedPlant,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
