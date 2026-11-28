/**
 * games/frog-kart-race/game.js - 《🏎️ 青蛙飞车：森林竞速大赛》(v1.1.0 3D 车尾追逐视角 + 高难度森林急弯赛道)
 * 特性：
 * 1. 经典第三人称车尾追逐伪3D视角：晴空远林视差背景、100% AI 贴图渲染的弯曲起伏森林公路与红白路肩、前景小青蛙车尾与小兔/小鼠背影；
 * 2. 高难度赛道体验：连续 S 型急弯与离心力侧滑、急弯提前预警、木头拱门隧道、巨石枯木路障、香蕉皮、泥洼与加速带；
 * 3. 三档挑战难度（标准 / 挑战 / 大师）与三赛段森林冠军杯，完整接入 ChuanGameKit。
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
        propTree3d: `${ASSET_BASE}prop_tree_3d.png`,
        propBush3d: `${ASSET_BASE}prop_bush_3d.png`,
        propArch3d: `${ASSET_BASE}prop_arch_3d.png`,
        obsCone3d: `${ASSET_BASE}obs_cone_3d.png`,
        obsBoulder3d: `${ASSET_BASE}obs_boulder_3d.png`,
        obsBanana3d: `${ASSET_BASE}obs_banana_3d.png`,
        obsPuddle: `${ASSET_BASE}obs_puddle.png`,
        itemCoin: `${ASSET_BASE}item_coin.png`,
        itemNitro: `${ASSET_BASE}item_nitro.png`,
        itemBoostPad: `${ASSET_BASE}item_boost_pad.png`,
        vfxFlame: `${ASSET_BASE}vfx_nitro_flame.png`,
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
    const CAM_HEIGHT = 96;

    const DIFFICULTY_CFG = {
        standard: {
            label: "🌟 标准",
            baseSpeed: 640,
            steerSpeed: 2.05,
            driftMul: 0.72,
            curveMul: 0.85,
            obsStep: 13,
            rivalBaseMul: 0.94
        },
        challenge: {
            label: "🔥 挑战",
            baseSpeed: 730,
            steerSpeed: 2.25,
            driftMul: 1.0,
            curveMul: 1.08,
            obsStep: 9,
            rivalBaseMul: 1.0
        },
        master: {
            label: "⚡ 大师",
            baseSpeed: 820,
            steerSpeed: 2.45,
            driftMul: 1.24,
            curveMul: 1.26,
            obsStep: 7,
            rivalBaseMul: 1.05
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
        skyOffset: 0,
        segments: [],
        racers: [],
        bursts: [],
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

        // Build base segments with rolling hills and multi-phase bends
        const sections = [
            { span: 24, curve: 0.0, hill: 0.0 },
            { span: 36, curve: 2.1, hill: 22 },
            { span: 22, curve: -1.4, hill: -16 },
            { span: 40, curve: -3.2, hill: 28 },
            { span: 18, curve: 0.0, hill: -18 },
            { span: 38, curve: 3.6, hill: 14 },
            { span: 28, curve: -3.9, hill: -26 },
            { span: 22, curve: 0.0, hill: 0.0 },
            { span: 42, curve: 2.9, hill: 24 },
            { span: 36, curve: -3.4, hill: -20 },
            { span: 32, curve: 4.1, hill: 18 },
            { span: 30, curve: 0.0, hill: -12 }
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
                curY += (sec.hill * Math.cos((k / len) * Math.PI)) * 0.45;
                heights[idx] = curY * hEnv;
            }
            cursor += len;
            secIdx += 1;
        }

        const obsKinds = ["cone", "boulder", "banana", "puddle"];

        for (let i = 0; i < total; i++) {
            const props = [];
            const items = [];
            const obstacles = [];

            // Periodic wooden archway gates spanning the forest road
            if (i >= 46 && i <= total - 30 && i % 56 === 0) {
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

            // Pickups: speed boost pads, star coins, nitro bottles
            if (i >= 24 && i < total - 22) {
                if (i % 24 === 10) {
                    const padLane = (((Math.floor(i / 24) * 3) % 3) - 1) * 0.52;
                    items.push({ id: `pad_${i}`, kind: "boostPad", x: padLane, collectedBy: new Set() });
                }
                if (i % 15 >= 3 && i % 15 <= 6) {
                    const waveX = Math.sin(i * 0.12) * 0.58;
                    items.push({ id: `coin_${i}`, kind: "coin", x: waveX, collected: false });
                }
                if (i % 32 === 18) {
                    const nLane = (Math.floor(i / 32) % 2 === 0 ? -0.45 : 0.45);
                    items.push({ id: `nitro_${i}`, kind: "nitro", x: nLane, collected: false });
                }

                // Tougher track hazards & double-barrier chicanes
                if (i % diff.obsStep === 5) {
                    const obsIdx = Math.floor(i / diff.obsStep);
                    const kind = obsKinds[obsIdx % obsKinds.length];
                    const lanes = [-0.56, 0.0, 0.56];
                    const lane1 = lanes[(obsIdx * 5 + state.stageIdx) % 3];
                    obstacles.push({
                        id: `obs_${i}`,
                        kind,
                        x: lane1,
                        halfW: kind === "boulder" ? 0.34 : (kind === "puddle" ? 0.32 : 0.22),
                        smashed: false
                    });
                    if ((state.stageIdx >= 1 || state.difficulty !== "standard") && obsIdx % 2 === 0) {
                        const lane2 = lanes[(obsIdx * 5 + state.stageIdx + 1) % 3];
                        const kind2 = obsKinds[(obsIdx + 2) % obsKinds.length];
                        obstacles.push({
                            id: `obs2_${i}`,
                            kind: kind2,
                            x: lane2,
                            halfW: kind2 === "boulder" ? 0.34 : (kind2 === "puddle" ? 0.32 : 0.22),
                            smashed: false
                        });
                    }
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
                z: 4 * SEG_LEN,
                x: 0.0,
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
                z: 5.5 * SEG_LEN,
                x: -0.45,
                speed: 0,
                baseMul: diff.rivalBaseMul * 1.025,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                boostTimer: 0,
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
                z: 5.5 * SEG_LEN,
                x: 0.45,
                speed: 0,
                baseMul: diff.rivalBaseMul * 0.99,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                boostTimer: 0,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                seed: 2.3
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
            return b.z - a.z;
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

    function triggerNitroBurst(racer, duration = 1.2) {
        if (!racer || racer.nitro < 25) return false;
        racer.nitro = Math.max(0, racer.nitro - 25);
        racer.boostTimer = Math.max(racer.boostTimer, duration);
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
        racer.spinTimer = 0;
        racer.spinAngle = 0;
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
        const medals = ["🥇", "🥈", "🥉"];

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
            controls.setCharge("nitro", Math.max(0, Math.min(1, p.nitro / 100)));
            controls.setCooldown("shield", p.shieldCd, 9.0);
        }
    }

    function updateTurnWarning() {
        if (!turnWarningEl) return;
        if (state.phase !== "playing" || stage.isPaused()) {
            turnWarningEl.classList.add("is-hidden");
            return;
        }
        const p = getPlayer();
        const baseSeg = Math.floor(p.z / SEG_LEN);
        let peakCurve = 0;
        for (let offset = 10; offset <= 28; offset++) {
            const seg = state.segments[baseSeg + offset];
            if (!seg) break;
            if (Math.abs(seg.curve) > Math.abs(peakCurve)) {
                peakCurve = seg.curve;
            }
        }
        if (Math.abs(peakCurve) >= 2.2) {
            turnWarningEl.textContent = peakCurve < 0 ? "⬅️ 前方左急弯，注意压弯！" : "➡️ 前方右急弯，注意压弯！";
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
        state.skyOffset = 0;
        state.launchBannerTimer = 1.05;
        state.bursts = [];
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
        const bonuses = [600, 350, 180];
        state.cupScore += bonuses[playerRank - 1] || 180;

        const saved = storage.submitScore(state.cupScore);
        state.highScore = saved.highScore;
        audio.playLevelUp();

        const cfg = currentStageCfg();
        const titles = [
            "🏆 冠军！小青蛙冲过终点拿第一！",
            "🥈 亚军！紧咬小兔子只差一步！",
            "🥉 季军！多用氮气加速就能超车！"
        ];
        finishTitle.textContent = titles[playerRank - 1] || titles[0];
        finishSubtitle.textContent =
            cfg.stage < 3
                ? `已完成第 ${cfg.stage} 赛段「${cfg.name}」，荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 180} 分)！`
                : `三赛段森林冠军杯完赛！荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 180} 分)！`;

        podiumList.innerHTML = "";
        const medals = ["🥇", "🥈", "🥉"];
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
        if (obs.smashed) return;
        const isInvuln = racer.shieldTimer > 0 || racer.boostTimer > 0;
        if (isInvuln) {
            obs.smashed = true;
            addBurst(racer.z + SEG_LEN, obs.x, obs.kind === "boulder" ? 110 : 84);
            if (racer.isPlayer) {
                const pts = racer.boostTimer > 0 ? (obs.kind === "boulder" ? 60 : 40) : 30;
                state.cupScore += pts;
                addPopup(racer.z + SEG_LEN * 1.6, racer.x, racer.boostTimer > 0 ? `+${pts} 💥 撞碎障碍！` : `+${pts} 🛡️ 护盾免疫！`, "#7dd3fc");
                audio.playExplosion(false);
                stage.triggerShake(5, 0.14);
            }
            return;
        }

        if (racer.hitInvuln > 0) return;
        racer.hitInvuln = 0.85;
        if (obs.kind === "boulder") {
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
        } else {
            racer.slowTimer = 0.80;
            racer.speed *= 0.62;
            if (racer.isPlayer) {
                audio.playHit();
                stage.triggerShake(3, 0.12);
                addPopup(racer.z + SEG_LEN * 1.4, racer.x, "💦 泥洼溅水减速！", "#d6d3d1");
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
        if (p.hitInvuln > 0) p.hitInvuln = Math.max(0, p.hitInvuln - dt);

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
            }
        }

        const vec = controls.getVector();
        const steerIn = Math.abs(vec.x) > 0.05 ? vec.x : 0;
        p.steer += (steerIn - p.steer) * Math.min(1, dt * 12);

        const speedRatio = Math.max(0.25, p.speed / diff.baseSpeed);
        p.x += steerIn * diff.steerSpeed * dt;
        // Centrifugal curve pull pushes outside on tight bends!
        if (curSeg && Math.abs(curSeg.curve) > 0.15) {
            const driftPull = curSeg.curve * 0.19 * speedRatio * diff.driftMul * dt;
            p.x -= driftPull;
            state.skyOffset = (state.skyOffset - curSeg.curve * speedRatio * 24 * dt) % 1024;
        }
        p.x = Math.max(-1.62, Math.min(1.62, p.x));

        const offRoad = Math.abs(p.x) > 1.02;
        let targetSpeed = diff.baseSpeed;
        if (vec.y < -0.25) targetSpeed *= 1.07;
        else if (vec.y > 0.45) targetSpeed *= 0.70;
        if (offRoad && p.boostTimer <= 0 && p.shieldTimer <= 0) {
            targetSpeed *= 0.66;
        }
        if (p.boostTimer > 0) {
            targetSpeed = diff.baseSpeed * 1.54;
        } else if (p.slowTimer > 0) {
            targetSpeed *= 0.60;
        }

        const accel = targetSpeed > p.speed ? 860 : 680;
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
        if (r.hitInvuln > 0) r.hitInvuln = Math.max(0, r.hitInvuln - dt);
        if (r.spinTimer > 0) {
            r.spinTimer = Math.max(0, r.spinTimer - dt);
            r.spinAngle += dt * Math.PI * 3.1;
        } else {
            r.spinAngle = 0;
        }

        // Look ahead several segments to weave around boulders/cones cleanly
        const curIdx = Math.max(0, Math.floor(r.z / SEG_LEN));
        let desiredX = Math.sin(state.elapsed * 0.65 + r.seed) * 0.64;
        for (let off = 1; off <= 6; off++) {
            const seg = state.segments[curIdx + off];
            if (!seg) break;
            for (const obs of seg.obstacles) {
                if (!obs.smashed && Math.abs(obs.x - desiredX) < 0.45) {
                    desiredX = obs.x >= 0 ? -0.56 : 0.56;
                }
            }
        }

        const xDelta = Math.max(-1.35 * dt, Math.min(1.35 * dt, desiredX - r.x));
        r.x = Math.max(-0.88, Math.min(0.88, r.x + xDelta));

        // Subtle rubber-banding keeps rivals challenging and fun to race against
        const gapSegs = (player.z - r.z) / SEG_LEN;
        const rubber = Math.max(0.88, Math.min(1.13, 1.0 + gapSegs * 0.011));
        let targetSpeed = diff.baseSpeed * r.baseMul * rubber;
        if (r.boostTimer > 0) targetSpeed *= 1.32;
        else if (r.slowTimer > 0) targetSpeed *= 0.64;

        r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 4.8);
        r.z += r.speed * dt;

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
                    if (item.kind !== "boostPad" && item.collected) continue;
                    if (item.kind === "boostPad" && item.collectedBy.has(r.id)) continue;
                    if (Math.abs(item.x - r.x) > 0.36) continue;

                    if (item.kind === "boostPad") {
                        item.collectedBy.add(r.id);
                        r.boostTimer = Math.max(r.boostTimer, 1.35);
                        if (r.isPlayer) {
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

        // Light kart-to-kart side bump separation
        for (let i = 0; i < state.racers.length; i++) {
            for (let j = i + 1; j < state.racers.length; j++) {
                const a = state.racers[i];
                const b = state.racers[j];
                if (Math.abs(a.z - b.z) < SEG_LEN * 0.75 && Math.abs(a.x - b.x) < 0.34) {
                    const push = (0.34 - Math.abs(a.x - b.x)) * 0.5;
                    const dir = a.x >= b.x ? 1 : -1;
                    a.x = Math.max(-1.4, Math.min(1.4, a.x + dir * push));
                    b.x = Math.max(-1.4, Math.min(1.4, b.x - dir * push));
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

        const p = getPlayer();
        updatePlayer(p, dt);
        for (let i = 1; i < state.racers.length; i++) {
            updateRival(state.racers[i], dt);
        }
        resolveWorldCollisions();

        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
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
        const shift = ((state.skyOffset % drawW) + drawW) % drawW;
        for (let x = shift - drawW; x < w; x += drawW) {
            ctx.drawImage(sky, x, 0, drawW + 1, skyH);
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

        // 1. Sky + rolling distant forest treeline backdrop
        drawSkyHorizon(ctx, w, horizonY);

        // Base lush meadow below horizon
        ctx.fillStyle = "#2f7d32";
        ctx.fillRect(0, horizonY, w, h - horizonY + 8);
        if (imgReady(images.bgMeadow)) {
            ctx.drawImage(images.bgMeadow, 0, 0, images.bgMeadow.naturalWidth, 128, 0, horizonY, w, h - horizonY + 8);
        }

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

            const segTop = Math.max(horizonY - 2, p2.screenY);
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

        // 3. Back-to-front painter pass for props, boost pads, puddles, pickups, obstacles, arches, and rivals
        for (let k = visibleSegs.length - 1; k >= 0; k--) {
            const { idx, seg, p1, clipY } = visibleSegs[k];
            const segW = p1.screenW;
            const segX = p1.screenX;
            const baseY = p1.screenY;
            if (baseY > h + 80 || baseY < horizonY - 20) continue;

            const scaleRef = segW / 240;

            // Surface-level items & puddles
            for (const item of seg.items) {
                if (item.kind !== "boostPad" || !imgReady(images.itemBoostPad)) continue;
                const ix = segX + item.x * segW;
                const padW = Math.max(8, segW * 0.44);
                const padH = padW * 0.48;
                drawRoadSprite(ctx, w, images.itemBoostPad, ix, baseY, padW, padH, clipY, { composite: "screen" });
            }
            for (const obs of seg.obstacles) {
                if (obs.smashed || obs.kind !== "puddle" || !imgReady(images.obsPuddle)) continue;
                const ox = segX + obs.x * segW;
                const pw = Math.max(8, segW * 0.48);
                const ph = pw * 0.36;
                drawRoadSprite(ctx, w, images.obsPuddle, ox, baseY, pw, ph, clipY);
            }

            // Upright coins & nitro bottles
            for (const item of seg.items) {
                if (item.collected || item.kind === "boostPad") continue;
                const ix = segX + item.x * segW;
                const bob = Math.sin(state.elapsed * 6 + idx * 0.5) * 8 * scaleRef;
                if (item.kind === "coin" && imgReady(images.itemCoin)) {
                    const sz = Math.max(6, segW * 0.25);
                    drawRoadSprite(ctx, w, images.itemCoin, ix, baseY - 6 * scaleRef + bob, sz, sz, clipY);
                } else if (item.kind === "nitro" && imgReady(images.itemNitro)) {
                    const sz = Math.max(6, segW * 0.31);
                    drawRoadSprite(ctx, w, images.itemNitro, ix, baseY - 6 * scaleRef + bob, sz, sz, clipY);
                }
            }

            // Upright 3D obstacles (cones, mossy boulder+logs, banana peels)
            for (const obs of seg.obstacles) {
                if (obs.smashed || obs.kind === "puddle") continue;
                const ox = segX + obs.x * segW;
                if (obs.kind === "cone" && imgReady(images.obsCone3d)) {
                    const cw = Math.max(6, segW * 0.28);
                    drawRoadSprite(ctx, w, images.obsCone3d, ox, baseY, cw, cw * 1.18, clipY);
                } else if (obs.kind === "boulder" && imgReady(images.obsBoulder3d)) {
                    const bw = Math.max(8, segW * 0.54);
                    drawRoadSprite(ctx, w, images.obsBoulder3d, ox, baseY, bw, bw * 0.86, clipY);
                } else if (obs.kind === "banana" && imgReady(images.obsBanana3d)) {
                    const kw = Math.max(6, segW * 0.26);
                    drawRoadSprite(ctx, w, images.obsBanana3d, ox, baseY, kw, kw * 0.92, clipY);
                }
            }

            // Roadside trees, flower bushes, and overhead tunnel archways
            for (const prop of seg.props) {
                if (prop.kind === "arch" && imgReady(images.propArch3d)) {
                    const aw = Math.max(24, segW * 2.52);
                    const ah = aw * 0.625;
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

            // Rival rear-view karts standing on this segment
            for (const r of state.racers) {
                if (r.isPlayer) continue;
                const rSegIdx = Math.max(0, Math.min(total - 1, Math.floor(r.z / SEG_LEN)));
                if (rSegIdx !== idx) continue;
                const rImg = images[r.spriteKey];
                if (!imgReady(rImg)) continue;

                const rx = segX + r.x * segW;
                const kartSz = Math.max(12, segW * 0.56);
                if (baseY >= clipY + kartSz * 0.6) continue;

                ctx.save();
                if (clipY < baseY) {
                    ctx.beginPath();
                    ctx.rect(0, 0, w, clipY);
                    ctx.clip();
                }
                // Soft contact shadow
                ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
                ctx.beginPath();
                ctx.ellipse(rx, baseY - 2, kartSz * 0.36, kartSz * 0.11, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.translate(rx, baseY - kartSz * 0.46);
                ctx.rotate(r.spinAngle);
                ctx.drawImage(rImg, -kartSz * 0.5, -kartSz * 0.5, kartSz, kartSz);
                if (r.boostTimer > 0 && imgReady(images.vfxFlame)) {
                    ctx.globalCompositeOperation = "lighter";
                    ctx.drawImage(images.vfxFlame, -kartSz * 0.16, kartSz * 0.12, kartSz * 0.32, kartSz * 0.44);
                }
                ctx.restore();

                if (kartSz > 36) {
                    ctx.save();
                    ctx.font = "800 12px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
                    ctx.textAlign = "center";
                    ctx.lineWidth = 3.5;
                    ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
                    ctx.fillStyle = "#fef08a";
                    ctx.strokeText(r.shortName, rx, baseY - kartSz - 4);
                    ctx.fillText(r.shortName, rx, baseY - kartSz - 4);
                    ctx.restore();
                }
            }
        }

        // 4. Foreground Player Frog Kart (3rd-Person Rear Tail)
        const frogImg = images.kartFrogRear;
        if (imgReady(frogImg)) {
            const pProj = projectPoint(p.x, getInterpolatedSegY(p.z), p.z, camX, camY, camZ, w, horizonY, focalX, focalY);
            const kartW = Math.max(118, Math.min(168, w * 0.25));
            const kartX = pProj.screenX;
            const bounce = state.phase === "playing" ? Math.sin(state.elapsed * 26) * (p.speed / 800) * 2.5 : 0;
            const kartBaseY = Math.min(h - 32, Math.max(h * 0.72, pProj.screenY)) + bounce;

            ctx.save();
            // Ground shadow
            ctx.fillStyle = "rgba(15, 23, 42, 0.42)";
            ctx.beginPath();
            ctx.ellipse(kartX, kartBaseY - 4, kartW * 0.42, kartW * 0.12, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.translate(kartX, kartBaseY - kartW * 0.46);
            ctx.rotate(p.steer * 0.13 + p.spinAngle);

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

        // 5. Explosion bursts & floating popups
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
        }

        // Compact right-edge mini race progress strip cleanly above buttons
        if (state.racers.length === 3) {
            const finishZ = getFinishZ();
            const trackTop = 62;
            const trackH = Math.max(120, Math.min(195, h * 0.28));
            const trackX = w - 22;
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
            ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(trackX - 8, trackTop, 16, trackH, 8);
            ctx.fill();
            ctx.stroke();

            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("🏁", trackX, trackTop + 13);

            const barStart = trackTop + trackH - 12;
            const barSpan = trackH - 28;
            state.racers.forEach((r) => {
                const prog = Math.max(0, Math.min(1, r.z / Math.max(1, finishZ)));
                const py = barStart - prog * barSpan;
                ctx.fillStyle = r.badgeColor;
                ctx.beginPath();
                ctx.arc(trackX, py, r.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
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
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused(),
                rivalsCount: Math.max(0, state.racers.length - 1)
            };
        }
    });
})();
