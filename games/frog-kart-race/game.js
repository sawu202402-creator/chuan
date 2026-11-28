/**
 * games/frog-kart-race/game.js - 《🏎️ 青蛙飞车：森林竞速大赛》
 * 川川许愿定制全 AI 精绘赛车游戏：
 * 1. 主角为小青蛙（绿色叶翼飞车），与小兔子（胡萝卜橙红飞车）、小老鼠（奶酪金黄飞车）同场竞速；
 * 2. 100% AI 精绘贴图渲染弯曲赛道、草地、路旁森林花丛、路障锥、香蕉皮、泥洼、金币、氮气瓶、加速带与尾焰；
 * 3. 三赛段冠军杯 + 三档竞速速度，支持触屏摇杆转向、氮气火焰冲刺撞飞路障与泡泡护盾免疫，接入 ChuanGameKit。
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-kart-race/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgMeadow: `${ASSET_BASE}bg_meadow.webp`,
        trackRoad: `${ASSET_BASE}track_road.webp`,
        finishLine: `${ASSET_BASE}finish_line.png`,
        kartFrog: `${ASSET_BASE}kart_frog.png`,
        kartRabbit: `${ASSET_BASE}kart_rabbit.png`,
        kartMouse: `${ASSET_BASE}kart_mouse.png`,
        propTree: `${ASSET_BASE}prop_tree.png`,
        propFlowers: `${ASSET_BASE}prop_flowers.png`,
        obsCone: `${ASSET_BASE}obs_cone.png`,
        obsBanana: `${ASSET_BASE}obs_banana.png`,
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

    const DIFFICULTY_CFG = {
        easy: {
            label: "🌟 轻松",
            baseSpeed: 295,
            rivalBaseMul: 0.90,
            steerSpeed: 330,
            obstacleDensity: 0.72
        },
        normal: {
            label: "🔥 竞速",
            baseSpeed: 340,
            rivalBaseMul: 0.97,
            steerSpeed: 375,
            obstacleDensity: 1.0
        },
        fast: {
            label: "⚡ 极速",
            baseSpeed: 392,
            rivalBaseMul: 1.03,
            steerSpeed: 425,
            obstacleDensity: 1.24
        }
    };

    const STAGES = [
        { stage: 1, name: "阳光青草大道", length: 5400, curveScale: 0.75, obsStep: 360 },
        { stage: 2, name: "彩虹弯道林间路", length: 6600, curveScale: 0.95, obsStep: 300 },
        { stage: 3, name: "冠军杯森林冲刺", length: 7800, curveScale: 1.10, obsStep: 265 }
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
        difficulty: "normal",
        stageIdx: 0,
        cupScore: 0,
        highScore: storage.getHighScore(),
        frameCount: 0,
        elapsed: 0,
        launchBannerTimer: 0,
        cameraY: 160,
        racers: [],
        items: [],
        obstacles: [],
        scenery: [],
        bursts: [],
        popups: [],
        lastStanding: []
    };

    function currentStageCfg() {
        return STAGES[state.stageIdx % STAGES.length];
    }

    function currentDiffCfg() {
        return DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
    }

    function getRoadWidth(viewW) {
        return Math.max(260, Math.min(480, viewW * 0.68));
    }

    function roadCenterX(worldY, viewW, stageCfg) {
        const roadW = getRoadWidth(viewW);
        const maxSwing = Math.max(12, (viewW - roadW) * 0.42);
        const straightStart = Math.max(0, Math.min(1, (worldY - 220) / 340));
        const straightEnd = Math.max(0, Math.min(1, (stageCfg.length - worldY - 120) / 360));
        const env = straightStart * straightEnd * stageCfg.curveScale;
        const primary = Math.sin(worldY * 0.0022) * maxSwing * 0.72;
        const secondary = Math.sin(worldY * 0.0051 + 1.4) * maxSwing * 0.28;
        return viewW * 0.5 + (primary + secondary) * Math.min(1.15, env);
    }

    function buildTrackEntities() {
        const cfg = currentStageCfg();
        const diff = currentDiffCfg();
        const startY = 460;
        const endY = cfg.length - 260;

        state.items = [];
        state.obstacles = [];
        state.scenery = [];
        state.bursts = [];
        state.popups = [];

        // Boost pads, gold coins, nitro bottles
        for (let wy = startY; wy < endY; wy += 240) {
            const band = Math.floor(wy / 240);
            if (band % 3 === 1) {
                const lane = ((band * 7) % 3) - 1;
                state.items.push({
                    id: `pad_${wy}`,
                    kind: "boostPad",
                    worldY: wy,
                    laneNorm: lane * 0.46,
                    radius: 34,
                    collectedBy: new Set()
                });
            }

            // Triple coin arc
            const coinLane = Math.sin(band * 0.85) * 0.58;
            for (let c = 0; c < 3; c++) {
                const cy = wy + 65 + c * 52;
                if (cy < endY) {
                    state.items.push({
                        id: `coin_${cy}`,
                        kind: "coin",
                        worldY: cy,
                        laneNorm: Math.max(-0.68, Math.min(0.68, coinLane + (c - 1) * 0.08)),
                        radius: 22,
                        collected: false,
                        phase: cy * 0.02
                    });
                }
            }

            if (band % 4 === 2) {
                const nLane = ((band % 2) === 0 ? -0.45 : 0.45);
                state.items.push({
                    id: `nitro_${wy + 120}`,
                    kind: "nitro",
                    worldY: wy + 120,
                    laneNorm: nLane,
                    radius: 25,
                    collected: false,
                    phase: wy * 0.015
                });
            }
        }

        // Obstacles: traffic cones, banana peels, mud puddles
        const obsStep = Math.round(cfg.obsStep / diff.obstacleDensity);
        const obsKinds = ["cone", "banana", "puddle"];
        for (let wy = startY + 140; wy < endY - 100; wy += obsStep) {
            const idx = Math.floor(wy / obsStep);
            const kind = obsKinds[idx % obsKinds.length];
            const laneChoices = [-0.54, 0.0, 0.54];
            const primaryLane = laneChoices[(idx * 5 + state.stageIdx) % 3];
            state.obstacles.push({
                id: `obs_${wy}`,
                kind,
                worldY: wy,
                laneNorm: primaryLane,
                radius: kind === "puddle" ? 30 : 22,
                smashed: false
            });
            // Occasionally add a second obstacle in another lane on later stages / higher difficulty
            if ((state.stageIdx >= 1 || state.difficulty === "fast") && idx % 3 === 1) {
                const secondLane = laneChoices[(idx * 5 + state.stageIdx + 1) % 3];
                state.obstacles.push({
                    id: `obs2_${wy}`,
                    kind: obsKinds[(idx + 1) % obsKinds.length],
                    worldY: wy + 34,
                    laneNorm: secondLane,
                    radius: 22,
                    smashed: false
                });
            }
        }

        // Roadside forest trees and bright meadow flowers (strictly off-road outside curbs)
        for (let wy = -80; wy <= cfg.length + 520; wy += 128) {
            const rowIdx = Math.round((wy + 80) / 128);
            const leftIsTree = rowIdx % 2 === 0;
            const rightIsTree = (rowIdx + 1) % 2 === 0;
            state.scenery.push({
                worldY: wy + ((rowIdx * 29) % 24),
                side: -1,
                edgePad: 52 + ((rowIdx * 37) % 48),
                kind: leftIsTree ? "tree" : "flowers",
                size: leftIsTree ? 78 + (rowIdx % 3) * 10 : 56 + (rowIdx % 2) * 8,
                rot: ((rowIdx * 1.7) % (Math.PI * 2))
            });
            state.scenery.push({
                worldY: wy + 46 + ((rowIdx * 19) % 24),
                side: 1,
                edgePad: 52 + ((rowIdx * 41) % 48),
                kind: rightIsTree ? "tree" : "flowers",
                size: rightIsTree ? 78 + ((rowIdx + 1) % 3) * 10 : 56 + ((rowIdx + 1) % 2) * 8,
                rot: ((rowIdx * 2.3) % (Math.PI * 2))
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
                spriteKey: "kartFrog",
                badgeColor: "#22c55e",
                worldY: 160,
                laneOffset: 0,
                lateralVel: 0,
                speed: 0,
                maxCruise: diff.baseSpeed,
                tilt: 0,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                nitro: 45,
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
                spriteKey: "kartRabbit",
                badgeColor: "#f97316",
                worldY: 174,
                laneOffset: -64,
                desiredLaneNorm: -0.36,
                speed: 0,
                baseMul: diff.rivalBaseMul * 1.02,
                tilt: 0,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                boostTimer: 0,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                wobbleSeed: 0.7
            },
            {
                id: "mouse",
                name: "🐭 小老鼠",
                shortName: "🐭 小鼠",
                isPlayer: false,
                spriteKey: "kartMouse",
                badgeColor: "#eab308",
                worldY: 174,
                laneOffset: 64,
                desiredLaneNorm: 0.36,
                speed: 0,
                baseMul: diff.rivalBaseMul * 0.985,
                tilt: 0,
                spinAngle: 0,
                spinTimer: 0,
                slowTimer: 0,
                boostTimer: 0,
                hitInvuln: 0,
                finished: false,
                finishTime: 0,
                wobbleSeed: 2.2
            }
        ];
    }

    function getPlayer() {
        return state.racers[0];
    }

    function getLiveStandings() {
        return [...state.racers].sort((a, b) => {
            if (a.finished && b.finished) return a.finishTime - b.finishTime;
            if (a.finished) return -1;
            if (b.finished) return 1;
            return b.worldY - a.worldY;
        });
    }

    function getPlayerRank() {
        const sorted = getLiveStandings();
        const idx = sorted.findIndex((r) => r.isPlayer);
        return idx >= 0 ? idx + 1 : 1;
    }

    function addPopup(worldY, worldX, text, color = "#fde047") {
        state.popups.push({
            worldY,
            worldX,
            text,
            color,
            life: 1.0,
            maxLife: 1.0
        });
    }

    function addBurst(worldY, worldX, size = 76) {
        state.bursts.push({
            worldY,
            worldX,
            size,
            life: 0.42,
            maxLife: 0.42
        });
    }

    function triggerNitroBurst(racer, duration = 1.15) {
        if (!racer || racer.nitro < 25) return false;
        racer.nitro = Math.max(0, racer.nitro - 25);
        racer.boostTimer = Math.max(racer.boostTimer, duration);
        audio.playBigLaser();
        const metrics = stage.getSize();
        const cfg = currentStageCfg();
        const cx = roadCenterX(racer.worldY, metrics.width || 560, cfg) + racer.laneOffset;
        addPopup(racer.worldY + 46, cx, "🔥 氮气冲刺！", "#fb923c");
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
        const metrics = stage.getSize();
        const cfg = currentStageCfg();
        const cx = roadCenterX(racer.worldY, metrics.width || 560, cfg) + racer.laneOffset;
        addPopup(racer.worldY + 46, cx, "🛡️ 泡泡护盾！", "#38bdf8");
        return true;
    }

    controls.onButtonPress("nitro", () => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        const p = getPlayer();
        if (p) triggerNitroBurst(p, 1.15);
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
        const rank = getPlayerRank();
        const medals = ["🥇", "🥈", "🥉"];

        stageText.textContent = String(cfg.stage);
        rankText.textContent = String(rank);
        if (rankPill) {
            rankPill.firstChild.textContent = `${medals[rank - 1] || "🏁"} 第 `;
        }
        scoreText.textContent = String(state.cupScore);

        if (p) {
            const kmh = Math.round((p.speed / 340) * 118);
            speedText.textContent = String(Math.max(0, kmh));
            const remMeters = Math.max(0, Math.round((cfg.length - p.worldY) * 0.35));
            distText.textContent = String(remMeters);
            controls.setCharge("nitro", Math.max(0, Math.min(1, p.nitro / 100)));
            controls.setCooldown("shield", p.shieldCd, 9.0);
        }
    }

    function startStageRace(resetCupScore = false) {
        audio.unlock();
        audio.playButton();
        if (resetCupScore) {
            state.stageIdx = 0;
            state.cupScore = 0;
        }
        buildTrackEntities();
        createRacers();
        state.phase = "playing";
        state.elapsed = 0;
        state.cameraY = 160;
        state.launchBannerTimer = 1.05;
        state.lastStanding = [];
        stage.resume();
        pauseBtn.setAttribute("aria-pressed", "false");
        startOverlay.classList.add("is-hidden");
        finishOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        syncHud();
    }

    function finishStageRace() {
        if (state.phase !== "playing") return;
        state.phase = "finished";
        const cfg = currentStageCfg();
        const standings = [...state.racers].map((r) => {
            if (r.finished) return r;
            const remain = Math.max(0, cfg.length - r.worldY);
            const estSpeed = Math.max(220, r.speed || 260);
            return {
                ...r,
                finishTime: state.elapsed + remain / estSpeed
            };
        }).sort((a, b) => a.finishTime - b.finishTime);

        state.lastStanding = standings;
        const playerRank = standings.findIndex((r) => r.isPlayer) + 1;
        const bonuses = [500, 300, 150];
        state.cupScore += bonuses[playerRank - 1] || 150;

        const saved = storage.submitScore(state.cupScore);
        state.highScore = saved.highScore;

        audio.playLevelUp();

        const titles = [
            "🏆 冠军！小青蛙跑得最快！",
            "🥈 亚军！小青蛙紧追不舍！",
            "🥉 季军！下次加速一定拿第一！"
        ];
        finishTitle.textContent = titles[playerRank - 1] || titles[0];
        finishSubtitle.textContent =
            cfg.stage < 3
                ? `已完成第 ${cfg.stage} 赛段「${cfg.name}」，荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 150} 分)！`
                : `全部三赛段森林冠军杯完赛！最终荣获第 ${playerRank} 名 (+${bonuses[playerRank - 1] || 150} 分)！`;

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

    function applyObstacleHit(racer, obs, worldX) {
        if (obs.smashed) return;
        const isInvuln = racer.shieldTimer > 0 || racer.boostTimer > 0;
        if (isInvuln) {
            obs.smashed = true;
            addBurst(obs.worldY, worldX, 84);
            if (racer.isPlayer) {
                const pts = racer.boostTimer > 0 ? 40 : 30;
                state.cupScore += pts;
                addPopup(obs.worldY + 34, worldX, racer.boostTimer > 0 ? `+${pts} 撞飞路障！` : `+${pts} 护盾免疫！`, "#7dd3fc");
                audio.playExplosion(false);
                stage.triggerShake(4, 0.12);
            }
            return;
        }

        if (racer.hitInvuln > 0) return;
        racer.hitInvuln = 0.85;
        if (obs.kind === "cone") {
            obs.smashed = true;
            racer.slowTimer = 0.65;
            racer.speed *= 0.58;
            addBurst(obs.worldY, worldX, 66);
            if (racer.isPlayer) {
                audio.playHurt();
                stage.triggerShake(6, 0.22);
                addPopup(obs.worldY + 32, worldX, "💥 撞到路障！", "#fda4af");
            }
        } else if (obs.kind === "banana") {
            obs.smashed = true;
            racer.spinTimer = 0.68;
            racer.slowTimer = 0.72;
            racer.speed *= 0.56;
            if (racer.isPlayer) {
                audio.playHurt();
                stage.triggerShake(5, 0.2);
                addPopup(obs.worldY + 32, worldX, "🍌 滑倒转圈啦！", "#fde047");
            }
        } else {
            racer.slowTimer = 0.82;
            racer.speed *= 0.62;
            if (racer.isPlayer) {
                audio.playHit();
                stage.triggerShake(3, 0.14);
                addPopup(obs.worldY + 32, worldX, "💦 踩进泥洼减速！", "#d6d3d1");
            }
        }
    }

    function updatePlayer(racer, dt, metrics, cfg) {
        const diff = currentDiffCfg();
        const roadW = getRoadWidth(metrics.width);
        const halfRoad = roadW * 0.44;
        const maxSide = roadW * 0.56;

        if (racer.shieldCd > 0) racer.shieldCd = Math.max(0, racer.shieldCd - dt);
        if (racer.shieldTimer > 0) racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
        if (racer.boostTimer > 0) racer.boostTimer = Math.max(0, racer.boostTimer - dt);
        if (racer.slowTimer > 0) racer.slowTimer = Math.max(0, racer.slowTimer - dt);
        if (racer.hitInvuln > 0) racer.hitInvuln = Math.max(0, racer.hitInvuln - dt);

        if (racer.spinTimer > 0) {
            racer.spinTimer = Math.max(0, racer.spinTimer - dt);
            racer.spinAngle += dt * Math.PI * 3.1;
        } else {
            racer.spinAngle = 0;
        }

        // Hold nitro button continuously after burst starts to keep burning fuel smoothly
        if (controls.isPressed("nitro") && racer.nitro > 4) {
            if (racer.boostTimer <= 0.05) {
                racer.nitro = Math.max(0, racer.nitro - dt * 28);
                racer.boostTimer = 0.14;
            }
        }

        const vec = controls.getVector();
        const steerInput = Math.abs(vec.x) > 0.05 ? vec.x : 0;
        racer.laneOffset += steerInput * diff.steerSpeed * dt;
        racer.laneOffset = Math.max(-maxSide, Math.min(maxSide, racer.laneOffset));

        const targetTilt = steerInput * 0.24;
        racer.tilt += (targetTilt - racer.tilt) * Math.min(1, dt * 14);

        const offRoad = Math.abs(racer.laneOffset) > halfRoad;
        let targetSpeed = diff.baseSpeed;
        if (vec.y < -0.25) targetSpeed *= 1.07;
        else if (vec.y > 0.45) targetSpeed *= 0.72;
        if (offRoad && racer.boostTimer <= 0 && racer.shieldTimer <= 0) {
            targetSpeed *= 0.78;
        }
        if (racer.boostTimer > 0) {
            targetSpeed = diff.baseSpeed * 1.56;
        } else if (racer.slowTimer > 0) {
            targetSpeed *= 0.62;
        }

        const accel = targetSpeed > racer.speed ? 520 : 420;
        racer.speed += Math.sign(targetSpeed - racer.speed) * Math.min(Math.abs(targetSpeed - racer.speed), accel * dt);
        racer.worldY += racer.speed * dt;
        racer.nitro = Math.min(100, racer.nitro + dt * 4.5);

        if (!racer.finished && racer.worldY >= cfg.length) {
            racer.finished = true;
            racer.finishTime = state.elapsed;
        }
    }

    function updateRival(racer, dt, metrics, cfg) {
        const diff = currentDiffCfg();
        const roadW = getRoadWidth(metrics.width);
        const halfRoad = roadW * 0.39;
        const player = getPlayer();

        if (racer.boostTimer > 0) racer.boostTimer = Math.max(0, racer.boostTimer - dt);
        if (racer.slowTimer > 0) racer.slowTimer = Math.max(0, racer.slowTimer - dt);
        if (racer.hitInvuln > 0) racer.hitInvuln = Math.max(0, racer.hitInvuln - dt);
        if (racer.spinTimer > 0) {
            racer.spinTimer = Math.max(0, racer.spinTimer - dt);
            racer.spinAngle += dt * Math.PI * 3.1;
        } else {
            racer.spinAngle = 0;
        }

        // Look ahead for obstacles to dodge cleanly + drift back to lane
        let targetLane = Math.sin(state.elapsed * 0.7 + racer.wobbleSeed) * halfRoad * 0.72;
        for (const obs of state.obstacles) {
            if (obs.smashed) continue;
            const dy = obs.worldY - racer.worldY;
            if (dy > 10 && dy < 210) {
                const obsX = obs.laneNorm * (roadW * 0.44);
                if (Math.abs(obsX - targetLane) < 58) {
                    targetLane = obsX > 0 ? -halfRoad * 0.75 : halfRoad * 0.75;
                }
            }
        }

        const prevLane = racer.laneOffset;
        const laneDelta = Math.max(-220 * dt, Math.min(220 * dt, targetLane - racer.laneOffset));
        racer.laneOffset = Math.max(-halfRoad, Math.min(halfRoad, racer.laneOffset + laneDelta));
        const targetTilt = Math.max(-0.22, Math.min(0.22, ((racer.laneOffset - prevLane) / Math.max(0.008, dt)) * 0.001));
        racer.tilt += (targetTilt - racer.tilt) * Math.min(1, dt * 10);

        // Fair rubber-banding around player to keep competition exciting
        const gap = player.worldY - racer.worldY;
        const rubberMul = Math.max(0.88, Math.min(1.13, 1.0 + gap * 0.00022));
        let targetSpeed = diff.baseSpeed * racer.baseMul * rubberMul;
        if (racer.boostTimer > 0) targetSpeed *= 1.35;
        else if (racer.slowTimer > 0) targetSpeed *= 0.65;

        racer.speed += (targetSpeed - racer.speed) * Math.min(1, dt * 5.0);
        racer.worldY += racer.speed * dt;

        if (!racer.finished && racer.worldY >= cfg.length) {
            racer.finished = true;
            racer.finishTime = state.elapsed;
        }
    }

    function resolveWorldCollisions(metrics, cfg) {
        const roadW = getRoadWidth(metrics.width);
        const halfInner = roadW * 0.44;

        for (const racer of state.racers) {
            const rx = roadCenterX(racer.worldY, metrics.width, cfg) + racer.laneOffset;

            for (const item of state.items) {
                if (item.kind !== "boostPad" && item.collected) continue;
                if (item.kind === "boostPad" && item.collectedBy.has(racer.id)) continue;
                if (Math.abs(item.worldY - racer.worldY) > 40) continue;

                const ix = roadCenterX(item.worldY, metrics.width, cfg) + item.laneNorm * halfInner;
                if (Math.hypot(ix - rx, item.worldY - racer.worldY) > item.radius + 26) continue;

                if (item.kind === "boostPad") {
                    item.collectedBy.add(racer.id);
                    racer.boostTimer = Math.max(racer.boostTimer, 1.35);
                    if (racer.isPlayer) {
                        state.cupScore += 25;
                        audio.playShield();
                        addPopup(item.worldY + 34, ix, "+25 ⚡ 加速带！", "#22d3ee");
                    }
                } else if (item.kind === "coin" && racer.isPlayer) {
                    item.collected = true;
                    state.cupScore += 20;
                    racer.nitro = Math.min(100, racer.nitro + 18);
                    audio.playPickup();
                    addPopup(item.worldY + 30, ix, "+20", "#fde047");
                } else if (item.kind === "nitro" && racer.isPlayer) {
                    item.collected = true;
                    state.cupScore += 50;
                    racer.nitro = Math.min(100, racer.nitro + 45);
                    racer.boostTimer = Math.max(racer.boostTimer, 0.85);
                    audio.playPickup();
                    addPopup(item.worldY + 34, ix, "+50 🔥 氮气满格！", "#fb923c");
                }
            }

            for (const obs of state.obstacles) {
                if (obs.smashed) continue;
                if (Math.abs(obs.worldY - racer.worldY) > 38) continue;
                const ox = roadCenterX(obs.worldY, metrics.width, cfg) + obs.laneNorm * halfInner;
                if (Math.hypot(ox - rx, obs.worldY - racer.worldY) <= obs.radius + 20) {
                    applyObstacleHit(racer, obs, ox);
                }
            }
        }

        // Light kart-to-kart bump separation so animals don't stack on identical pixels
        for (let i = 0; i < state.racers.length; i++) {
            for (let j = i + 1; j < state.racers.length; j++) {
                const a = state.racers[i];
                const b = state.racers[j];
                const dy = Math.abs(a.worldY - b.worldY);
                const dx = a.laneOffset - b.laneOffset;
                if (dy < 46 && Math.abs(dx) < 38) {
                    const push = (38 - Math.abs(dx)) * 0.5;
                    const dir = dx >= 0 ? 1 : -1;
                    a.laneOffset += dir * push;
                    b.laneOffset -= dir * push;
                }
            }
        }
    }

    function updateGame(dt, metrics) {
        if (state.phase !== "playing") return;
        const cfg = currentStageCfg();
        state.frameCount += 1;
        state.elapsed += dt;
        if (state.launchBannerTimer > 0) {
            state.launchBannerTimer = Math.max(0, state.launchBannerTimer - dt);
        }

        const p = getPlayer();
        updatePlayer(p, dt, metrics, cfg);
        for (let i = 1; i < state.racers.length; i++) {
            updateRival(state.racers[i], dt, metrics, cfg);
        }
        resolveWorldCollisions(metrics, cfg);

        state.cameraY = p.worldY;

        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            state.popups[i].life -= dt;
            state.popups[i].worldY += 46 * dt;
            if (state.popups[i].life <= 0) state.popups.splice(i, 1);
        }

        syncHud();
        if (p.finished) {
            finishStageRace();
        }
    }

    function worldToScreenY(worldY, playerScreenY) {
        return playerScreenY - (worldY - state.cameraY);
    }

    function drawMeadowBackground(ctx, w, h, playerScreenY) {
        ctx.fillStyle = "#2f7d32";
        ctx.fillRect(0, 0, w, h);
        const bg = images.bgMeadow;
        if (!imgReady(bg)) return;
        const tileSize = 360;
        const scrollOffset = ((state.cameraY * 0.9) % tileSize + tileSize) % tileSize;
        for (let y = -tileSize + scrollOffset; y < h + tileSize; y += tileSize) {
            for (let x = 0; x < w; x += tileSize) {
                ctx.drawImage(bg, x, y, tileSize + 1, tileSize + 1);
            }
        }
    }

    function drawCurvingTrack(ctx, w, h, playerScreenY, cfg) {
        const road = images.trackRoad;
        const roadW = getRoadWidth(w);
        if (!imgReady(road)) return;

        const texW = road.naturalWidth;
        const texH = road.naturalHeight;
        const stripH = 12;

        for (let y = -stripH; y < h + stripH; y += stripH) {
            const wy = state.cameraY + (playerScreenY - (y + stripH * 0.5));
            const cx = roadCenterX(wy, w, cfg);
            const dx = cx - roadW * 0.5;
            const sy = Math.floor(((((-wy * 0.9) % texH) + texH) % texH));
            const srcSliceH = Math.max(2, Math.min(texH - sy, Math.ceil(stripH * (texH / roadW)) + 2));
            ctx.drawImage(road, 0, sy, texW, srcSliceH, dx, y - 1, roadW, stripH + 2);
        }

        // Start & finish checkered strips
        const fin = images.finishLine;
        if (imgReady(fin)) {
            [180, cfg.length].forEach((lineY) => {
                const sy = worldToScreenY(lineY, playerScreenY);
                if (sy < -90 || sy > h + 90) return;
                const cx = roadCenterX(lineY, w, cfg);
                const stripW = roadW * 0.84;
                const stripHeight = Math.round(stripW * 0.16);
                ctx.drawImage(fin, cx - stripW * 0.5, sy - stripHeight * 0.5, stripW, stripHeight);
            });
        }
    }

    function drawTrackPropsAndEntities(ctx, w, h, playerScreenY, cfg) {
        const roadW = getRoadWidth(w);
        const halfInner = roadW * 0.44;
        const halfOuter = roadW * 0.50;

        // Roadside trees and flowers
        for (const prop of state.scenery) {
            const sy = worldToScreenY(prop.worldY, playerScreenY);
            if (sy < -120 || sy > h + 120) continue;
            const sprite = prop.kind === "tree" ? images.propTree : images.propFlowers;
            if (!imgReady(sprite)) continue;
            const cx = roadCenterX(prop.worldY, w, cfg);
            const px = cx + prop.side * (halfOuter + prop.edgePad);
            if (px < -100 || px > w + 100) continue;

            ctx.save();
            ctx.translate(px, sy);
            ctx.rotate(prop.rot);
            ctx.drawImage(sprite, -prop.size * 0.5, -prop.size * 0.5, prop.size, prop.size);
            ctx.restore();
        }

        // Items (boost pads first on road surface, then coins & nitro bottles)
        for (const item of state.items) {
            if (item.kind !== "boostPad" && item.collected) continue;
            const sy = worldToScreenY(item.worldY, playerScreenY);
            if (sy < -80 || sy > h + 80) continue;
            const cx = roadCenterX(item.worldY, w, cfg) + item.laneNorm * halfInner;

            if (item.kind === "boostPad" && imgReady(images.itemBoostPad)) {
                const pulse = 1 + 0.06 * Math.sin(state.elapsed * 8 + item.worldY * 0.01);
                const sz = 78 * pulse;
                ctx.save();
                ctx.globalCompositeOperation = "screen";
                ctx.drawImage(images.itemBoostPad, cx - sz * 0.5, sy - sz * 0.5, sz, sz);
                ctx.restore();
            } else if (item.kind === "coin" && imgReady(images.itemCoin)) {
                const bob = Math.sin(state.elapsed * 6 + item.phase) * 3;
                const spinX = 0.78 + 0.22 * Math.abs(Math.cos(state.elapsed * 4.5 + item.phase));
                const sz = 44;
                ctx.save();
                ctx.translate(cx, sy + bob);
                ctx.scale(spinX, 1);
                ctx.drawImage(images.itemCoin, -sz * 0.5, -sz * 0.5, sz, sz);
                ctx.restore();
            } else if (item.kind === "nitro" && imgReady(images.itemNitro)) {
                const bob = Math.sin(state.elapsed * 5 + item.phase) * 4;
                const sz = 54;
                ctx.drawImage(images.itemNitro, cx - sz * 0.5, sy - sz * 0.5 + bob, sz, sz);
            }
        }

        // Obstacles
        for (const obs of state.obstacles) {
            if (obs.smashed) continue;
            const sy = worldToScreenY(obs.worldY, playerScreenY);
            if (sy < -80 || sy > h + 80) continue;
            const cx = roadCenterX(obs.worldY, w, cfg) + obs.laneNorm * halfInner;
            let sprite = images.obsCone;
            let sz = 48;
            if (obs.kind === "banana") {
                sprite = images.obsBanana;
                sz = 46;
            } else if (obs.kind === "puddle") {
                sprite = images.obsPuddle;
                sz = 72;
            }
            if (imgReady(sprite)) {
                ctx.drawImage(sprite, cx - sz * 0.5, sy - sz * 0.5, sz, sz);
            }
        }
    }

    function drawRacers(ctx, w, h, playerScreenY, cfg) {
        const sortedDraw = [...state.racers].sort((a, b) => b.worldY - a.worldY);
        for (const r of sortedDraw) {
            const sy = worldToScreenY(r.worldY, playerScreenY);
            if (sy < -120 || sy > h + 140) continue;
            const cx = roadCenterX(r.worldY, w, cfg) + r.laneOffset;
            const kartSize = r.isPlayer ? 84 : 78;

            ctx.save();
            ctx.translate(cx, sy);
            ctx.rotate(r.tilt + r.spinAngle);

            // Soft contact ground shadow beneath kart
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
            ctx.beginPath();
            ctx.ellipse(0, 6, kartSize * 0.33, kartSize * 0.43, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Nitro jet flame trailing downward behind kart tailpipe
            if (r.boostTimer > 0 && imgReady(images.vfxFlame)) {
                const flick = 0.88 + 0.24 * Math.sin(state.elapsed * 42);
                const fw = 36 * flick;
                const fh = 58 * flick;
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.drawImage(images.vfxFlame, -fw * 0.5, kartSize * 0.26, fw, fh);
                ctx.restore();
            }

            const kartImg = images[r.spriteKey];
            if (imgReady(kartImg)) {
                ctx.drawImage(kartImg, -kartSize * 0.5, -kartSize * 0.5, kartSize, kartSize);
            }

            if (r.shieldTimer > 0 && imgReady(images.vfxShield)) {
                const shSize = kartSize * 1.38;
                ctx.save();
                ctx.rotate(state.elapsed * 2.4);
                ctx.globalCompositeOperation = "screen";
                ctx.globalAlpha = r.shieldTimer < 0.8 ? 0.55 : 0.88;
                ctx.drawImage(images.vfxShield, -shSize * 0.5, -shSize * 0.5, shSize, shSize);
                ctx.restore();
            }

            ctx.restore();

            // Compact crisp name tag cleanly above each kart
            ctx.save();
            ctx.font = "800 12px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.88)";
            ctx.fillStyle = r.isPlayer ? "#86efac" : "#fef08a";
            ctx.strokeText(r.shortName, cx, sy - kartSize * 0.56);
            ctx.fillText(r.shortName, cx, sy - kartSize * 0.56);
            ctx.restore();
        }
    }

    function drawBurstsPopupsAndHudStrip(ctx, w, h, playerScreenY, cfg) {
        for (const b of state.bursts) {
            if (!imgReady(images.vfxExplosion)) continue;
            const sy = worldToScreenY(b.worldY, playerScreenY);
            const t = 1 - b.life / b.maxLife;
            const sz = b.size * (0.65 + t * 0.65);
            ctx.save();
            ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(images.vfxExplosion, b.worldX - sz * 0.5, sy - sz * 0.5, sz, sz);
            ctx.restore();
        }

        for (const pop of state.popups) {
            const sy = worldToScreenY(pop.worldY, playerScreenY);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.4));
            ctx.font = "900 15px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
            ctx.fillStyle = pop.color;
            ctx.strokeText(pop.text, pop.worldX, sy);
            ctx.fillText(pop.text, pop.worldX, sy);
            ctx.restore();
        }

        if (state.phase === "playing" && state.launchBannerTimer > 0) {
            ctx.save();
            const scale = 1 + (1 - state.launchBannerTimer) * 0.18;
            ctx.translate(w * 0.5, h * 0.34);
            ctx.scale(scale, scale);
            ctx.globalAlpha = Math.min(1, state.launchBannerTimer * 1.5);
            ctx.font = "900 32px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 6;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
            ctx.fillStyle = "#fde047";
            ctx.strokeText("🚦 出发！全速冲刺！", 0, 0);
            ctx.fillText("🚦 出发！全速冲刺！", 0, 0);
            ctx.restore();
        }

        // Compact right-edge mini race progress strip cleanly above skill buttons
        if (state.racers.length === 3) {
            const trackTop = 62;
            const trackH = Math.max(120, Math.min(200, h * 0.30));
            const trackX = w - 22;
            ctx.save();
            ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
            ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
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
                const prog = Math.max(0, Math.min(1, r.worldY / cfg.length));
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
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width || 560;
        const h = metrics.height || 820;
        const playerScreenY = Math.min(h * 0.72, h - 148);
        const cfg = currentStageCfg();
        const shake = stage.getShakeOffset();

        ctx.save();
        ctx.translate(shake.x, shake.y);
        drawMeadowBackground(ctx, w, h, playerScreenY);
        drawCurvingTrack(ctx, w, h, playerScreenY, cfg);
        drawTrackPropsAndEntities(ctx, w, h, playerScreenY, cfg);
        drawRacers(ctx, w, h, playerScreenY, cfg);
        drawBurstsPopupsAndHudStrip(ctx, w, h, playerScreenY, cfg);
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
                state.difficulty = btn.getAttribute("data-diff") || "normal";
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

    // Initialize initial preview track behind the start card
    buildTrackEntities();
    createRacers();
    syncDifficultyUi();
    syncHud();
    stage.start(
        (dt, metrics) => updateGame(dt, metrics),
        (ctx, metrics) => renderGame(ctx, metrics)
    );

    Object.defineProperty(window, "__CHUAN_GAME_STATE__", {
        enumerable: true,
        get() {
            const p = getPlayer();
            const cfg = currentStageCfg();
            return {
                phase: state.phase,
                score: state.cupScore,
                highScore: state.highScore,
                stage: cfg.stage,
                difficulty: state.difficulty,
                rank: getPlayerRank(),
                progress: p ? Number(Math.max(0, Math.min(1, p.worldY / cfg.length)).toFixed(3)) : 0,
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
