/**
 * games/frog-bug-feast/game.js - 《🐸 小青蛙捉虫大作战》
 * 全 AI 精绘 3D 儿童友好型荷花池动作游戏：
 * 1. 左手 360° 摇杆控制小青蛙在阳光荷花池自由游动；
 * 2. 右手【👅 闪电伸舌】或直接点击水面飞虫，自动吸附瞄准发射弹性粉红长舌连击捉虫；
 * 3. 【🫧 泡泡护盾】展开护盾光环弹开调皮小螃蟹并牵引减速周边虫群；
 * 4. 彩虹飞虫、宝石蝴蝶、回血萤火虫与皇冠幸运瓢虫，三大荷塘主题关卡循序闯关。
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-bug-feast/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgPond: `${ASSET_BASE}bg_pond.webp`,
        frog: `${ASSET_BASE}frog_hero.png`,
        boomerangAlly: `${ASSET_BASE}frog_boomerang_ally.png`,
        projBoomerang: `${ASSET_BASE}proj_frog_boomerang.png`,
        bugFly: `${ASSET_BASE}bug_fly.png`,
        bugButterfly: `${ASSET_BASE}bug_butterfly.png`,
        bugFirefly: `${ASSET_BASE}bug_firefly.png`,
        bugLadybug: `${ASSET_BASE}bug_ladybug.png`,
        crab: `${ASSET_BASE}hazard_crab.png`,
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
    const stageNameText = document.getElementById("stageNameText");
    const heartsText = document.getElementById("heartsText");
    const comboText = document.getElementById("comboText");
    const scoreText = document.getElementById("scoreText");
    const targetText = document.getElementById("targetText");

    const startBtn = document.getElementById("startBtn");
    const nextLevelBtn = document.getElementById("nextLevelBtn");
    const replayBtn = document.getElementById("replayBtn");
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
        { shortName: "荷花池", fullName: "阳光荷花池", goalMul: 1.0, skyTint: null },
        { shortName: "芦苇湾", fullName: "彩虹芦苇湾", goalMul: 1.35, skyTint: "rgba(14, 165, 233, 0.10)" },
        { shortName: "萤火境", fullName: "萤火虫仙境", goalMul: 1.75, skyTint: "rgba(99, 102, 241, 0.16)" }
    ];

    const DIFFICULTY_CFG = {
        easy: { label: "🌟 轻松", moveSpeed: 280, maxBugs: 9, maxCrabs: 1, crabSpeed: 68, baseGoal: 320, hearts: 4 },
        normal: { label: "🐸 荷塘战", moveSpeed: 310, maxBugs: 10, maxCrabs: 2, crabSpeed: 84, baseGoal: 450, hearts: 3 },
        master: { label: "🔥 捉虫王", moveSpeed: 340, maxBugs: 12, maxCrabs: 3, crabSpeed: 102, baseGoal: 620, hearts: 3 }
    };

    const BUG_TYPES = [
        { kind: "fly", imgKey: "bugFly", pts: 25, weight: 36, size: 48, speed: 92, heal: 0, glow: "#38bdf8" },
        { kind: "butterfly", imgKey: "bugButterfly", pts: 45, weight: 28, size: 54, speed: 116, heal: 0, glow: "#c084fc" },
        { kind: "firefly", imgKey: "bugFirefly", pts: 70, weight: 22, size: 52, speed: 108, heal: 1, glow: "#facc15" },
        { kind: "ladybug", imgKey: "bugLadybug", pts: 110, weight: 14, size: 56, speed: 136, heal: 0, glow: "#fb7185" }
    ];

    const TONGUE_MAX_LEN = 245;
    const BUBBLE_COOLDOWN = 7.0;
    const BOOMERANG_COOLDOWN = 4.5;

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-bug-feast");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "tongue", label: "闪电伸舌", icon: "👅", size: "lg", color: "#ec4899", key: "Space" },
            { id: "boomerang", label: "回旋镖", icon: "🪃", size: "md", color: "#f59e0b", key: "KeyQ" },
            { id: "bubble", label: "泡泡护盾", icon: "🫧", size: "md", color: "#06b6d4", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared" | "over"
        difficulty: "normal",
        level: 1,
        stageName: STAGES[0].shortName,
        score: 0,
        levelScore: 0,
        levelGoal: 450,
        highScore: storage.getHighScore(),
        hearts: 3,
        maxHearts: 3,
        combo: 0,
        comboTimer: 0,
        caughtCount: 0,
        frameCount: 0,
        elapsed: 0,
        spawnBugCd: 0.2,
        spawnCrabCd: 1.5,
        arenaW: 560,
        arenaH: 820,
        bugs: [],
        crabs: [],
        boomerangs: [],
        ripples: [],
        bursts: [],
        popups: [],
        player: {
            x: 280,
            y: 440,
            angle: 0,
            facing: 1,
            hurtInvuln: 0,
            shieldTimer: 0,
            bubbleCd: 0,
            tongueCd: 0,
            boomerangCd: 0
        },
        ally: {
            x: 224,
            y: 406,
            facing: 1,
            autoCd: 1.4,
            throwAnim: 0
        },
        tongue: {
            active: false,
            stage: "idle", // "idle" | "extend" | "retract"
            angle: 0,
            length: 0,
            maxLen: TONGUE_MAX_LEN,
            caught: []
        }
    };

    function stageFor(lvl) {
        const idx = ((lvl - 1) % STAGES.length + STAGES.length) % STAGES.length;
        return STAGES[idx];
    }

    function arenaBounds() {
        const w = state.arenaW || 560;
        const h = state.arenaH || 820;
        const bottomSafe = Math.max(96, Math.min(132, h * 0.17));
        return {
            left: 38,
            right: Math.max(120, w - 38),
            top: 64,
            bottom: Math.max(200, h - bottomSafe)
        };
    }

    function pickBugType() {
        const totalW = BUG_TYPES.reduce((s, b) => s + b.weight, 0);
        let roll = Math.random() * totalW;
        for (const item of BUG_TYPES) {
            roll -= item.weight;
            if (roll <= 0) return item;
        }
        return BUG_TYPES[0];
    }

    function spawnBug() {
        const bounds = arenaBounds();
        const def = pickBugType();
        const pad = 28;
        const minX = bounds.left + pad;
        const maxX = Math.max(minX + 40, bounds.right - pad);
        const minY = bounds.top + pad;
        const maxY = Math.max(minY + 40, bounds.bottom - pad);

        let x = minX + Math.random() * (maxX - minX);
        let y = minY + Math.random() * (maxY - minY);
        if (Math.hypot(x - state.player.x, y - state.player.y) < 110) {
            x = state.player.x < (minX + maxX) * 0.5 ? maxX - 30 : minX + 30;
        }

        const dir = Math.random() * Math.PI * 2;
        const lvlScale = 1 + Math.min(0.45, (state.level - 1) * 0.08);
        state.bugs.push({
            id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: def.kind,
            imgKey: def.imgKey,
            pts: def.pts,
            size: def.size,
            heal: def.heal,
            glow: def.glow,
            x,
            y,
            vx: Math.cos(dir) * def.speed * lvlScale,
            vy: Math.sin(dir) * def.speed * lvlScale,
            speed: def.speed * lvlScale,
            turnTimer: 0.7 + Math.random() * 1.4,
            slowTimer: 0,
            captured: false,
            bobSeed: Math.random() * Math.PI * 2
        });
    }

    function spawnCrab() {
        const bounds = arenaBounds();
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const fromLeft = Math.random() < 0.5;
        const x = fromLeft ? bounds.left + 12 : bounds.right - 12;
        const y = bounds.top + 48 + Math.random() * Math.max(80, bounds.bottom - bounds.top - 96);
        const speed = diffCfg.crabSpeed * (1 + Math.min(0.4, (state.level - 1) * 0.08));
        const verticalDrift = (Math.random() - 0.5) * 44;

        state.crabs.push({
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            x,
            y,
            vx: (fromLeft ? 1 : -1) * speed,
            vy: verticalDrift,
            size: 56,
            stunTimer: 0,
            bobSeed: Math.random() * Math.PI * 2
        });
    }

    const hudCache = {
        level: "",
        stageName: "",
        hearts: "",
        combo: "",
        levelScore: "",
        levelGoal: ""
    };

    function addPopup(x, y, text, color = "#fde047") {
        if (state.popups.length >= 24) {
            state.popups.shift();
        }
        state.popups.push({ x, y, text, color, yOff: 0, life: 0.88 });
    }

    function addBurst(x, y, size = 76) {
        if (state.bursts.length >= 32) {
            state.bursts.shift();
        }
        state.bursts.push({ x, y, size, life: 0.34, maxLife: 0.34 });
    }

    function addRipple(x, y, maxRadius = 64, color = "rgba(153, 246, 228, 0.7)") {
        if (state.ripples.length >= 28) {
            state.ripples.shift();
        }
        state.ripples.push({ x, y, radius: 14, maxRadius, color, life: 0.55, maxLife: 0.55 });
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
        const nextCombo = String(state.combo);
        if (hudCache.combo !== nextCombo) {
            hudCache.combo = nextCombo;
            comboText.textContent = nextCombo;
        }
        const nextScore = String(state.levelScore);
        if (hudCache.levelScore !== nextScore) {
            hudCache.levelScore = nextScore;
            scoreText.textContent = nextScore;
        }
        const nextGoal = String(state.levelGoal);
        if (hudCache.levelGoal !== nextGoal) {
            hudCache.levelGoal = nextGoal;
            targetText.textContent = nextGoal;
        }
    }

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((chip) => {
            chip.classList.toggle("is-selected", chip.getAttribute("data-diff") === state.difficulty);
        });
    }

    function buildLevel(lvl, resetScore = false) {
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const stCfg = stageFor(lvl);
        state.level = lvl;
        state.stageName = stCfg.shortName;
        state.levelScore = 0;
        state.levelGoal = Math.round(diffCfg.baseGoal * stCfg.goalMul * (1 + Math.floor((lvl - 1) / STAGES.length) * 0.35));

        if (resetScore) {
            state.score = 0;
            state.caughtCount = 0;
            state.maxHearts = diffCfg.hearts;
            state.hearts = diffCfg.hearts;
        }
        state.combo = 0;
        state.comboTimer = 0;
        state.bugs = [];
        state.crabs = [];
        state.boomerangs = [];
        state.ripples = [];
        state.bursts = [];
        state.popups = [];
        state.spawnBugCd = 0.15;
        state.spawnCrabCd = 1.6;

        const w = canvas.clientWidth || window.innerWidth || 560;
        const h = canvas.clientHeight || window.innerHeight || 820;
        state.arenaW = w;
        state.arenaH = h;
        state.player.x = w * 0.5;
        state.player.y = Math.max(150, Math.min(h - 150, h * 0.52));
        state.player.angle = 0;
        state.player.facing = 1;
        state.player.hurtInvuln = 0;
        state.player.shieldTimer = 0;
        state.player.bubbleCd = 0;
        state.player.tongueCd = 0;
        state.player.boomerangCd = 0;
        state.ally.x = Math.max(46, state.player.x - 56);
        state.ally.y = Math.max(82, state.player.y - 34);
        state.ally.facing = 1;
        state.ally.autoCd = 1.2;
        state.ally.throwAnim = 0;

        state.tongue.active = false;
        state.tongue.stage = "idle";
        state.tongue.length = 0;
        state.tongue.caught = [];

        for (let i = 0; i < 6; i++) spawnBug();
        syncHud();
    }

    function startPlay(resetScore) {
        audio.unlock();
        audio.playButton();
        startOverlay.classList.add("is-hidden");
        clearOverlay.classList.add("is-hidden");
        pauseOverlay.classList.add("is-hidden");
        buildLevel(resetScore ? 1 : state.level, resetScore);
        state.phase = "playing";
        controls.setCooldown("tongue", 0, 0.28);
        controls.setCooldown("boomerang", 0, BOOMERANG_COOLDOWN);
        controls.setCooldown("bubble", 0, BUBBLE_COOLDOWN);
        stage.resume();
        pauseBtn.setAttribute("aria-pressed", "false");
    }

    function findAllyTarget(fromX, fromY, maxRange = 320) {
        let best = null;
        let bestDist = maxRange;
        for (const c of state.crabs) {
            if (c.stunTimer > 0) continue;
            const d = Math.hypot(c.x - fromX, c.y - fromY);
            if (d < bestDist) {
                bestDist = d;
                best = c;
            }
        }
        if (best) return best;
        for (const b of state.bugs) {
            if (b.captured) continue;
            const d = Math.hypot(b.x - fromX, b.y - fromY);
            if (d < bestDist) {
                bestDist = d;
                best = b;
            }
        }
        return best;
    }

    function launchBoomerang(startX, startY, angle, maxDist = 270, superShot = false) {
        if (state.boomerangs.length >= 24) {
            state.boomerangs.shift();
        }
        state.boomerangs.push({
            x: startX,
            y: startY,
            angle,
            speed: superShot ? 590 : 540,
            traveled: 0,
            maxDist,
            returning: false,
            superShot,
            spin: 0,
            age: 0
        });
    }

    function triggerBoomerangBarrage() {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.player.boomerangCd > 0) {
            audio.playButton();
            return;
        }
        state.player.boomerangCd = BOOMERANG_COOLDOWN;
        controls.setCooldown("boomerang", BOOMERANG_COOLDOWN, BOOMERANG_COOLDOWN);
        state.ally.throwAnim = 0.35;

        const target = findAllyTarget(state.ally.x, state.ally.y, 440);
        const baseAngle = target
            ? Math.atan2(target.y - state.ally.y, target.x - state.ally.x)
            : state.player.angle;
        state.ally.facing = Math.cos(baseAngle) >= 0 ? 1 : -1;

        [-0.38, 0, 0.38].forEach((offset) => {
            launchBoomerang(state.ally.x, state.ally.y, baseAngle + offset, 300, true);
        });
        audio.playShoot();
        addRipple(state.ally.x, state.ally.y, 78, "rgba(251, 191, 36, 0.78)");
        addPopup(state.ally.x, state.ally.y - 34, "🪃 三连回旋镖齐射！", "#fbbf24");
    }

    function triggerTongue(tapX = null, tapY = null) {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.tongue.active || state.player.tongueCd > 0) return;

        let aimAngle = state.player.angle;
        if (tapX !== null && tapY !== null) {
            const dx = tapX - state.player.x;
            const dy = tapY - state.player.y;
            if (Math.hypot(dx, dy) > 8) {
                aimAngle = Math.atan2(dy, dx);
                state.player.angle = aimAngle;
                if (Math.cos(aimAngle) > 0.12) state.player.facing = 1;
                else if (Math.cos(aimAngle) < -0.12) state.player.facing = -1;
            }
        } else {
            // 友好的智能角度辅助：优先轻吸附面向方向 45° 内最近小虫
            let bestDist = TONGUE_MAX_LEN + 25;
            let bestAngle = aimAngle;
            for (const b of state.bugs) {
                if (b.captured) continue;
                const d = Math.hypot(b.x - state.player.x, b.y - state.player.y);
                if (d < 12 || d > bestDist) continue;
                const a = Math.atan2(b.y - state.player.y, b.x - state.player.x);
                let diff = a - aimAngle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                if (Math.abs(diff) <= Math.PI * 0.28) {
                    bestDist = d;
                    bestAngle = a;
                }
            }
            aimAngle = bestAngle;
        }

        state.tongue.active = true;
        state.tongue.stage = "extend";
        state.tongue.angle = aimAngle;
        state.tongue.length = 18;
        state.tongue.maxLen = TONGUE_MAX_LEN;
        state.tongue.caught = [];
        state.player.tongueCd = 0.28;
        controls.setCooldown("tongue", 0.28, 0.28);
        audio.playShoot();
        addRipple(state.player.x, state.player.y + 8, 48, "rgba(244, 114, 182, 0.65)");
    }

    function triggerBubbleShield() {
        if (state.phase !== "playing" || stage.isPaused()) return;
        audio.unlock();
        if (state.player.bubbleCd > 0) {
            audio.playButton();
            return;
        }
        state.player.shieldTimer = 3.2;
        state.player.bubbleCd = BUBBLE_COOLDOWN;
        controls.setCooldown("bubble", BUBBLE_COOLDOWN, BUBBLE_COOLDOWN);
        audio.playShield();

        addRipple(state.player.x, state.player.y, 165, "rgba(34, 211, 238, 0.85)");
        addRipple(state.player.x, state.player.y, 260, "rgba(103, 232, 249, 0.55)");

        let pulledCount = 0;
        for (const b of state.bugs) {
            if (b.captured) continue;
            const dx = state.player.x - b.x;
            const dy = state.player.y - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 290 && dist > 20) {
                b.x += dx * 0.42;
                b.y += dy * 0.42;
                b.slowTimer = Math.max(b.slowTimer, 2.2);
                pulledCount += 1;
            }
        }
        for (const c of state.crabs) {
            const dx = c.x - state.player.x;
            const dy = c.y - state.player.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 170) {
                const pushAngle = Math.atan2(dy || 0.2, dx || 1);
                c.x += Math.cos(pushAngle) * 75;
                c.y += Math.sin(pushAngle) * 75;
                c.vx = Math.cos(pushAngle) * Math.abs(c.vx || 90);
                c.stunTimer = 1.6;
            }
        }
        addPopup(state.player.x, state.player.y - 36, pulledCount > 0 ? `🫧 泡泡引虫 x${pulledCount}！` : "🫧 泡泡护盾展开！", "#67e8f9");
    }

    controls.onButtonPress("tongue", () => triggerTongue(null, null));
    controls.onButtonPress("boomerang", triggerBoomerangBarrage);
    controls.onButtonPress("bubble", triggerBubbleShield);

    canvas.addEventListener("pointerdown", (e) => {
        if (state.phase !== "playing" || stage.isPaused()) return;
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        triggerTongue(px, py);
    });

    function finishRound(won) {
        state.phase = won ? "cleared" : "over";
        const prevHigh = state.highScore;
        const scoreRes = storage.submitScore(state.score);
        state.highScore = Math.max(prevHigh, scoreRes && typeof scoreRes.highScore === "number" ? scoreRes.highScore : state.score);

        const stCfg = stageFor(state.level);
        finalLevelText.textContent = `第${state.level}关·${stCfg.shortName}`;
        finalScoreText.textContent = String(state.score);
        finalHighScoreText.textContent = String(state.highScore);

        if (won) {
            const nextCfg = stageFor(state.level + 1);
            clearTitle.textContent = `🎉 第 ${state.level} 关·${stCfg.fullName}大丰收！`;
            clearSubtitle.textContent = `小青蛙连击捕捉 ${state.caughtCount} 只飞虫，下一站飞向【${nextCfg.fullName}】继续冒险！`;
            nextLevelBtn.classList.remove("is-hidden");
            replayBtn.classList.add("is-hidden");
            audio.playLevelUp();
        } else {
            clearTitle.textContent = "🦀 被淘气小螃蟹吓一跳！";
            clearSubtitle.textContent = "记住按【🫧 泡泡护盾】弹开螃蟹、多捉发光金色萤火虫恢复爱心，再来挑战一次吧！";
            nextLevelBtn.classList.add("is-hidden");
            replayBtn.classList.remove("is-hidden");
            audio.playHurt();
        }
        clearOverlay.classList.remove("is-hidden");
        syncHud();
    }

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;

        const w = state.arenaW || canvas.clientWidth || 560;
        const h = state.arenaH || canvas.clientHeight || 820;
        const bounds = arenaBounds();
        const diffCfg = DIFFICULTY_CFG[state.difficulty] || DIFFICULTY_CFG.normal;
        const pl = state.player;

        if (pl.hurtInvuln > 0) pl.hurtInvuln = Math.max(0, pl.hurtInvuln - dt);
        if (pl.shieldTimer > 0) pl.shieldTimer = Math.max(0, pl.shieldTimer - dt);
        if (pl.bubbleCd > 0) {
            pl.bubbleCd = Math.max(0, pl.bubbleCd - dt);
            controls.setCooldown("bubble", pl.bubbleCd, BUBBLE_COOLDOWN);
        }
        if (pl.tongueCd > 0) {
            pl.tongueCd = Math.max(0, pl.tongueCd - dt);
            controls.setCooldown("tongue", pl.tongueCd, 0.28);
        }
        if (pl.boomerangCd > 0) {
            pl.boomerangCd = Math.max(0, pl.boomerangCd - dt);
            controls.setCooldown("boomerang", pl.boomerangCd, BOOMERANG_COOLDOWN);
        }
        if (state.comboTimer > 0) {
            state.comboTimer = Math.max(0, state.comboTimer - dt);
            if (state.comboTimer <= 0) state.combo = 0;
        }

        // 1. 小青蛙 360° 游动
        const moveVec = controls.getVector();
        const mag = Math.hypot(moveVec.x, moveVec.y);
        if (mag > 0.05) {
            pl.x += moveVec.x * diffCfg.moveSpeed * dt;
            pl.y += moveVec.y * diffCfg.moveSpeed * dt;
            pl.angle = Math.atan2(moveVec.y, moveVec.x);
            if (moveVec.x > 0.14) pl.facing = 1;
            else if (moveVec.x < -0.14) pl.facing = -1;
            if (state.frameCount % 16 === 0) {
                addRipple(pl.x, pl.y + 12, 42, "rgba(167, 243, 208, 0.5)");
            }
        }
        pl.x = Math.max(bounds.left, Math.min(bounds.right, pl.x));
        pl.y = Math.max(bounds.top, Math.min(bounds.bottom, pl.y));

        // 1b. 回旋镖小青蛙伙伴伴飞与自动投掷
        const al = state.ally;
        const desiredAx = Math.max(bounds.left, Math.min(bounds.right, pl.x - pl.facing * 56));
        const desiredAy = Math.max(bounds.top, Math.min(bounds.bottom, pl.y - 34));
        al.x += (desiredAx - al.x) * Math.min(1, dt * 6);
        al.y += (desiredAy - al.y) * Math.min(1, dt * 6);
        if (al.throwAnim > 0) al.throwAnim = Math.max(0, al.throwAnim - dt);
        al.autoCd -= dt;
        if (al.autoCd <= 0) {
            const allyTarget = findAllyTarget(al.x, al.y, 310);
            if (allyTarget) {
                const aim = Math.atan2(allyTarget.y - al.y, allyTarget.x - al.x);
                al.facing = Math.cos(aim) >= 0 ? 1 : -1;
                al.throwAnim = 0.25;
                launchBoomerang(al.x, al.y, aim, 270, false);
                audio.playShoot();
                al.autoCd = 2.1;
            } else {
                al.facing = pl.facing;
                al.autoCd = 0.45;
            }
        }

        // 1c. 更新飞舞的回旋镖（去程+返程均抓虫退蟹）
        for (let i = state.boomerangs.length - 1; i >= 0; i--) {
            const bm = state.boomerangs[i];
            bm.age += dt;
            bm.spin += dt * 15;
            if (!bm.returning) {
                const step = bm.speed * dt;
                bm.x += Math.cos(bm.angle) * step;
                bm.y += Math.sin(bm.angle) * step;
                bm.traveled += step;
                if (bm.traveled >= bm.maxDist) {
                    bm.returning = true;
                }
            } else {
                const dx = al.x - bm.x;
                const dy = al.y - bm.y;
                const distBack = Math.hypot(dx, dy);
                if (distBack <= 28 || bm.age > 3.5) {
                    state.boomerangs.splice(i, 1);
                    continue;
                }
                const retSpeed = 620;
                bm.x += (dx / distBack) * retSpeed * dt;
                bm.y += (dy / distBack) * retSpeed * dt;
            }

            const catchRadBoost = bm.superShot ? 28 : 22;
            for (const b of state.bugs) {
                if (b.captured) continue;
                if (Math.hypot(b.x - bm.x, b.y - bm.y) <= b.size * 0.52 + catchRadBoost) {
                    b.captured = true;
                    state.combo += 1;
                    state.comboTimer = 3.2;
                    state.caughtCount += 1;
                    const mult = Math.min(4, 1 + (state.combo - 1) * 0.35);
                    const gain = Math.round(b.pts * mult);
                    state.score += gain;
                    state.levelScore += gain;
                    addBurst(b.x, b.y, 70);
                    addPopup(b.x, b.y - 20, `+${gain} 🪃`, "#fde047");
                    if (b.heal > 0 && state.hearts < state.maxHearts) {
                        state.hearts += 1;
                        addPopup(pl.x, pl.y - 52, "❤️+1", "#4ade80");
                    }
                    audio.playPickup();
                }
            }
            for (const c of state.crabs) {
                if (c.stunTimer <= 0 && Math.hypot(c.x - bm.x, c.y - bm.y) <= 44) {
                    c.stunTimer = 1.6;
                    const pushA = Math.atan2(c.y - bm.y, c.x - bm.x);
                    c.x += Math.cos(pushA) * 44;
                    c.y += Math.sin(pushA) * 44;
                    c.vx = -c.vx;
                    state.score += 25;
                    state.levelScore += 25;
                    addBurst(c.x, c.y, 68);
                    addPopup(c.x, c.y - 20, "🪃 击退螃蟹 +25", "#fbbf24");
                    audio.playHit();
                }
            }
        }
        state.bugs = state.bugs.filter((b) => !b.captured);

        // 2. 神奇粉红弹性长舌捉虫
        const tg = state.tongue;
        if (tg.active) {
            if (tg.stage === "extend") {
                tg.length += 1450 * dt;
                if (tg.length >= tg.maxLen) {
                    tg.length = tg.maxLen;
                    tg.stage = "retract";
                }
            } else {
                tg.length -= 1280 * dt;
            }

            const tipX = pl.x + Math.cos(tg.angle) * tg.length;
            const tipY = pl.y + Math.sin(tg.angle) * tg.length;

            // 碰撞飞虫（可一次性舌卷多只）
            for (const b of state.bugs) {
                if (b.captured) continue;
                const d = Math.hypot(b.x - tipX, b.y - tipY);
                if (d <= b.size * 0.62 + 24) {
                    b.captured = true;
                    tg.caught.push(b);
                }
            }
            for (const b of tg.caught) {
                b.x = tipX;
                b.y = tipY;
            }

            // 舌头扫到调皮小螃蟹 -> 安全弹开加趣味分
            for (const c of state.crabs) {
                if (c.stunTimer <= 0 && Math.hypot(c.x - tipX, c.y - tipY) <= 44) {
                    c.stunTimer = 1.4;
                    c.x += Math.cos(tg.angle) * 42;
                    c.y += Math.sin(tg.angle) * 42;
                    c.vx = -c.vx;
                    state.score += 15;
                    state.levelScore += 15;
                    addBurst(tipX, tipY, 56);
                    addPopup(tipX, tipY - 16, "💫 弹开螃蟹 +15", "#5eead4");
                    audio.playHit();
                    tg.stage = "retract";
                }
            }

            if (tg.stage === "retract" && tg.length <= 16) {
                if (tg.caught.length > 0) {
                    let roundBonus = 0;
                    let healed = false;
                    tg.caught.forEach((b) => {
                        state.combo += 1;
                        state.comboTimer = 3.2;
                        state.caughtCount += 1;
                        const mult = Math.min(4, 1 + (state.combo - 1) * 0.35);
                        const gain = Math.round(b.pts * mult);
                        roundBonus += gain;
                        if (b.heal > 0 && state.hearts < state.maxHearts) {
                            state.hearts += 1;
                            healed = true;
                        }
                    });
                    state.score += roundBonus;
                    state.levelScore += roundBonus;
                    addBurst(pl.x, pl.y - 10, 82);
                    const comboTag = state.combo >= 3 ? ` x${state.combo}连击！` : "";
                    addPopup(pl.x, pl.y - 42, `+${roundBonus}${comboTag}`, "#fde047");
                    if (healed) addPopup(pl.x, pl.y - 68, "❤️+1 萤火虫回血！", "#4ade80");
                    audio.playPickup();
                    state.bugs = state.bugs.filter((b) => !b.captured);
                }
                tg.active = false;
                tg.stage = "idle";
                tg.length = 0;
                tg.caught = [];
            }
        }

        // 3. 虫群与螃蟹生成
        state.spawnBugCd -= dt;
        if (state.spawnBugCd <= 0 && state.bugs.length < diffCfg.maxBugs) {
            spawnBug();
            state.spawnBugCd = 0.65;
        }
        state.spawnCrabCd -= dt;
        if (state.spawnCrabCd <= 0 && state.crabs.length < diffCfg.maxCrabs) {
            spawnCrab();
            state.spawnCrabCd = 3.6;
        }

        // 4. 更新飞虫飞舞与边缘回弹
        for (const b of state.bugs) {
            if (b.captured) continue;
            if (b.slowTimer > 0) b.slowTimer = Math.max(0, b.slowTimer - dt);
            b.turnTimer -= dt;
            if (b.turnTimer <= 0) {
                b.turnTimer = 0.8 + Math.random() * 1.4;
                const turnAngle = Math.atan2(b.vy, b.vx) + (Math.random() - 0.5) * 1.6;
                b.vx = Math.cos(turnAngle) * b.speed;
                b.vy = Math.sin(turnAngle) * b.speed;
            }
            const pace = b.slowTimer > 0 ? 0.35 : 1.0;
            b.x += b.vx * pace * dt;
            b.y += b.vy * pace * dt;
            if (b.x < bounds.left + 12) { b.x = bounds.left + 12; b.vx = Math.abs(b.vx); }
            if (b.x > bounds.right - 12) { b.x = bounds.right - 12; b.vx = -Math.abs(b.vx); }
            if (b.y < bounds.top + 14) { b.y = bounds.top + 14; b.vy = Math.abs(b.vy); }
            if (b.y > bounds.bottom - 14) { b.y = bounds.bottom - 14; b.vy = -Math.abs(b.vy); }

            // 小青蛙贴近小虫也可直接张嘴吃掉
            if (Math.hypot(b.x - pl.x, b.y - pl.y) <= b.size * 0.52 + 26) {
                b.captured = true;
                state.combo += 1;
                state.comboTimer = 3.2;
                state.caughtCount += 1;
                const mult = Math.min(4, 1 + (state.combo - 1) * 0.35);
                const gain = Math.round(b.pts * mult);
                state.score += gain;
                state.levelScore += gain;
                addBurst(b.x, b.y, 70);
                addPopup(b.x, b.y - 20, `+${gain}`, "#fde047");
                if (b.heal > 0 && state.hearts < state.maxHearts) {
                    state.hearts += 1;
                    addPopup(pl.x, pl.y - 52, "❤️+1", "#4ade80");
                }
                audio.playPickup();
            }
        }
        state.bugs = state.bugs.filter((b) => !b.captured);

        // 5. 更新调皮小螃蟹
        for (let i = state.crabs.length - 1; i >= 0; i--) {
            const c = state.crabs[i];
            if (c.stunTimer > 0) c.stunTimer = Math.max(0, c.stunTimer - dt);
            const pace = c.stunTimer > 0 ? 0.35 : 1.0;
            c.x += c.vx * pace * dt;
            c.y += c.vy * pace * dt;
            if (c.y < bounds.top + 24) { c.y = bounds.top + 24; c.vy = Math.abs(c.vy); }
            if (c.y > bounds.bottom - 24) { c.y = bounds.bottom - 24; c.vy = -Math.abs(c.vy); }
            if (c.x < -50 || c.x > w + 50) {
                state.crabs.splice(i, 1);
                continue;
            }

            if (c.stunTimer <= 0 && Math.hypot(c.x - pl.x, c.y - pl.y) <= 44) {
                if (pl.shieldTimer > 0) {
                    c.stunTimer = 1.6;
                    c.vx = -c.vx;
                    state.score += 30;
                    state.levelScore += 30;
                    addBurst(c.x, c.y, 68);
                    addPopup(c.x, c.y - 22, "🫧 护盾弹飞 +30", "#67e8f9");
                    audio.playHit();
                } else if (pl.hurtInvuln <= 0) {
                    pl.hurtInvuln = 1.6;
                    c.stunTimer = 1.6;
                    c.vx = -c.vx;
                    state.hearts -= 1;
                    state.combo = 0;
                    addBurst(pl.x, pl.y, 76);
                    addPopup(pl.x, pl.y - 34, "❤️-1", "#fb7185");
                    audio.playHurt();
                    if (state.hearts <= 0) {
                        finishRound(false);
                        return;
                    }
                }
            }
        }

        // 6. 水波、火花、飘字生命周期
        for (let i = state.ripples.length - 1; i >= 0; i--) {
            const r = state.ripples[i];
            r.life -= dt;
            r.radius += ((r.maxRadius - 14) / r.maxLife) * dt;
            if (r.life <= 0) state.ripples.splice(i, 1);
        }
        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            const p = state.popups[i];
            p.life -= dt;
            p.yOff += 46 * dt;
            if (p.life <= 0) state.popups.splice(i, 1);
        }

        if (state.levelScore >= state.levelGoal) {
            finishRound(true);
            return;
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
        if (imgReady(images.bgPond)) {
            const bg = images.bgPond;
            const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
            const dw = bg.naturalWidth * scale;
            const dh = bg.naturalHeight * scale;
            ctx.drawImage(bg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
        } else {
            ctx.fillStyle = "#0d9488";
            ctx.fillRect(0, 0, w, h);
        }

        const stCfg = stageFor(state.level);
        if (stCfg.skyTint) {
            ctx.fillStyle = stCfg.skyTint;
            ctx.fillRect(0, 0, w, h);
        }

        // 水波涟漪
        for (const r of state.ripples) {
            const alpha = Math.max(0, r.life / r.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha * 0.72;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 粉红弹性长舌（绘制在青蛙下/前方）
        const pl = state.player;
        const tg = state.tongue;
        if (tg.active && tg.length > 6) {
            const startX = pl.x + (pl.facing * 12);
            const startY = pl.y + 2;
            const tipX = pl.x + Math.cos(tg.angle) * tg.length;
            const tipY = pl.y + Math.sin(tg.angle) * tg.length;
            ctx.save();
            ctx.lineCap = "round";
            ctx.strokeStyle = "rgba(190, 24, 93, 0.5)";
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();

            ctx.strokeStyle = "#f472b6";
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();

            ctx.fillStyle = "#fbcfe8";
            ctx.beginPath();
            ctx.arc(tipX, tipY, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 小虫精灵
        for (const b of state.bugs) {
            const bob = Math.sin(state.elapsed * 6.5 + b.bobSeed) * 4;
            const rot = Math.sin(state.elapsed * 5 + b.bobSeed) * 0.08;
            ctx.save();
            ctx.fillStyle = b.glow;
            ctx.globalAlpha = b.slowTimer > 0 ? 0.36 : 0.22;
            ctx.beginPath();
            ctx.arc(b.x, b.y + bob, b.size * 0.56, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            drawContainedSprite(ctx, images[b.imgKey], b.x, b.y + bob, b.size, b.size, rot, b.vx > 8);
        }

        // 调皮小螃蟹
        for (const c of state.crabs) {
            const bob = Math.sin(state.elapsed * 7 + c.bobSeed) * 2.5;
            const rot = c.stunTimer > 0
                ? Math.sin(state.elapsed * 22) * 0.22
                : Math.sin(state.elapsed * 8 + c.bobSeed) * 0.07;
            ctx.save();
            if (c.stunTimer > 0) ctx.globalAlpha = 0.68;
            drawContainedSprite(ctx, images.crab, c.x, c.y + bob, c.size, c.size, rot, false);
            ctx.restore();
        }

        // 回旋镖小青蛙伙伴
        const al = state.ally;
        const allyBob = Math.sin(state.elapsed * 4.5 + 1.1) * 3.5;
        const allyScale = 1 + al.throwAnim * 0.45;
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
        ctx.beginPath();
        ctx.ellipse(al.x, al.y + 24, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        drawContainedSprite(ctx, images.boomerangAlly, al.x, al.y + allyBob, 60 * allyScale, 60 * allyScale, 0, al.facing < 0);
        ctx.restore();

        // 飞舞的星光回旋镖
        for (const bm of state.boomerangs) {
            const bmSize = bm.superShot ? 50 : 42;
            drawContainedSprite(ctx, images.projBoomerang, bm.x, bm.y, bmSize, bmSize, bm.spin, false);
        }

        // 小青蛙主角 + 泡泡护盾
        const frogBob = Math.sin(state.elapsed * 3.8) * 3;
        const frogBlink = pl.hurtInvuln > 0 && Math.floor(state.elapsed * 14) % 2 === 0;
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.beginPath();
        ctx.ellipse(pl.x, pl.y + 32, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        if (frogBlink) ctx.globalAlpha = 0.45;
        drawContainedSprite(ctx, images.frog, pl.x, pl.y + frogBob, 86, 86, 0, pl.facing < 0);
        ctx.restore();

        if (pl.shieldTimer > 0) {
            ctx.save();
            ctx.globalAlpha = 0.72 + Math.sin(state.elapsed * 10) * 0.14;
            drawContainedSprite(ctx, images.vfxShield, pl.x, pl.y, 112, 112, state.elapsed * 1.2);
            ctx.restore();
        }

        // 碰撞爆星与漂浮分值
        for (const br of state.bursts) {
            const frac = 1 - br.life / br.maxLife;
            const sz = br.size * (0.65 + frac * 0.55);
            ctx.save();
            ctx.globalAlpha = Math.max(0, br.life / br.maxLife);
            ctx.globalCompositeOperation = "lighter";
            drawContainedSprite(ctx, images.vfxExplosion, br.x, br.y, sz, sz, 0);
            ctx.restore();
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

    Kit.createStudioBridge("frog-bug-feast", audio, stage, {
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

    startBtn.addEventListener("click", () => startPlay(true));
    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startPlay(false);
    });
    replayBtn.addEventListener("click", () => startPlay(true));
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
    restartFromPauseBtn.addEventListener("click", () => startPlay(false));

    buildLevel(1, true);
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
                levelScore: state.levelScore,
                levelGoal: state.levelGoal,
                highScore: state.highScore,
                hearts: state.hearts,
                combo: state.combo,
                caughtCount: state.caughtCount,
                tongueActive: state.tongue.active,
                shieldActive: state.player.shieldTimer > 0,
                boomerangCount: state.boomerangs.length,
                bugCount: state.bugs.length,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused()
            };
        }
    });
})();
