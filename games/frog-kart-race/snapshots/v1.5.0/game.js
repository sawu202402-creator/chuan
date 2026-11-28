/**
 * games/frog-kart-race/game.js - 《🏎️ 青蛙飞车：森林竞速大赛》(v1.4.0 深泥坑打滑与岔路口飞跃换赛道版)
 * 特性：
 * 1. 经典第三人称车尾追逐伪3D视角：晴空远林无接缝视差背景、大起伏陡坡、发卡急弯与多主题赛段转换；
 * 2. 真实泥坑物理反馈：踩进大泥坑会急刹打滑并剧烈减速，需扭动脱困或喷射氮气/护盾破局；
 * 3. 新增「岔路口绿箭头跳台」二选一刺激玩法：两条车道被警戒路障堵死，看准唯一通畅道冲上木跳台即可腾空飞跃陷阱、换入全新赛道！
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-kart-race/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgSky: `${ASSET_BASE}bg_sky_forest.webp`,
        bgMeadow: `${ASSET_BASE}bg_meadow.webp`,
        trackRoad: `${ASSET_BASE}track_road.webp`,
        finishLine: `${ASSET_BASE}finish_line.png`,
        kartFrogRear: `${ASSET_BASE}kart_frog_rear.png`,
        kartRabbitRear: `${ASSET_BASE}kart_rabbit_rear.png`,
        kartMouseRear: `${ASSET_BASE}kart_mouse_rear.png`,
        kartSquirrelRear: `${ASSET_BASE}kart_squirrel_rear.png`,
        propTree3d: `${ASSET_BASE}prop_tree_3d.png`,
        propBush3d: `${ASSET_BASE}prop_bush_3d.png`,
        propArch3d: `${ASSET_BASE}prop_arch_3d.png`,
        propRampGate: `${ASSET_BASE}prop_ramp_gate.png`,
        propMagicDoor: `${ASSET_BASE}prop_magic_door.png`,
        obsCone3d: `${ASSET_BASE}obs_cone_3d.png`,
        obsBoulder3d: `${ASSET_BASE}obs_boulder_3d.png`,
        obsBanana3d: `${ASSET_BASE}obs_banana_3d.png`,
        obsPuddle: `${ASSET_BASE}obs_puddle.png`,
        obsPothole: `${ASSET_BASE}obs_pothole.png`,
        obsBarrier3d: `${ASSET_BASE}obs_barrier_3d.png`,
        itemCoin: `${ASSET_BASE}item_coin.png`,
        itemNitro: `${ASSET_BASE}item_nitro.png`,
        itemBoostPad: `${ASSET_BASE}item_boost_pad.png`,
        itemWrench: `${ASSET_BASE}item_wrench.png`,
        vfxFlame: `${ASSET_BASE}vfx_nitro_flame.png`,
        vfxTireSmoke: `${ASSET_BASE}vfx_tire_smoke.png`,
        vfxMudSplash: `${ASSET_BASE}vfx_mud_splash.png`,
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
    const finishOverlay = document.getElementById("finishOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");
    const turnWarningEl = document.getElementById("turnWarning");

    const stageText = document.getElementById("stageText");
    const rankPill = document.getElementById("rankPill");
    const rankText = document.getElementById("rankText");
    const tirePill = document.getElementById("tirePill");
    const tireText = document.getElementById("tireText");
    const scoreText = document.getElementById("scoreText");
    const speedText = document.getElementById("speedText");
    const distText = document.getElementById("distText");

    const startBtn = document.getElementById("startBtn");
    const nextStageBtn = document.getElementById("nextStageBtn");
    const replayStageBtn = document.getElementById("replayStageBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const resumeBtn = document.getElementById("resumeBtn");
    const diffPicker = document.getElementById("difficultyPicker");

    const finishTitle = document.getElementById("finishTitle");
    const finishSubtitle = document.getElementById("finishSubtitle");
    const podiumList = document.getElementById("podiumList");
    const finalRankText = document.getElementById("finalRankText");
    const finalScoreText = document.getElementById("finalScoreText");
    const finalHighScoreText = document.getElementById("finalHighScoreText");

    const SEG_LEN = 80;
    const DRAW_DIST = 92;
    const CAM_BACK_DIST = 220;
    const CAM_HEIGHT = 104;

    const DIFFICULTY_CFG = {
        standard: {
            label: "🌟 标准",
            baseSpeed: 650,
            steerSpeed: 2.15,
            driftMul: 0.74,
            curveMul: 0.92,
            hillMul: 0.85,
            obsStep: 8,
            rivalBaseMul: 0.93
        },
        challenge: {
            label: "🔥 挑战",
            baseSpeed: 760,
            steerSpeed: 2.38,
            driftMul: 1.14,
            curveMul: 1.24,
            hillMul: 1.12,
            obsStep: 6,
            rivalBaseMul: 0.99
        },
        master: {
            label: "⚡ 大师",
            baseSpeed: 855,
            steerSpeed: 2.60,
            driftMul: 1.38,
            curveMul: 1.44,
            hillMul: 1.28,
            obsStep: 5,
            rivalBaseMul: 1.045
        }
    };

    const STAGES = [
        { stage: 1, name: "阳光急弯林道", totalSegs: 340, displayMeters: 2100 },
        { stage: 2, name: "巨石拱门峡谷", totalSegs: 420, displayMeters: 2600 },
        { stage: 3, name: "大师森林冠军道", totalSegs: 500, displayMeters: 3200 }
    ];

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-kart-race");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "nitro", label: "氮气加速", icon: "🔥", size: "lg", color: "#f97316", key: "Space" },
            { id: "shield", label: "泡泡护盾", icon: "🛡️", size: "md", color: "#38bdf8", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "finished"
        perspective: "chase3d",
        difficulty: "challenge",
        stageIdx: 0,
        cupScore: 0,
        highScore: storage.getHighScore(),
        frameCount: 0,
        elapsed: 0,
        launchBannerTimer: 0,
        trackZoneIdx: 0,
        zoneBannerText: "",
        zoneBannerTimer: 0,
        skyOffset: 0,
        segments: [],
        racers: [],
        bursts: [],
        particles: [],
        popups: [],
        lastStanding: []
    };

    function currentStageCfg() {
        return STAGES[state.stageIdx % STAGES.length];
    }

    function currentDiffCfg() {
        return DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.challenge;
    }

    function smoothstep(edge0, edge1, x) {
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
        return t * t * (3 - 2 * t);
    }

    function buildCourseSegments() {
        const cfg = currentStageCfg();
        const diff = currentDiffCfg();
        const total = cfg.totalSegs;
        state.segments = [];

        // Build challenging track geometry with hairpin S-curves and roller-coaster hills
        const sections = [
            { span: 20, curve: 0.0, hill: 0.0 },
            { span: 30, curve: 3.1, hill: 34 },
            { span: 24, curve: -4.4, hill: -30 },
            { span: 34, curve: -4.9, hill: 38 },
            { span: 18, curve: 1.8, hill: -36 },
            { span: 32, curve: 5.2, hill: 32 },
            { span: 28, curve: -5.3, hill: -38 },
            { span: 16, curve: 0.0, hill: 28 },
            { span: 34, curve: 4.6, hill: -32 },
            { span: 30, curve: -5.1, hill: 36 },
            { span: 28, curve: 5.4, hill: -30 },
            { span: 26, curve: 0.0, hill: -14 }
        ];

        const curves = new Array(total).fill(0);
        const heights = new Array(total).fill(0);
        let cursor = 0;
        let secIdx = 0;
        let curY = 0;

        while (cursor < total) {
            const sec = sections[secIdx % sections.length];
            const len = Math.min(sec.span, total - cursor);
            const isFinishStraight = cursor >= total - 26;
            const cTarget = isFinishStraight ? 0 : sec.curve * diff.curveMul * (1 + state.stageIdx * 0.12);

            for (let k = 0; k < len; k++) {
                const idx = cursor + k;
                const blend = idx >= total - 24 ? 0 : Math.sin(Math.PI * Math.min(1, (k + 0.5) / len));
                curves[idx] = cTarget * (0.45 + 0.55 * blend);
                const hEnv = smoothstep(8, 28, idx) * smoothstep(total - 8, total - 28, idx);
                curY += (sec.hill * Math.cos((k / len) * Math.PI)) * 0.34 * (diff.hillMul || 1);
                curY = Math.max(-58, Math.min(72, curY));
                heights[idx] = curY * hEnv;
            }
            cursor += len;
            secIdx += 1;
        }

        const obsKinds = ["puddle", "pothole", "barrier", "cone", "boulder", "pothole", "puddle", "banana"];
        const lanes = [-0.56, 0.0, 0.56];
        const hazardHalfW = (kind) => (
            kind === "puddle" ? 0.36
                : (kind === "boulder" || kind === "barrier" || kind === "pothole" ? 0.34 : 0.22)
        );
        const gateSegs = [38, 108, 186, 264, 342, 420].filter((g) => g < total - 26);
        const gateMap = new Map();
        gateSegs.forEach((g, gateIdx) => {
            const openLaneIdx = (gateIdx + state.stageIdx) % 3;
            gateMap.set(g, {
                openLaneIdx,
                openX: lanes[openLaneIdx],
                gateIdx,
                doorOpen: 0,
                doorChimed: false
            });
            // Sweeping roundabout loop turn leading smoothly up to each opening Magic Portal Door
            const turnSign = gateIdx % 2 === 0 ? 1 : -1;
            const approachStart = Math.max(10, g - 18);
            const approachLen = g - approachStart;
            for (let s = approachStart; s < g && s < total - 24; s++) {
                const u = (s - approachStart) / Math.max(1, approachLen);
                curves[s] = Math.sin(Math.PI * u) * 4.4 * diff.curveMul * turnSign;
            }
            for (let s = g; s <= Math.min(total - 1, g + 3); s++) {
                curves[s] *= 0.28;
            }
        });

        for (let i = 0; i < total; i++) {
            const props = [];
            const items = [];
            const obstacles = [];
            const gateInfo = gateMap.get(i) || null;
            const inGateBuffer = gateSegs.some((g) => i >= g - 4 && i <= g + 6);
            const leadGate = gateMap.get(i + 2) || null;
            const trenchGate = gateMap.get(i - 3) || null;

            // Split-Gate Express Portal archways + regular forest arches
            if (gateInfo) {
                props.push({ kind: "arch", x: 0, scale: 1.05 });
            } else if (!inGateBuffer && i >= 46 && i <= total - 30 && i % 56 === 0) {
                props.push({ kind: "arch", x: 0, scale: 1.0 });
            }

            // Lush roadside upright trees & colorful flower bushes
            if (i % 3 === 0) {
                const sideLeft = -(1.42 + ((i * 17) % 70) / 100);
                const sideRight = 1.42 + ((i * 23) % 70) / 100;
                props.push({
                    kind: i % 6 === 0 ? "tree" : "bush",
                    x: sideLeft,
                    scale: i % 6 === 0 ? 1.15 : 0.88
                });
                props.push({
                    kind: i % 6 === 3 ? "tree" : "bush",
                    x: sideRight,
                    scale: i % 6 === 3 ? 1.18 : 0.86
                });
            }

            // Leading boost pad -> Open Express Jump Ramp & 2 Blocked Lanes -> Trap trench jumped over cleanly
            if (leadGate) {
                items.push({ id: `gpad_${i}`, kind: "boostPad", x: leadGate.openX, collectedBy: new Set() });
            }
            if (gateInfo) {
                items.push({
                    id: `ramp_${i}`,
                    kind: "expressRamp",
                    x: gateInfo.openX,
                    gateIdx: gateInfo.gateIdx,
                    collectedBy: new Set()
                });
                for (let lIdx = 0; lIdx < 3; lIdx++) {
                    if (lIdx === gateInfo.openLaneIdx) continue;
                    obstacles.push({
                        id: `gblk_${i}_${lIdx}`,
                        kind: "barrier",
                        x: lanes[lIdx],
                        halfW: 0.34,
                        smashed: false,
                        isGateBlocker: true
                    });
                }
            } else if (trenchGate) {
                obstacles.push({ id: `tr_${i}_l`, kind: "puddle", x: -0.56, halfW: 0.36, smashed: false });
                obstacles.push({ id: `tr_${i}_c`, kind: "pothole", x: 0.0, halfW: 0.34, smashed: false });
                obstacles.push({ id: `tr_${i}_r`, kind: "puddle", x: 0.56, halfW: 0.36, smashed: false });
            }

            // Guaranteed early showcase right off the starting line (center lane clear until seg 24!)
            if (i === 12) {
                obstacles.push({ id: "obs_12a", kind: "puddle", x: -0.50, halfW: 0.36, smashed: false });
                obstacles.push({ id: "obs_12b", kind: "cone", x: 0.54, halfW: 0.22, smashed: false });
            } else if (i === 16) {
                obstacles.push({ id: "obs_16a", kind: "pothole", x: 0.48, halfW: 0.34, smashed: false });
                obstacles.push({ id: "obs_16b", kind: "banana", x: -0.52, halfW: 0.22, smashed: false });
            } else if (i === 20) {
                obstacles.push({ id: "obs_20a", kind: "barrier", x: -0.48, halfW: 0.32, smashed: false });
                obstacles.push({ id: "obs_20b", kind: "boulder", x: 0.52, halfW: 0.32, smashed: false });
            } else if (i === 24) {
                obstacles.push({ id: "obs_24a", kind: "puddle", x: 0.0, halfW: 0.38, smashed: false });
                obstacles.push({ id: "obs_24b", kind: "pothole", x: -0.56, halfW: 0.34, smashed: false });
            }

            // Pickups: boost pads, star coins, nitro bottles, repair wrenches
            if (i >= 15 && i < total - 18 && !inGateBuffer) {
                if (i >= 16 && i % 24 === 16) {
                    const padLane = (((Math.floor(i / 24) * 3) % 3) - 1) * 0.52;
                    items.push({ id: `pad_${i}`, kind: "boostPad", x: padLane, collectedBy: new Set() });
                }
                if (i % 15 >= 3 && i % 15 <= 6) {
                    const waveX = Math.sin(i * 0.12) * 0.58;
                    items.push({ id: `coin_${i}`, kind: "coin", x: waveX, collected: false });
                }
                if (i >= 20 && i % 32 === 18) {
                    const nLane = (Math.floor(i / 32) % 2 === 0 ? -0.45 : 0.45);
                    items.push({ id: `nitro_${i}`, kind: "nitro", x: nLane, collected: false });
                }
                if (i === 21 || (i >= 36 && i % 18 === 0)) {
                    const wLane = lanes[(Math.floor(i / 18) + 1) % 3] * 0.85;
                    items.push({ id: `wrench_${i}`, kind: "wrench", x: wLane, collected: false });
                }

                // Ongoing dense slaloms & bumpy pothole zones (ALWAYS keep 1 lane open!)
                if (i >= 28 && i % diff.obsStep === 2) {
                    const obsIdx = Math.floor(i / diff.obsStep);
                    const kind = obsKinds[obsIdx % obsKinds.length];
                    const l1Idx = (obsIdx * 5 + state.stageIdx) % 3;
                    const lane1 = lanes[l1Idx];
                    obstacles.push({
                        id: `obs_${i}`,
                        kind,
                        x: lane1,
                        halfW: hazardHalfW(kind),
                        smashed: false
                    });
                    if (obsIdx % 2 === 0 || state.difficulty === "master" || state.stageIdx >= 1) {
                        const l2Idx = (l1Idx + 1) % 3;
                        const lane2 = lanes[l2Idx];
                        const kind2 = obsKinds[(obsIdx + 3) % obsKinds.length];
                        obstacles.push({
                            id: `obs2_${i}`,
                            kind: kind2,
                            x: lane2,
                            halfW: hazardHalfW(kind2),
                            smashed: false
                        });
                    }
                }

                // Extra bumpy pothole stretches while still preserving at least 1 smooth lane
                if (i >= 40 && i < total - 24 && (i % 42 === 0 || i % 42 === 4) && obstacles.length < 2) {
                    const candidateLane = lanes[(Math.floor(i / 4) + state.stageIdx) % 3];
                    const hasCollision = obstacles.some((o) => Math.abs(o.x - candidateLane) < 0.25);
                    const chosenLane = hasCollision
                        ? (lanes.find((l) => obstacles.every((o) => Math.abs(o.x - l) > 0.25)) ?? candidateLane)
                        : candidateLane;
                    obstacles.push({
                        id: `pot_${i}`,
                        kind: "pothole",
                        x: chosenLane,
                        halfW: 0.34,
                        smashed: false
                    });
                }
            }

            state.segments.push({
                index: i,
                z: i * SEG_LEN,
                y: heights[i],
                curve: curves[i],
                props,
                items,
                obstacles,
                splitGate: gateInfo,
                isFinishBanner: i === 6 || i === total - 14
            });
        }
    }

    function createRacers() {
        const diff = currentDiffCfg();
        state.racers = [
            {
                id: "frog",
                name: "🐸 小青蛙 (你)",
                shortName: "🐸 我",
                isPlayer: true,
                spriteKey: "kartFrogRear",
                badgeColor: "#22c55e",
                z: 6.0 * SEG_LEN,
                x: -0.20,
                speed: 0,
                steer: 0,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                nitro: 48,
                boostTimer: 0,
                shieldTimer: 0,
                shieldCd: 0,
                hitInvuln: 0,
                tireHealth: 100,
                tireDamaged: false,
                offRoad: false,
                wobblePhase: 0,
                tireWarnCd: 0,
                smokeTimer: 0,
                bumpTimer: 0,
                mudBogTimer: 0,
                mudSlipDir: 1,
                jumpTimer: 0,
                finished: false,
                finishTime: 0
            },
            {
                id: "rabbit",
                name: "🐰 小兔子",
                shortName: "🐰 小兔",
                isPlayer: false,
                spriteKey: "kartRabbitRear",
                badgeColor: "#f97316",
                z: 6.0 * SEG_LEN,
                x: -0.74,
                speed: 0,
                baseMul: diff.rivalBaseMul * 0.995,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                mudBogTimer: 0,
                jumpTimer: 0,
                boostTimer: 0,
                aiNitroCd: 6.0,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                seed: 0.8
            },
            {
                id: "mouse",
                name: "🐭 小老鼠",
                shortName: "🐭 小鼠",
                isPlayer: false,
                spriteKey: "kartMouseRear",
                badgeColor: "#eab308",
                z: 6.0 * SEG_LEN,
                x: 0.30,
                speed: 0,
                baseMul: diff.rivalBaseMul * 0.975,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                mudBogTimer: 0,
                jumpTimer: 0,
                boostTimer: 0,
                aiNitroCd: 8.5,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                seed: 2.3
            },
            {
                id: "squirrel",
                name: "🐿️ 小松鼠",
                shortName: "🐿️ 松鼠",
                isPlayer: false,
                spriteKey: "kartSquirrelRear",
                badgeColor: "#f97316",
                z: 6.0 * SEG_LEN,
                x: 0.78,
                speed: 0,
                baseMul: diff.rivalBaseMul * 1.01,
                steer: 0,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                mudBogTimer: 0,
                jumpTimer: 0,
                boostTimer: 0,
                aiNitroCd: 7.2,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                seed: 3.7
            }
        ];
    }

    function getPlayer() {
        return state.racers[0];
    }

    function getSegAtZ(z) {
        const total = state.segments.length;
        if (total === 0) return null;
        const idx = Math.max(0, Math.min(total - 1, Math.floor(z / SEG_LEN)));
        return state.segments[idx];
    }

    function getInterpolatedSegY(z) {
        const total = state.segments.length;
        if (total === 0) return 0;
        const f = Math.max(0, z / SEG_LEN);
        const i0 = Math.max(0, Math.min(total - 1, Math.floor(f)));
        const i1 = Math.min(total - 1, i0 + 1);
        const t = Math.max(0, Math.min(1, f - i0));
        return state.segments[i0].y + (state.segments[i1].y - state.segments[i0].y) * t;
    }

    function getFinishZ() {
        const cfg = currentStageCfg();
        return (cfg.totalSegs - 14) * SEG_LEN;
    }

    function getLiveStandings() {
        return [...state.racers].sort((a, b) => {
            if (a.finished && b.finished) return a.finishTime - b.finishTime;
            if (a.finished) return -1;
            if (b.finished) return 1;
            const dz = b.z - a.z;
            if (Math.abs(dz) < 6 && a.isPlayer !== b.isPlayer) {
                return a.isPlayer ? -1 : 1;
            }
            return dz;
        });
    }

    function getPlayerRank() {
        const sorted = getLiveStandings();
        const idx = sorted.findIndex((r) => r.isPlayer);
        return idx >= 0 ? idx + 1 : 1;
    }

    function addPopup(z, x, text, color = "#fde047") {
        state.popups.push({
            z,
            x,
            yOff: 0,
            text,
            color,
            life: 0.95
        });
    }

    function addBurst(z, x, size = 90) {
        state.bursts.push({
            z,
            x,
            size,
            life: 0.42,
            maxLife: 0.42
        });
    }

    function addParticle(kind, z, x, vx = 0, vy = 35, size = 48, life = 0.45) {
        state.particles.push({
            kind,
            z,
            x,
            vx,
            vy,
            yOff: 0,
            size,
            life,
            maxLife: life
        });
    }

    function triggerNitroBurst(racer, duration = 1.2) {
        if (!racer || racer.nitro < 25) return false;
        racer.nitro = Math.max(0, racer.nitro - 25);
        racer.boostTimer = Math.max(racer.boostTimer, duration);
        racer.mudBogTimer = 0;
        racer.slowTimer = 0;
        audio.playBigLaser();
        addPopup(racer.z + SEG_LEN * 1.4, racer.x, "🔥 氮气狂飙！", "#fb923c");
        stage.triggerShake(5, 0.16);
        return true;
    }

    function triggerShield(racer) {
        if (!racer || racer.shieldCd > 0) return false;
        racer.shieldTimer = 3.2;
        racer.shieldCd = 9.0;
        racer.slowTimer = 0;
        racer.mudBogTimer = 0;
        racer.spinTimer = 0;
        racer.spinAngle = 0;
        if (racer.isPlayer) {
            racer.tireHealth = Math.min(100, (racer.tireHealth ?? 100) + 50);
            if (racer.tireHealth > 35) racer.tireDamaged = false;
        }
        audio.playShield();
        addPopup(racer.z + SEG_LEN * 1.4, racer.x, "🛡️ 泡泡护盾！", "#38bdf8");
        return true;
    }

    controls.onButtonPress("nitro", () => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        const p = getPlayer();
        if (p) triggerNitroBurst(p, 1.2);
    });

    controls.onButtonPress("shield", () => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        const p = getPlayer();
        if (p) triggerShield(p);
    });

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        const p = getPlayer();
        const cfg = currentStageCfg();
        const diff = currentDiffCfg();
        const rank = getPlayerRank();
        const medals = ["🥇", "🥈", "🥉", "🏅"];

        stageText.textContent = String(cfg.stage);
        rankText.textContent = String(rank);
        if (rankPill) {
            rankPill.firstChild.textContent = `${medals[rank - 1] || "🏁"} 第 `;
        }
        scoreText.textContent = String(state.cupScore);

        if (p) {
            const kmh = Math.round((p.speed / diff.baseSpeed) * 145);
            speedText.textContent = String(Math.max(0, kmh));
            const finishZ = getFinishZ();
            const frac = Math.max(0, Math.min(1, 1 - p.z / Math.max(1, finishZ)));
            distText.textContent = String(Math.round(frac * cfg.displayMeters));
            if (tireText) {
                const th = Math.round(p.tireHealth ?? 100);
                tireText.textContent = p.tireDamaged ? `${th}% 受损` : `${th}%`;
            }
            if (tirePill) {
                tirePill.classList.toggle("is-damaged", Boolean(p.tireDamaged));
                tirePill.classList.toggle("is-worn", !p.tireDamaged && (p.tireHealth ?? 100) < 75);
            }
            controls.setCharge("nitro", Math.max(0, Math.min(1, p.nitro / 100)));
            controls.setCooldown("shield", p.shieldCd, 9.0);
        }
    }

    function updateTurnWarning() {
        if (!turnWarningEl) return;
        if (state.phase !== "playing" || stage.isPaused()) {
            turnWarningEl.classList.add("is-hidden");
            turnWarningEl.classList.remove("is-extreme");
            turnWarningEl.classList.remove("is-gate");
            return;
        }
        const p = getPlayer();
        const baseSeg = Math.floor(p.z / SEG_LEN);
        let upcomingGate = null;
        let peakCurve = 0;
        let peakSlope = 0;
        let potholeCount = 0;
        for (let offset = 1; offset <= 30; offset++) {
            const seg = state.segments[baseSeg + offset];
            const next = state.segments[baseSeg + offset + 1];
            if (!seg) break;
            if (!upcomingGate && seg.splitGate) {
                upcomingGate = seg.splitGate;
            }
            if (offset < 8) continue;
            if (Math.abs(seg.curve) > Math.abs(peakCurve)) {
                peakCurve = seg.curve;
            }
            if (next) {
                const slope = next.y - seg.y;
                if (Math.abs(slope) > Math.abs(peakSlope)) {
                    peakSlope = slope;
                }
            }
            for (const obs of seg.obstacles) {
                if (!obs.smashed && obs.kind === "pothole") potholeCount += 1;
            }
        }
        if (upcomingGate) {
            turnWarningEl.classList.remove("is-extreme");
            turnWarningEl.classList.add("is-gate");
            const laneHints = [
                "🔀 前方岔路口！快冲【左道】飞跃换赛道！",
                "🔀 前方岔路口！快冲【中道】飞跃换赛道！",
                "🔀 前方岔路口！快冲【右道】飞跃换赛道！"
            ];
            turnWarningEl.textContent = state.difficulty === "master"
                ? "🔀 前方岔路口！快看准绿箭头冲过去！"
                : (laneHints[upcomingGate.openLaneIdx] || laneHints[0]);
            turnWarningEl.classList.remove("is-hidden");
            return;
        }
        turnWarningEl.classList.remove("is-gate");
        const extremeCurve = Math.abs(peakCurve) >= 4.2;
        turnWarningEl.classList.toggle("is-extreme", extremeCurve);
        if (extremeCurve) {
            turnWarningEl.textContent = peakCurve < 0 ? "⬅️⚠️ 超急左发卡弯！狠打方向！" : "➡️⚠️ 超急右发卡弯！狠打方向！";
            turnWarningEl.classList.remove("is-hidden");
        } else if (Math.abs(peakCurve) >= 2.2) {
            turnWarningEl.textContent = peakCurve < 0 ? "⬅️ 前方左急弯，注意压弯！" : "➡️ 前方右急弯，注意压弯！";
            turnWarningEl.classList.remove("is-hidden");
        } else if (Math.abs(peakSlope) >= 3.0) {
            turnWarningEl.textContent = peakSlope > 0 ? "⛰️ 前方大陡坡冲刺！" : "🎢 前方急降俯冲坡！";
            turnWarningEl.classList.remove("is-hidden");
        } else if (potholeCount >= 2) {
            turnWarningEl.textContent = "🕳️ 前方连续坑洼路障区！";
            turnWarningEl.classList.remove("is-hidden");
        } else {
            turnWarningEl.classList.add("is-hidden");
        }
    }

    function startStageRace(resetCupScore = false) {
        audio.unlock();
        audio.playButton();
        if (resetCupScore) {
            state.stageIdx = 0;
            state.cupScore = 0;
        }
        buildCourseSegments();
        createRacers();
        state.phase = "playing";
        state.elapsed = 0;
        state.trackZoneIdx = 0;
        state.zoneBannerText = "";
        state.zoneBannerTimer = 0;
        state.skyOffset = 0;
        state.launchBannerTimer = 1.05;
        state.bursts = [];
        state.particles = [];
        state.popups = [];
        state.lastStanding = [];
        stage.resume();
        pauseBtn.setAttribute("aria-pressed", "false");
        startOverlay.classList.add("is-hidden");
        finishOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        updateTurnWarning();
        syncHud();
    }

    function finishStageRace() {
        if (state.phase !== "playing") return;
        state.phase = "finished";
        if (turnWarningEl) turnWarningEl.classList.add("is-hidden");
        const finishZ = getFinishZ();

        const standings = [...state.racers].map((r) => {
            if (r.finished) return r;
            const remain = Math.max(0, finishZ - r.z);
            const estSpeed = Math.max(420, r.speed || 500);
            return {
                ...r,
                finishTime: state.elapsed + remain / estSpeed
            };
        }).sort((a, b) => a.finishTime - b.finishTime);

        state.lastStanding = standings;
        const playerRank = standings.findIndex((r) => r.isPlayer) + 1;
        const bonuses = [600, 420, 260, 150];
        state.cupScore += bonuses[playerRank - 1] || 150;

        const saved = storage.submitScore(state.cupScore);
        state.highScore = saved.highScore;
        audio.playLevelUp();

        const cfg = currentStageCfg();
        const titles = [
            "🏆 冠军！小青蛙冲过终点拿第一！",
            "🥈 亚军！紧咬对手只差一步！",
            "🥉 季军！多用氮气和飞跃就能超车！",
            "🐾 加油！绕弯开魔法大门就能逆袭！"
        ];
        finishTitle.textContent = titles[playerRank - 1] || titles[0];
        finishSubtitle.textContent =
            cfg.stage < 3
                ? `已完成第 ${cfg.stage} 赛段「${cfg.name}」，荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 150} 分)！`
                : `三赛段森林冠军杯完赛！荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 150} 分)！`;

        podiumList.innerHTML = "";
        const medals = ["🥇", "🥈", "🥉", "🏅"];
        standings.forEach((r, idx) => {
            const row = document.createElement("div");
            row.className = `podium-row${r.isPlayer ? " is-player" : ""}`;
            row.innerHTML = `<span>${medals[idx] || "🏁"} 第 ${idx + 1} 名 · ${r.name}</span><span>${r.finishTime.toFixed(1)}s</span>`;
            podiumList.appendChild(row);
        });

        finalRankText.textContent = `第${playerRank}名`;
        finalScoreText.textContent = String(state.cupScore);
        finalHighScoreText.textContent = String(state.highScore);
        nextStageBtn.textContent = cfg.stage < 3 ? "🚀 挑战下一赛段！" : "🏆 再跑一轮冠军杯！";

        syncHud();
        finishOverlay.classList.remove("is-hidden");
    }

    function applyObstacleHit(racer, obs) {
        if (obs.smashed || racer.jumpTimer > 0.12) return;
        const isInvuln = racer.shieldTimer > 0 || racer.boostTimer > 0;
        if (isInvuln) {
            obs.smashed = true;
            addBurst(racer.z + SEG_LEN, obs.x, obs.kind === "boulder" || obs.kind === "barrier" ? 110 : 84);
            if (racer.isPlayer) {
                const nitroPts = obs.kind === "barrier" ? 70 : (obs.kind === "boulder" ? 60 : (obs.kind === "pothole" ? 35 : 40));
                const pts = racer.boostTimer > 0 ? nitroPts : 30;
                state.cupScore += pts;
                addPopup(racer.z + SEG_LEN * 1.6, racer.x, racer.boostTimer > 0 ? `+${pts} 💥 撞碎障碍！` : `+${pts} 🛡️ 护盾免疫！`, "#7dd3fc");
                audio.playExplosion(false);
                stage.triggerShake(5, 0.14);
            }
            return;
        }

        if (racer.hitInvuln > 0) return;
        racer.hitInvuln = obs.kind === "puddle" ? 1.05 : 0.85;
        if (obs.kind === "barrier") {
            obs.smashed = true;
            racer.slowTimer = 0.95;
            racer.speed *= 0.44;
            addBurst(racer.z + SEG_LEN, obs.x, 102);
            if (racer.isPlayer) {
                racer.tireHealth = Math.max(0, (racer.tireHealth ?? 100) - 10);
                audio.playHurt();
                stage.triggerShake(9, 0.25);
                addPopup(
                    racer.z + SEG_LEN * 1.4,
                    racer.x,
                    obs.isGateBlocker ? "🚧 此路堵死！快找绿箭头通畅道！" : "🚧 撞上警戒路障！",
                    "#fda4af"
                );
            }
        } else if (obs.kind === "boulder") {
            obs.smashed = true;
            racer.slowTimer = 0.92;
            racer.speed *= 0.45;
            addBurst(racer.z + SEG_LEN, obs.x, 96);
            if (racer.isPlayer) {
                audio.playHurt();
                stage.triggerShake(9, 0.25);
                addPopup(racer.z + SEG_LEN * 1.4, racer.x, "🪨 撞上巨石路障！", "#fda4af");
            }
        } else if (obs.kind === "cone") {
            obs.smashed = true;
            racer.slowTimer = 0.65;
            racer.speed *= 0.60;
            addBurst(racer.z + SEG_LEN, obs.x, 70);
            if (racer.isPlayer) {
                audio.playHurt();
                stage.triggerShake(6, 0.18);
                addPopup(racer.z + SEG_LEN * 1.4, racer.x, "⚠️ 撞飞雪糕筒！", "#fda4af");
            }
        } else if (obs.kind === "banana") {
            obs.smashed = true;
            racer.spinTimer = 0.68;
            racer.slowTimer = 0.72;
            racer.speed *= 0.56;
            if (racer.isPlayer) {
                audio.playHurt();
                stage.triggerShake(5, 0.2);
                addPopup(racer.z + SEG_LEN * 1.4, racer.x, "🍌 踩到香蕉皮打滑！", "#fde047");
            }
        } else if (obs.kind === "pothole") {
            racer.slowTimer = 0.62;
            racer.speed *= 0.72;
            for (let m = 0; m < 3; m++) {
                addParticle(
                    "smoke",
                    racer.z + SEG_LEN * (0.4 + m * 0.14),
                    racer.x + (m - 1) * 0.15,
                    (m - 1) * 0.25,
                    70 + m * 15,
                    54,
                    0.46
                );
            }
            if (racer.isPlayer) {
                racer.bumpTimer = 0.65;
                racer.tireHealth = Math.max(0, (racer.tireHealth ?? 100) - 8);
                audio.playHit();
                stage.triggerShake(6, 0.22);
                addPopup(racer.z + SEG_LEN * 1.4, racer.x, "🕳️ 坑洼颠簸路！好晃呀！", "#fcd34d");
            }
        } else {
            // Deep mud puddle: real slippery skid + sharp bog-down reaction (never zips straight over!)
            racer.speed = Math.min(racer.speed * 0.16, 110);
            racer.mudBogTimer = 1.35;
            racer.mudSlipDir = racer.x >= obs.x ? 1 : -1;
            racer.spinTimer = 0.55;
            racer.slowTimer = 1.35;
            for (let m = 0; m < 6; m++) {
                addParticle(
                    "mud",
                    racer.z + SEG_LEN * (0.35 + m * 0.08),
                    racer.x + (m - 2.5) * 0.12,
                    (m - 2.5) * 0.34,
                    90 + (m % 3) * 28,
                    76,
                    0.56
                );
            }
            addParticle("smoke", racer.z - 12, racer.x - 0.16, -0.2, 42, 46, 0.44);
            addParticle("smoke", racer.z - 12, racer.x + 0.16, 0.2, 42, 46, 0.44);
            if (racer.isPlayer) {
                racer.tireHealth = Math.max(0, (racer.tireHealth ?? 100) - 6);
                audio.playHurt();
                stage.triggerShake(7, 0.28);
                addPopup(racer.z + SEG_LEN * 1.3, racer.x, "💦 陷进深泥坑！打滑慢下来啦！", "#fde68a");
            }
        }
    }

    function updatePlayer(p, dt) {
        const diff = currentDiffCfg();
        const curSeg = getSegAtZ(p.z);
        const finishZ = getFinishZ();

        if (p.shieldCd > 0) p.shieldCd = Math.max(0, p.shieldCd - dt);
        if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
        if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
        if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
        if (p.mudBogTimer > 0) p.mudBogTimer = Math.max(0, p.mudBogTimer - dt);
        if (p.jumpTimer > 0) p.jumpTimer = Math.max(0, p.jumpTimer - dt);
        if (p.hitInvuln > 0) p.hitInvuln = Math.max(0, p.hitInvuln - dt);
        if (p.tireWarnCd > 0) p.tireWarnCd = Math.max(0, p.tireWarnCd - dt);
        if (p.smokeTimer > 0) p.smokeTimer = Math.max(0, p.smokeTimer - dt);
        if (p.bumpTimer > 0) p.bumpTimer = Math.max(0, p.bumpTimer - dt);

        if (p.spinTimer > 0) {
            p.spinTimer = Math.max(0, p.spinTimer - dt);
            p.spinAngle += dt * Math.PI * 3.1;
        } else {
            p.spinAngle = 0;
        }

        if (controls.isPressed("nitro") && p.nitro > 4) {
            if (p.boostTimer <= 0.05) {
                p.nitro = Math.max(0, p.nitro - dt * 26);
                p.boostTimer = 0.14;
                p.mudBogTimer = 0;
            }
        }

        const vec = controls.getVector();
        const steerIn = Math.abs(vec.x) > 0.05 ? vec.x : 0;
        p.steer += (steerIn - p.steer) * Math.min(1, dt * 12);

        const speedRatio = Math.max(0.25, p.speed / diff.baseSpeed);
        p.x += steerIn * diff.steerSpeed * dt;
        // Slippery side-skid while slogging through deep mud!
        if (p.mudBogTimer > 0 && p.boostTimer <= 0 && p.shieldTimer <= 0) {
            p.x += Math.sin(state.elapsed * 22) * 0.55 * dt * (p.mudSlipDir || 1);
            if (p.smokeTimer <= 0) {
                p.smokeTimer = 0.15;
                addParticle("mud", p.z - 12, p.x - 0.14, -0.22, 62, 50, 0.42);
                addParticle("mud", p.z - 12, p.x + 0.14, 0.22, 62, 50, 0.42);
            }
        }
        // Centrifugal curve pull pushes outside on tight bends!
        if (curSeg && Math.abs(curSeg.curve) > 0.15) {
            const driftPull = curSeg.curve * 0.19 * speedRatio * diff.driftMul * dt;
            p.x -= driftPull;
            state.skyOffset = (state.skyOffset - curSeg.curve * speedRatio * 24 * dt) % 2048;
        }
        p.x = Math.max(-1.62, Math.min(1.62, p.x));

        // Grass off-road wears tires & puffs smoke (paused while airborne!), while kart ALWAYS keeps driving forward smoothly!
        p.offRoad = Math.abs(p.x) > 1.02;
        if (p.jumpTimer <= 0 && p.offRoad) {
            if (p.shieldTimer <= 0) {
                const prevHealth = p.tireHealth;
                p.tireHealth = Math.max(0, p.tireHealth - 15 * dt);
                if (prevHealth > 35 && p.tireHealth <= 35) {
                    audio.playHurt();
                    stage.triggerShake(5, 0.18);
                    p.tireWarnCd = 2.6;
                    addPopup(p.z + SEG_LEN * 1.4, p.x, "🛞 轮胎坏啦！还能继续开，快吃扳手修车！", "#fca5a5");
                } else if (p.tireWarnCd <= 0) {
                    audio.playHit();
                    p.tireWarnCd = 2.6;
                    addPopup(
                        p.z + SEG_LEN * 1.4,
                        p.x,
                        p.tireHealth <= 35 ? "🌿 轮胎受损中，吃扳手修车！" : "🌿 压草坪伤轮胎啦！",
                        "#fde047"
                    );
                }
            }
            if (p.smokeTimer <= 0) {
                p.smokeTimer = 0.11;
                addParticle("smoke", p.z - 16, p.x - 0.14, -0.18, 42, 46, 0.42);
                addParticle("smoke", p.z - 16, p.x + 0.14, 0.18, 42, 46, 0.42);
            }
        } else if (!p.offRoad && p.tireHealth > 35 && p.tireHealth < 100) {
            p.tireHealth = Math.min(100, p.tireHealth + 3.0 * dt);
        }

        p.tireDamaged = p.tireHealth <= 35;
        if (p.tireDamaged) {
            p.wobblePhase += dt * (p.offRoad ? 14 : 19);
            if (!p.offRoad && p.jumpTimer <= 0 && p.smokeTimer <= 0) {
                p.smokeTimer = 0.18;
                addParticle("smoke", p.z - 18, p.x - 0.12, -0.12, 34, 40, 0.38);
            }
        } else {
            p.wobblePhase = 0;
        }

        let targetSpeed = diff.baseSpeed;
        if (vec.y < -0.25) targetSpeed *= 1.07;
        else if (vec.y > 0.45) targetSpeed *= 0.72;
        if (curSeg && curSeg.index + 1 < state.segments.length) {
            const slope = state.segments[curSeg.index + 1].y - curSeg.y;
            if (slope > 1.8 && p.boostTimer <= 0 && p.jumpTimer <= 0) targetSpeed *= 0.93;
            else if (slope < -1.8) targetSpeed *= 1.09;
        }
        if (p.offRoad && p.jumpTimer <= 0 && p.boostTimer <= 0 && p.shieldTimer <= 0) {
            targetSpeed *= 0.78;
        }
        if (p.boostTimer > 0) {
            targetSpeed = diff.baseSpeed * 1.54;
        } else {
            if (p.tireHealth <= 35 && p.shieldTimer <= 0) targetSpeed *= 0.82;
            else if (p.tireHealth <= 60 && p.shieldTimer <= 0) targetSpeed *= 0.92;
            if (p.mudBogTimer > 0 && p.shieldTimer <= 0) {
                targetSpeed = Math.min(
                    targetSpeed,
                    p.mudBogTimer > 0.93 ? diff.baseSpeed * 0.18 : diff.baseSpeed * 0.42
                );
            } else if (p.slowTimer > 0) {
                targetSpeed *= 0.64;
            }
        }

        const accel = targetSpeed > p.speed ? (p.mudBogTimer > 0 ? 420 : 860) : 680;
        p.speed += Math.sign(targetSpeed - p.speed) * Math.min(Math.abs(targetSpeed - p.speed), accel * dt);
        p.z += p.speed * dt;
        p.nitro = Math.min(100, p.nitro + dt * 4.5);

        if (!p.finished && p.z >= finishZ) {
            p.finished = true;
            p.finishTime = state.elapsed;
        }
    }

    function updateRival(r, dt) {
        const diff = currentDiffCfg();
        const player = getPlayer();
        const finishZ = getFinishZ();

        if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
        if (r.slowTimer > 0) r.slowTimer = Math.max(0, r.slowTimer - dt);
        if (r.mudBogTimer > 0) r.mudBogTimer = Math.max(0, r.mudBogTimer - dt);
        if (r.jumpTimer > 0) r.jumpTimer = Math.max(0, r.jumpTimer - dt);
        if (r.hitInvuln > 0) r.hitInvuln = Math.max(0, r.hitInvuln - dt);
        if (r.spinTimer > 0) {
            r.spinTimer = Math.max(0, r.spinTimer - dt);
            r.spinAngle += dt * Math.PI * 3.1;
        } else {
            r.spinAngle = 0;
        }

        // Look ahead to thread Split-Gate express ramps OR weave cleanly around obstacles
        const curIdx = Math.max(0, Math.floor(r.z / SEG_LEN));
        let desiredX = Math.sin(state.elapsed * 0.65 + r.seed) * 0.64;
        let foundGateX = null;
        for (let off = 1; off <= 10; off++) {
            const seg = state.segments[curIdx + off];
            if (!seg) break;
            if (foundGateX === null && seg.splitGate) {
                foundGateX = seg.splitGate.openX;
                break;
            }
            if (off <= 6) {
                for (const obs of seg.obstacles) {
                    if (!obs.smashed && Math.abs(obs.x - desiredX) < 0.45) {
                        desiredX = obs.x >= 0 ? -0.56 : 0.56;
                    }
                }
            }
        }
        if (foundGateX !== null) desiredX = foundGateX;

        const xDelta = Math.max(-1.45 * dt, Math.min(1.45 * dt, desiredX - r.x));
        r.x = Math.max(-0.88, Math.min(0.88, r.x + xDelta));

        // Keep Rabbit & Mouse visibly racing near Frog while adding exciting post-launch pace & nitro dashes
        const gapSegs = (player.z - r.z) / SEG_LEN;
        const nearFinish = player.z > finishZ - 20 * SEG_LEN || r.z > finishZ - 20 * SEG_LEN;
        r.aiNitroCd = Math.max(0, (r.aiNitroCd ?? 6) - dt);
        if (r.aiNitroCd <= 0 && r.z > 24 * SEG_LEN && r.slowTimer <= 0 && r.mudBogTimer <= 0 && player.z >= r.z - 2 * SEG_LEN && !nearFinish) {
            r.boostTimer = 0.85;
            r.mudBogTimer = 0;
            r.aiNitroCd = 7.5 + (r.seed % 3);
        }

        let rubber;
        if (nearFinish) {
            rubber = Math.max(0.86, Math.min(1.12, 1.0 + gapSegs * 0.012));
        } else if (gapSegs < 0) {
            rubber = Math.max(0.64, 1.0 + gapSegs * 0.032);
        } else {
            rubber = Math.min(1.26, 1.0 + gapSegs * 0.026);
        }

        const stageMul = r.z <= 18 * SEG_LEN
            ? r.baseMul
            : diff.rivalBaseMul * (r.id === "rabbit" ? 1.02 : (r.id === "squirrel" ? 1.008 : 0.995));
        let targetSpeed = diff.baseSpeed * stageMul * rubber;
        if (r.boostTimer > 0) targetSpeed *= 1.28;
        else if (r.mudBogTimer > 0) targetSpeed *= 0.30;
        else if (r.slowTimer > 0) targetSpeed *= 0.66;

        const rAccel = targetSpeed > r.speed ? 860 : 680;
        r.speed += Math.sign(targetSpeed - r.speed) * Math.min(Math.abs(targetSpeed - r.speed), rAccel * dt);
        r.z += r.speed * dt;

        if (!nearFinish && !player.finished && !r.finished) {
            const minZ = Math.max(0, player.z - 20 * SEG_LEN);
            const maxZ = Math.min(finishZ - 16 * SEG_LEN, player.z + 22 * SEG_LEN);
            if (r.z > maxZ) {
                r.z = maxZ;
                r.speed = Math.min(r.speed, Math.max(diff.baseSpeed * 0.88, player.speed * 0.94));
            } else if (r.z < minZ) {
                r.z = minZ;
                r.speed = Math.max(r.speed, Math.max(diff.baseSpeed * 1.06, player.speed * 1.04));
            }
        }

        if (!r.finished && r.z >= finishZ) {
            r.finished = true;
            r.finishTime = state.elapsed;
        }
    }

    function resolveWorldCollisions() {
        for (const r of state.racers) {
            const curIdx = Math.max(0, Math.floor(r.z / SEG_LEN));
            for (let idx = Math.max(0, curIdx - 1); idx <= Math.min(state.segments.length - 1, curIdx + 1); idx++) {
                const seg = state.segments[idx];
                if (!seg) continue;

                for (const item of seg.items) {
                    const isShared = item.kind === "boostPad" || item.kind === "expressRamp";
                    if (!isShared && item.collected) continue;
                    if (isShared && item.collectedBy.has(r.id)) continue;
                    const hitHalf = item.kind === "expressRamp" ? 0.44 : 0.38;
                    if (Math.abs(item.x - r.x) > hitHalf) continue;

                    if (item.kind === "expressRamp") {
                        item.collectedBy.add(r.id);
                        r.jumpTimer = 0.95;
                        r.boostTimer = Math.max(r.boostTimer, 1.45);
                        r.mudBogTimer = 0;
                        r.slowTimer = 0;
                        if (r.isPlayer) {
                            state.cupScore += 80;
                            r.nitro = Math.min(100, r.nitro + 25);
                            state.trackZoneIdx += 1;
                            const zoneNames = ["急弯木桥峡谷道", "深泥发卡挑战道", "森林极速飞跃道", "终极冠军冲刺道"];
                            state.zoneBannerText = `🚪 穿过魔法大门！冲入【${zoneNames[(state.trackZoneIdx - 1) % zoneNames.length]}】！`;
                            state.zoneBannerTimer = 2.0;
                            audio.playLevelUp();
                            stage.triggerShake(6, 0.2);
                            addPopup(r.z + SEG_LEN * 1.5, r.x, "+80 🚪 大门开启！飞跃换进新赛道！", "#4ade80");
                        }
                    } else if (item.kind === "boostPad") {
                        item.collectedBy.add(r.id);
                        r.boostTimer = Math.max(r.boostTimer, 1.35);
                        if (r.isPlayer) {
                            r.tireHealth = Math.min(100, (r.tireHealth ?? 100) + 30);
                            if (r.tireHealth > 35) r.tireDamaged = false;
                            state.cupScore += 30;
                            audio.playShield();
                            addPopup(r.z + SEG_LEN * 1.4, r.x, "+30 ⚡ 加速带！", "#22d3ee");
                        }
                    } else if (item.kind === "coin" && r.isPlayer) {
                        item.collected = true;
                        state.cupScore += 20;
                        r.nitro = Math.min(100, r.nitro + 18);
                        audio.playPickup();
                        addPopup(r.z + SEG_LEN * 1.2, r.x, "+20 ⭐", "#fde047");
                    } else if (item.kind === "nitro" && r.isPlayer) {
                        item.collected = true;
                        state.cupScore += 50;
                        r.nitro = Math.min(100, r.nitro + 45);
                        r.boostTimer = Math.max(r.boostTimer, 0.90);
                        audio.playPickup();
                        addPopup(r.z + SEG_LEN * 1.5, r.x, "+50 🔥 氮气满满！", "#fb923c");
                    } else if (item.kind === "wrench" && r.isPlayer) {
                        item.collected = true;
                        r.tireHealth = 100;
                        r.tireDamaged = false;
                        r.slowTimer = 0;
                        state.cupScore += 40;
                        r.boostTimer = Math.max(r.boostTimer, 0.45);
                        audio.playLevelUp();
                        addPopup(r.z + SEG_LEN * 1.4, r.x, "+40 🔧 轮胎修好啦！", "#86efac");
                    }
                }

                for (const obs of seg.obstacles) {
                    if (obs.smashed) continue;
                    if (Math.abs(obs.x - r.x) <= obs.halfW + 0.16) {
                        applyObstacleHit(r, obs);
                    }
                }
            }
        }

        // Responsive kart-to-kart side bump separation (yields to player steering so rivals never wall off grass/lanes)
        for (let i = 0; i < state.racers.length; i++) {
            for (let j = i + 1; j < state.racers.length; j++) {
                const a = state.racers[i];
                const b = state.racers[j];
                if (Math.abs(a.z - b.z) < SEG_LEN * 0.48 && Math.abs(a.x - b.x) < 0.34) {
                    const overlap = 0.34 - Math.abs(a.x - b.x);
                    const dir = a.x >= b.x ? 1 : -1;
                    if (a.isPlayer && !b.isPlayer) {
                        a.x = Math.max(-1.62, Math.min(1.62, a.x + dir * overlap * 0.22));
                        b.x = Math.max(-0.88, Math.min(0.88, b.x - dir * overlap * 0.78));
                        if (Math.abs(b.x) >= 0.78 && ((a.steer < -0.25 && b.x <= a.x) || (a.steer > 0.25 && b.x >= a.x))) {
                            b.z = Math.max(0, b.z - 6);
                        }
                    } else {
                        const push = overlap * 0.5;
                        a.x = Math.max(-1.4, Math.min(1.4, a.x + dir * push));
                        b.x = Math.max(-1.4, Math.min(1.4, b.x - dir * push));
                    }
                }
            }
        }
    }

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;
        if (state.launchBannerTimer > 0) {
            state.launchBannerTimer = Math.max(0, state.launchBannerTimer - dt);
        }
        if (state.zoneBannerTimer > 0) {
            state.zoneBannerTimer = Math.max(0, state.zoneBannerTimer - dt);
        }

        const p = getPlayer();
        updatePlayer(p, dt);
        for (let i = 1; i < state.racers.length; i++) {
            updateRival(state.racers[i], dt);
        }
        resolveWorldCollisions();

        // Animate upcoming Magic Portal Doors smoothly opening as Frog rounds the roundabout bend
        const playerIdx = Math.max(0, Math.floor(p.z / SEG_LEN));
        for (let idx = Math.max(0, playerIdx - 6); idx <= Math.min(state.segments.length - 1, playerIdx + 22); idx++) {
            const gate = state.segments[idx].splitGate;
            if (!gate) continue;
            if (playerIdx >= idx - 18 && playerIdx <= idx + 6) {
                gate.doorOpen = Math.min(1, (gate.doorOpen || 0) + dt * 2.2);
                if (!gate.doorChimed && playerIdx >= idx - 16 && playerIdx < idx) {
                    gate.doorChimed = true;
                    audio.playShield();
                    addPopup(idx * SEG_LEN, gate.openX, "🚪 绕弯触发！魔法大门正在打开！", "#67e8f9");
                }
            }
        }

        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.particles.length - 1; i >= 0; i--) {
            const pt = state.particles[i];
            pt.life -= dt;
            pt.yOff += pt.vy * dt;
            pt.x += pt.vx * dt;
            if (pt.life <= 0) state.particles.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            state.popups[i].life -= dt;
            state.popups[i].yOff += 75 * dt;
            if (state.popups[i].life <= 0) state.popups.splice(i, 1);
        }

        updateTurnWarning();
        syncHud();
        if (p.finished) {
            finishStageRace();
        }
    }

    function projectPoint(worldX, worldY, worldZ, camX, camY, camZ, w, horizonY, focalX, focalY) {
        const dz = Math.max(12, worldZ - camZ);
        const screenY = horizonY + ((camY - worldY) * focalY) / dz;
        const screenX = w * 0.5 + ((worldX - camX) * focalX) / dz;
        const screenW = focalX / dz;
        return { screenX, screenY, screenW, dz };
    }

    function drawSkyHorizon(ctx, w, horizonY) {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(0, 0, w, horizonY + 8);
        const sky = images.bgSky;
        if (!imgReady(sky)) return;
        const skyH = horizonY + 12;
        const drawW = Math.max(w, skyH * (sky.naturalWidth / sky.naturalHeight));
        const cycleW = drawW * 2;
        const shift = ((state.skyOffset % cycleW) + cycleW) % cycleW;
        for (let x = shift - cycleW; x < w + drawW; x += drawW) {
            const tileIdx = Math.round((x - shift) / drawW);
            const mirrored = ((tileIdx % 2) + 2) % 2 === 1;
            if (mirrored) {
                ctx.save();
                ctx.translate(x + drawW + 1, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(sky, 0, 0, drawW + 2, skyH);
                ctx.restore();
            } else {
                ctx.drawImage(sky, x, 0, drawW + 2, skyH);
            }
        }
    }

    function drawTexturedBand(ctx, img, v01, v11, dx, topY, dw, height) {
        if (!imgReady(img) || height <= 0 || dw <= 0) return;
        const texW = img.naturalWidth;
        const texH = img.naturalHeight;
        const sy = Math.max(0, Math.min(texH - 2, Math.floor(v01 * (texH - 1))));
        const sh = Math.max(1, Math.min(texH - sy, Math.ceil((v11 - v01) * (texH - 1)) || 2));
        ctx.drawImage(img, 0, sy, texW, sh, dx, topY, dw, height);
    }

    function drawRoadSprite(ctx, w, img, cx, bottomY, drawW, drawH, clipY, options = {}) {
        if (!imgReady(img) || drawW <= 1 || drawH <= 1 || bottomY - drawH >= clipY) return;
        ctx.save();
        if (clipY < bottomY) {
            ctx.beginPath();
            ctx.rect(0, 0, w, clipY);
            ctx.clip();
        }
        if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
        if (options.composite) ctx.globalCompositeOperation = options.composite;
        ctx.drawImage(img, cx - drawW * 0.5, bottomY - drawH, drawW, drawH);
        ctx.restore();
    }

    function drawRivalKart(ctx, w, r, rx, baseY, segW, clipY, maxKartSz = Infinity, alpha = 1) {
        const rImg = images[r.spriteKey];
        if (!imgReady(rImg)) return false;
        const kartSz = Math.min(maxKartSz, Math.max(14, segW * 0.56));
        if (baseY >= clipY + kartSz * 0.65) return false;

        ctx.save();
        if (clipY < baseY) {
            ctx.beginPath();
            ctx.rect(0, 0, w, clipY);
            ctx.clip();
        }
        if (alpha < 1) {
            ctx.globalAlpha = alpha;
        }
        // Soft contact shadow anchored on track surface
        const rJumpFrac = r.jumpTimer > 0 ? (1 - r.jumpTimer / 0.95) : 0;
        const rJumpLift = r.jumpTimer > 0 ? Math.sin(rJumpFrac * Math.PI) * kartSz * 0.72 : 0;
        const rShadowScale = Math.max(0.55, 1 - rJumpLift / (kartSz * 1.6 + 1));
        ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
        ctx.beginPath();
        ctx.ellipse(rx, baseY - 2, kartSz * 0.36 * rShadowScale, kartSz * 0.11 * rShadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(rx, baseY - kartSz * 0.46 - rJumpLift);
        ctx.rotate(r.spinAngle);
        ctx.drawImage(rImg, -kartSz * 0.5, -kartSz * 0.5, kartSz, kartSz);
        if (r.boostTimer > 0 && imgReady(images.vfxFlame)) {
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(images.vfxFlame, -kartSz * 0.16, kartSz * 0.12, kartSz * 0.32, kartSz * 0.44);
        }
        ctx.restore();

        if (kartSz > 28) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = "800 12px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
            ctx.fillStyle = "#fef08a";
            ctx.strokeText(r.shortName, rx, baseY - kartSz - 4);
            ctx.fillText(r.shortName, rx, baseY - kartSz - 4);
            ctx.restore();
        }
        return true;
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width || 560;
        const h = metrics.height || 820;
        const shake = stage.getShakeOffset();
        const p = getPlayer();

        const horizonY = Math.round(h * 0.37);
        const focalY = h * 0.99;
        const focalX = w * 0.44 * CAM_BACK_DIST;

        const camZ = Math.max(0, p.z - CAM_BACK_DIST);
        const camX = p.x * 0.72;
        const camY = getInterpolatedSegY(p.z) + CAM_HEIGHT;
        const total = state.segments.length;

        ctx.save();
        ctx.translate(shake.x, shake.y);

        // 1. Sky + rolling distant forest treeline backdrop (+ subtle zone veil on track switch!)
        drawSkyHorizon(ctx, w, horizonY);
        if (state.trackZoneIdx > 0) {
            const zoneTints = [
                "rgba(245, 158, 11, 0.14)",
                "rgba(16, 185, 129, 0.14)",
                "rgba(236, 72, 153, 0.12)"
            ];
            ctx.fillStyle = zoneTints[(state.trackZoneIdx - 1) % zoneTints.length];
            ctx.fillRect(0, 0, w, horizonY + 8);
        }

        // Base lush meadow horizon gradient (avoids stretched top pixels above far segments)
        const meadowGrad = ctx.createLinearGradient(0, horizonY, 0, h);
        meadowGrad.addColorStop(0, "#7ab832");
        meadowGrad.addColorStop(0.28, "#4c9628");
        meadowGrad.addColorStop(1, "#2f7d32");
        ctx.fillStyle = meadowGrad;
        ctx.fillRect(0, horizonY, w, h - horizonY + 8);

        if (total === 0) {
            ctx.restore();
            return;
        }

        const baseIdx = Math.max(0, Math.floor(camZ / SEG_LEN));
        const baseFrac = (camZ - baseIdx * SEG_LEN) / SEG_LEN;
        const baseSeg = state.segments[baseIdx];
        let dx = -(baseSeg ? baseSeg.curve * 0.0032 * baseFrac : 0);
        let curveX = 0;
        let maxY = h + 2;

        const visibleSegs = [];
        const segByIdx = new Map();

        // 2. Project & render front-to-back pseudo-3D AI-textured meadow + road strips
        for (let n = 0; n < DRAW_DIST; n++) {
            const idx = baseIdx + n;
            if (idx >= total - 1) break;
            const seg = state.segments[idx];
            const nextSeg = state.segments[idx + 1];

            const p1 = projectPoint(curveX, seg.y, seg.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            const curveStep = seg.curve * 0.0032;
            const p2 = projectPoint(curveX + dx + curveStep, nextSeg.y, nextSeg.z, camX, camY, camZ, w, horizonY, focalX, focalY);

            curveX += dx;
            dx += curveStep;

            if (p2.screenY >= p1.screenY || p2.screenY >= maxY) continue;

            const segTop = Math.max(horizonY - 76, p2.screenY);
            const segBot = Math.min(maxY, p1.screenY);
            const spanY = segBot - segTop;

            const segRecord = {
                idx,
                seg,
                p1,
                p2,
                clipY: maxY
            };
            visibleSegs.push(segRecord);
            segByIdx.set(idx, segRecord);

            if (spanY > 0.4) {
                const tileCycle = (idx % 8) / 8;
                const nextTileCycle = ((idx % 8) + 1) / 8;
                const steps = spanY > 14 ? Math.min(8, Math.ceil(spanY / 8)) : 1;

                const fullSpan = Math.max(1, p1.screenY - p2.screenY);
                for (let s = 0; s < steps; s++) {
                    const t0 = s / steps;
                    const t1 = (s + 1) / steps;
                    // t=0 is bottom (segBot), t=1 is top (segTop)
                    const yBot = segBot - spanY * t0;
                    const yTop = segBot - spanY * t1;
                    const yMid = (yBot + yTop) * 0.5;
                    const rawFrac = Math.max(0, Math.min(1, (p1.screenY - yMid) / fullSpan));
                    const sliceH = Math.ceil(yBot - yTop) + 1.5;
                    const cx = p1.screenX + (p2.screenX - p1.screenX) * rawFrac;
                    const cw = p1.screenW + (p2.screenW - p1.screenW) * rawFrac;
                    const v0 = tileCycle + (nextTileCycle - tileCycle) * t0;
                    const v1 = tileCycle + (nextTileCycle - tileCycle) * t1;

                    drawTexturedBand(ctx, images.bgMeadow, v0, v1, 0, yTop, w, sliceH);
                    drawTexturedBand(ctx, images.trackRoad, v0, v1, cx - cw, yTop, cw * 2, sliceH);
                }

                // Start / Finish checkered strip
                if (seg.isFinishBanner && imgReady(images.finishLine)) {
                    const fw = p1.screenW * 1.66;
                    const fh = Math.max(spanY + 3, p1.screenW * 0.14);
                    ctx.drawImage(images.finishLine, p1.screenX - fw * 0.5, p2.screenY, fw, fh);
                }
            }

            if (p2.screenY < maxY) {
                maxY = p2.screenY;
            }
        }

        // 3. Back-to-front painter pass for props, boost pads, puddles, potholes, pickups, obstacles, arches, and ahead rivals
        for (let k = visibleSegs.length - 1; k >= 0; k--) {
            const { idx, seg, p1, clipY } = visibleSegs[k];
            const segW = p1.screenW;
            const segX = p1.screenX;
            const baseY = p1.screenY;
            if (baseY > h + 80 || baseY < horizonY - 90) continue;

            const scaleRef = segW / 240;

            // Surface-level boost pads, express jump ramps, bold mud puddles & bumpy pothole craters
            for (const item of seg.items) {
                if (item.kind === "boostPad" && imgReady(images.itemBoostPad)) {
                    const ix = segX + item.x * segW;
                    const padW = Math.max(10, segW * 0.48);
                    const padH = padW * 0.48;
                    drawRoadSprite(ctx, w, images.itemBoostPad, ix, baseY, padW, padH, clipY, { composite: "screen" });
                } else if (item.kind === "expressRamp" && imgReady(images.propRampGate)) {
                    const ix = segX + item.x * segW;
                    const rw = Math.max(16, segW * 0.68);
                    const rh = rw * 0.72;
                    drawRoadSprite(ctx, w, images.propRampGate, ix, baseY, rw, rh, clipY);
                }
            }
            for (const obs of seg.obstacles) {
                if (obs.smashed) continue;
                const ox = segX + obs.x * segW;
                if (obs.kind === "puddle" && imgReady(images.obsPuddle)) {
                    const pw = Math.max(12, segW * 0.66);
                    const ph = pw * 0.44;
                    drawRoadSprite(ctx, w, images.obsPuddle, ox, baseY, pw, ph, clipY);
                } else if (obs.kind === "pothole" && imgReady(images.obsPothole)) {
                    const pw = Math.max(12, segW * 0.72);
                    const ph = pw * 0.44;
                    drawRoadSprite(ctx, w, images.obsPothole, ox, baseY, pw, ph, clipY);
                }
            }

            // Upright coins, nitro bottles & mechanic repair wrenches
            for (const item of seg.items) {
                if (item.collected || item.kind === "boostPad" || item.kind === "expressRamp") continue;
                const ix = segX + item.x * segW;
                const bob = Math.sin(state.elapsed * 6 + idx * 0.5) * 8 * scaleRef;
                if (item.kind === "coin" && imgReady(images.itemCoin)) {
                    const sz = Math.max(8, segW * 0.27);
                    drawRoadSprite(ctx, w, images.itemCoin, ix, baseY - 6 * scaleRef + bob, sz, sz, clipY);
                } else if (item.kind === "nitro" && imgReady(images.itemNitro)) {
                    const sz = Math.max(8, segW * 0.33);
                    drawRoadSprite(ctx, w, images.itemNitro, ix, baseY - 6 * scaleRef + bob, sz, sz, clipY);
                } else if (item.kind === "wrench" && imgReady(images.itemWrench)) {
                    const sz = Math.max(10, segW * 0.34);
                    drawRoadSprite(ctx, w, images.itemWrench, ix, baseY - 6 * scaleRef + bob, sz, sz, clipY);
                }
            }

            // Upright 3D obstacles (barricades, cones, mossy boulder+logs, banana peels)
            for (const obs of seg.obstacles) {
                if (obs.smashed || obs.kind === "puddle" || obs.kind === "pothole") continue;
                const ox = segX + obs.x * segW;
                if (obs.kind === "barrier" && imgReady(images.obsBarrier3d)) {
                    const bw = Math.max(10, segW * 0.62);
                    drawRoadSprite(ctx, w, images.obsBarrier3d, ox, baseY, bw, bw * 0.76, clipY);
                } else if (obs.kind === "cone" && imgReady(images.obsCone3d)) {
                    const cw = Math.max(8, segW * 0.34);
                    drawRoadSprite(ctx, w, images.obsCone3d, ox, baseY, cw, cw * 1.18, clipY);
                } else if (obs.kind === "boulder" && imgReady(images.obsBoulder3d)) {
                    const bw = Math.max(10, segW * 0.58);
                    drawRoadSprite(ctx, w, images.obsBoulder3d, ox, baseY, bw, bw * 0.86, clipY);
                } else if (obs.kind === "banana" && imgReady(images.obsBanana3d)) {
                    const kw = Math.max(8, segW * 0.32);
                    drawRoadSprite(ctx, w, images.obsBanana3d, ox, baseY, kw, kw * 0.92, clipY);
                }
            }

            // Roadside trees, flower bushes, and overhead tunnel archways
            for (const prop of seg.props) {
                if (prop.kind === "arch" && imgReady(images.propArch3d)) {
                    const aw = Math.max(24, segW * 2.52);
                    const ah = aw * 0.625;
                    if (seg.splitGate) {
                        const openFrac = seg.splitGate.doorOpen || 0;
                        const gateX = segX + seg.splitGate.openX * segW;
                        const doorTotalW = Math.max(18, segW * 0.68);
                        const doorH = doorTotalW * 0.96;
                        if (baseY < clipY + doorH * 0.25) {
                            ctx.save();
                            if (clipY < baseY) {
                                ctx.beginPath();
                                ctx.rect(0, 0, w, clipY);
                                ctx.clip();
                            }
                            if (openFrac > 0.15 && imgReady(images.vfxShield)) {
                                ctx.save();
                                ctx.globalCompositeOperation = "lighter";
                                ctx.globalAlpha = Math.min(0.88, 0.28 + openFrac * 0.6);
                                const glowSz = doorH * (0.72 + openFrac * 0.35);
                                ctx.drawImage(images.vfxShield, gateX - glowSz * 0.5, baseY - doorH * 0.92, glowSz, glowSz);
                                ctx.restore();
                            }
                            if (imgReady(images.propMagicDoor)) {
                                const doorImg = images.propMagicDoor;
                                const iw = doorImg.naturalWidth || doorImg.width;
                                const ih = doorImg.naturalHeight || doorImg.height;
                                const slidePx = openFrac * doorTotalW * 0.48;
                                const halfW = doorTotalW * 0.5;
                                const dy = baseY - doorH;
                                ctx.drawImage(doorImg, 0, 0, iw * 0.5, ih, gateX - halfW - slidePx, dy, halfW, doorH);
                                ctx.drawImage(doorImg, iw * 0.5, 0, iw * 0.5, ih, gateX + slidePx, dy, halfW, doorH);
                            }
                            ctx.restore();
                        }
                    }
                    drawRoadSprite(ctx, w, images.propArch3d, segX, baseY + 6 * scaleRef, aw, ah, clipY);
                } else if (prop.kind === "tree" && imgReady(images.propTree3d)) {
                    const px = segX + prop.x * segW;
                    const tw = Math.max(10, segW * 0.92 * prop.scale);
                    const th = tw * 1.14;
                    drawRoadSprite(ctx, w, images.propTree3d, px, baseY, tw, th, clipY);
                } else if (prop.kind === "bush" && imgReady(images.propBush3d)) {
                    const px = segX + prop.x * segW;
                    const bw = Math.max(8, segW * 0.68 * prop.scale);
                    const bh = bw * 0.78;
                    drawRoadSprite(ctx, w, images.propBush3d, px, baseY, bw, bh, clipY);
                }
            }

            // Rival rear-view karts standing ahead of (or alongside) the player
            for (const r of state.racers) {
                if (r.isPlayer || r.z < p.z) continue;
                const rSegIdx = Math.max(0, Math.min(total - 1, Math.floor(r.z / SEG_LEN)));
                if (rSegIdx !== idx) continue;

                const nextRec = segByIdx.get(idx + 1);
                const frac = Math.max(0, Math.min(1, (r.z - idx * SEG_LEN) / SEG_LEN));
                const interpX = nextRec ? segX + (nextRec.p1.screenX - segX) * frac : segX;
                const interpW = nextRec ? segW + (nextRec.p1.screenW - segW) * frac : segW;
                const interpY = nextRec ? baseY + (nextRec.p1.screenY - baseY) * frac : baseY;

                drawRivalKart(ctx, w, r, interpX + r.x * interpW, interpY, interpW, clipY);
            }
        }

        // 4. Foreground Player Frog Kart (3rd-Person Rear Tail)
        const frogImg = images.kartFrogRear;
        const kartW = Math.max(118, Math.min(168, w * 0.25));
        if (imgReady(frogImg)) {
            const pProj = projectPoint(p.x, getInterpolatedSegY(p.z), p.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            const kartX = pProj.screenX;
            const bounce = state.phase === "playing" && p.jumpTimer <= 0 ? Math.sin(state.elapsed * 26) * (p.speed / 800) * 2.5 : 0;
            const tireHop = p.tireDamaged && p.jumpTimer <= 0 ? Math.abs(Math.sin(p.wobblePhase)) * 4 : 0;
            const bumpHop = p.bumpTimer > 0 && p.jumpTimer <= 0 ? Math.abs(Math.sin(state.elapsed * 42)) * 8 : 0;
            const bumpRot = p.bumpTimer > 0 && p.jumpTimer <= 0 ? Math.sin(state.elapsed * 34) * 0.05 : 0;
            const wobbleRot = p.tireDamaged && p.jumpTimer <= 0 ? Math.sin(p.wobblePhase) * 0.065 : 0;
            const jumpFrac = p.jumpTimer > 0 ? (1 - p.jumpTimer / 0.95) : 0;
            const jumpLift = p.jumpTimer > 0 ? Math.sin(jumpFrac * Math.PI) * 92 : 0;
            const jumpScale = p.jumpTimer > 0 ? (1 + Math.sin(jumpFrac * Math.PI) * 0.15) : 1;
            const shadowScale = Math.max(0.55, 1 - jumpLift / 220);
            const kartBaseY = Math.min(h - 32, Math.max(h * 0.72, pProj.screenY)) + bounce + tireHop + bumpHop;

            ctx.save();
            // Ground shadow anchored on track (shrinks cleanly during jump)
            ctx.fillStyle = "rgba(15, 23, 42, 0.42)";
            ctx.beginPath();
            ctx.ellipse(kartX, kartBaseY - 4, kartW * 0.42 * shadowScale, kartW * 0.12 * shadowScale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.translate(kartX, kartBaseY - kartW * 0.46 - jumpLift);
            ctx.scale(jumpScale, jumpScale);
            ctx.rotate(p.steer * 0.13 + p.spinAngle + wobbleRot + bumpRot);

            // Roaring twin-pipe / center nitro flame behind tail
            if (p.boostTimer > 0 && imgReady(images.vfxFlame)) {
                const flick = 0.90 + 0.22 * Math.sin(state.elapsed * 42);
                const fw = kartW * 0.34 * flick;
                const fh = kartW * 0.46 * flick;
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.drawImage(images.vfxFlame, -kartW * 0.22 - fw * 0.5, kartW * 0.16, fw, fh);
                ctx.drawImage(images.vfxFlame, kartW * 0.22 - fw * 0.5, kartW * 0.16, fw, fh);
                ctx.restore();
            }

            ctx.drawImage(frogImg, -kartW * 0.5, -kartW * 0.5, kartW, kartW);

            if (p.shieldTimer > 0 && imgReady(images.vfxShield)) {
                const sh = kartW * 1.28;
                ctx.save();
                ctx.rotate(state.elapsed * 2.3);
                ctx.globalCompositeOperation = "screen";
                ctx.globalAlpha = p.shieldTimer < 0.8 ? 0.52 : 0.86;
                ctx.drawImage(images.vfxShield, -sh * 0.5, -sh * 0.5, sh, sh);
                ctx.restore();
            }
            ctx.restore();
        }

        // 4b. Rivals closely chasing between camera and Frog (proper near Z order)
        const nearBehindRivals = state.racers
            .filter((r) => !r.isPlayer && r.z < p.z && r.z >= camZ + 70)
            .sort((a, b) => b.z - a.z);
        for (const r of nearBehindRivals) {
            const rIdx = Math.max(0, Math.min(total - 1, Math.floor(r.z / SEG_LEN)));
            const rec0 = segByIdx.get(rIdx);
            const rec1 = segByIdx.get(rIdx + 1);
            const alpha = r.z < camZ + 125 ? Math.max(0.28, (r.z - (camZ + 70)) / 55) : 1;
            if (rec0) {
                const frac = Math.max(0, Math.min(1, (r.z - rIdx * SEG_LEN) / SEG_LEN));
                const ix = rec1 ? rec0.p1.screenX + (rec1.p1.screenX - rec0.p1.screenX) * frac : rec0.p1.screenX;
                const iw = rec1 ? rec0.p1.screenW + (rec1.p1.screenW - rec0.p1.screenW) * frac : rec0.p1.screenW;
                const iy = rec1 ? rec0.p1.screenY + (rec1.p1.screenY - rec0.p1.screenY) * frac : rec0.p1.screenY;
                drawRivalKart(ctx, w, r, ix + r.x * iw, iy, iw, rec0.clipY, kartW * 1.12, alpha);
            } else {
                const proj = projectPoint(r.x, getInterpolatedSegY(r.z), r.z, camX, camY, camZ, w, horizonY, focalX, focalY);
                drawRivalKart(ctx, w, r, proj.screenX, proj.screenY, proj.screenW, h + 2, kartW * 1.12, alpha);
            }
        }

        // 5. AI-rendered smoke puffs, mud splashes, explosion bursts & floating popups
        for (const pt of state.particles) {
            const sprImg = pt.kind === "mud" ? images.vfxMudSplash : images.vfxTireSmoke;
            if (!imgReady(sprImg)) continue;
            const proj = projectPoint(pt.x, getInterpolatedSegY(pt.z), pt.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            const t = 1 - pt.life / pt.maxLife;
            const scaleBoost = pt.kind === "mud" ? (0.85 + t * 0.5) : (0.75 + t * 0.75);
            const sz = pt.size * scaleBoost * Math.min(1.4, Math.max(0.45, proj.screenW / 240));
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, (pt.life / pt.maxLife) * 1.25));
            ctx.drawImage(sprImg, proj.screenX - sz * 0.5, proj.screenY - sz * 0.65 - pt.yOff, sz, sz);
            ctx.restore();
        }

        for (const b of state.bursts) {
            if (!imgReady(images.vfxExplosion)) continue;
            const proj = projectPoint(b.x, getInterpolatedSegY(b.z), b.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            const t = 1 - b.life / b.maxLife;
            const sz = b.size * (0.7 + t * 0.65);
            ctx.save();
            ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(images.vfxExplosion, proj.screenX - sz * 0.5, proj.screenY - sz * 0.7, sz, sz);
            ctx.restore();
        }

        for (const pop of state.popups) {
            const proj = projectPoint(pop.x, getInterpolatedSegY(pop.z), pop.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.4));
            ctx.font = "900 15px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
            ctx.fillStyle = pop.color;
            ctx.strokeText(pop.text, proj.screenX, proj.screenY - 56 - pop.yOff);
            ctx.fillText(pop.text, proj.screenX, proj.screenY - 56 - pop.yOff);
            ctx.restore();
        }

        if (state.phase === "playing" && state.launchBannerTimer > 0) {
            ctx.save();
            const scale = 1 + (1 - state.launchBannerTimer) * 0.16;
            ctx.translate(w * 0.5, h * 0.30);
            ctx.scale(scale, scale);
            ctx.globalAlpha = Math.min(1, state.launchBannerTimer * 1.5);
            ctx.font = "900 30px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 6;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
            ctx.fillStyle = "#fde047";
            ctx.strokeText("🚦 全力出发，冲刺！", 0, 0);
            ctx.fillText("🚦 全力出发，冲刺！", 0, 0);
            ctx.restore();
        } else if (state.phase === "playing" && state.zoneBannerTimer > 0 && state.zoneBannerText) {
            ctx.save();
            ctx.translate(w * 0.5, h * 0.28);
            ctx.globalAlpha = Math.min(1, state.zoneBannerTimer * 1.2);
            ctx.font = `900 ${w < 600 ? 19 : 24}px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif`;
            ctx.textAlign = "center";
            ctx.lineWidth = 5;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
            ctx.fillStyle = "#4ade80";
            ctx.strokeText(state.zoneBannerText, 0, 0);
            ctx.fillText(state.zoneBannerText, 0, 0);
            ctx.restore();
        }

        // Rear-view chaser badges when rivals trail behind the camera (safely centered between touch controls)
        const rearRivals = state.racers.filter((r) => !r.isPlayer && r.z < camZ + 85);
        if (state.phase === "playing" && rearRivals.length > 0) {
            const cfg = currentStageCfg();
            const finishZ = getFinishZ();
            const pillW = rearRivals.length >= 3 ? 84 : 104;
            const pillH = 22;
            const gap = rearRivals.length >= 3 ? 4 : 6;
            const totalW = rearRivals.length * pillW + (rearRivals.length - 1) * gap;
            const startX = w * 0.5 - totalW * 0.5;
            const py = h - 30;
            ctx.save();
            ctx.font = rearRivals.length >= 3
                ? "800 10px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
                : "800 11px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            rearRivals.forEach((r, idx) => {
                const px = startX + idx * (pillW + gap);
                const metersBehind = Math.max(1, Math.round(((p.z - r.z) / Math.max(1, finishZ)) * cfg.displayMeters));
                ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
                ctx.strokeStyle = r.badgeColor;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.roundRect(px, py, pillW, pillH, 11);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = "#fef08a";
                ctx.fillText(`⬇️ ${r.shortName} ${metersBehind}m`, px + pillW * 0.5, py + pillH * 0.5 + 0.5);
            });
            ctx.restore();
        }

        // Compact right-edge mini race progress strip cleanly above buttons (laterally separated lanes for all 4 racers)
        if (state.racers.length >= 3) {
            const finishZ = getFinishZ();
            const trackTop = 68;
            const trackH = Math.max(120, Math.min(190, h * 0.26));
            const trackX = w - 24;
            const laneMap = { rabbit: -9, frog: -3, mouse: 3, squirrel: 9 };
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.62)";
            ctx.strokeStyle = "rgba(255, 255, 255, 0.30)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(trackX - 17, trackTop, 34, trackH, 10);
            ctx.fill();
            ctx.stroke();

            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("🏁", trackX, trackTop + 13);

            const barStart = trackTop + trackH - 12;
            const barSpan = trackH - 28;
            const orderedRacers = [...state.racers].sort((a, b) => (a.isPlayer === b.isPlayer ? 0 : (a.isPlayer ? 1 : -1)));
            orderedRacers.forEach((r) => {
                const prog = Math.max(0, Math.min(1, r.z / Math.max(1, finishZ)));
                const py = barStart - prog * barSpan;
                const laneOffsetX = laneMap[r.id] ?? 0;
                ctx.fillStyle = r.badgeColor;
                ctx.beginPath();
                ctx.arc(trackX + laneOffsetX, py, r.isPlayer ? 5.5 : 4.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = "#ffffff";
                ctx.stroke();
            });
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
            updateTurnWarning();
        }
    }

    Kit.createStudioBridge("frog-kart-race", audio, stage, {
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
                state.difficulty = btn.getAttribute("data-diff") || "challenge";
                syncDifficultyUi();
            });
        });
    }

    startBtn.addEventListener("click", () => {
        startStageRace(true);
    });

    nextStageBtn.addEventListener("click", () => {
        if (state.stageIdx >= STAGES.length - 1) {
            startStageRace(true);
        } else {
            state.stageIdx += 1;
            startStageRace(false);
        }
    });

    replayStageBtn.addEventListener("click", () => {
        startStageRace(false);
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

    buildCourseSegments();
    createRacers();
    syncDifficultyUi();
    syncHud();
    stage.start(
        (dt) => updateGame(dt),
        (ctx, metrics) => renderGame(ctx, metrics)
    );

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        enumerable: true,
        get() {
            const p = getPlayer();
            const cfg = currentStageCfg();
            const finishZ = getFinishZ();
            let obstaclesCount = 0;
            let puddlesCount = 0;
            let potholesCount = 0;
            let barriersCount = 0;
            let splitGatesCount = 0;
            let magicDoorsCount = 0;
            let maxAbsCurve = 0;
            for (const seg of state.segments) {
                if (seg.splitGate) {
                    splitGatesCount += 1;
                    magicDoorsCount += 1;
                }
                if (Math.abs(seg.curve) > maxAbsCurve) maxAbsCurve = Math.abs(seg.curve);
                for (const obs of seg.obstacles) {
                    obstaclesCount += 1;
                    if (obs.kind === "puddle") puddlesCount += 1;
                    else if (obs.kind === "pothole") potholesCount += 1;
                    else if (obs.kind === "barrier") barriersCount += 1;
                }
            }
            const camZ = p ? Math.max(0, p.z - CAM_BACK_DIST) : 0;
            const maxVisZ = camZ + DRAW_DIST * SEG_LEN;
            const rivals = state.racers.filter((r) => !r.isPlayer);
            const rivalsVisibleAhead = p ? rivals.filter((r) => r.z >= p.z - 20 && r.z <= maxVisZ).length : 0;
            const rivalsGapSegs = p ? rivals.map((r) => Number(((r.z - p.z) / SEG_LEN).toFixed(1))) : [];
            return {
                phase: state.phase,
                perspective: state.perspective,
                score: state.cupScore,
                highScore: state.highScore,
                stage: cfg.stage,
                difficulty: state.difficulty,
                rank: getPlayerRank(),
                progress: p ? Number(Math.max(0, Math.min(1, p.z / Math.max(1, finishZ))).toFixed(3)) : 0,
                speed: p ? Math.round(p.speed) : 0,
                nitro: p ? Math.round(p.nitro) : 0,
                tireHealth: p ? Math.round(p.tireHealth ?? 100) : 100,
                tireDamaged: Boolean(p && p.tireDamaged),
                offRoad: Boolean(p && p.offRoad),
                mudBogActive: Boolean(p && p.mudBogTimer > 0),
                airborne: Boolean(p && p.jumpTimer > 0),
                trackZone: state.trackZoneIdx + 1,
                obstaclesCount,
                puddlesCount,
                potholesCount,
                barriersCount,
                splitGatesCount,
                magicDoorsCount,
                maxAbsCurve: Number(maxAbsCurve.toFixed(2)),
                rivalsVisibleAhead,
                rivalsGapSegs,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused(),
                rivalsCount: rivals.length
            };
        }
    });
})();
