/**
 * games/frog-forest-maze/game.js - 《🧩 小青蛙森林迷宫大冒险》
 * 全 AI 精绘 3D 绘本俯视迷宫探险游戏：
 * 1. 探险家小青蛙操控虚拟摇杆平滑穿行绿篱迷宫（支持贴墙自动滑角防卡死）；
 * 2. 收集黄金莲花钥匙打开彩虹终点门，拾取发光星草莓拿高分，踩蓝色传送蘑菇跨越半张地图；
 * 3. 按【🧭 萤火指路】触发 BFS 最短路萤火虫路径指引，按【💨 加速跳】冲刺并免疫贪睡小刺猬碰撞。
 */
(function () {
    "use strict";

    const Kit = window.ChuanGameKit;
    if (!Kit) return;

    const ASSET_BASE = "/games/frog-forest-maze/assets/";
    const IMAGE_SOURCES = {
        cover: `${ASSET_BASE}cover.webp`,
        bgFloor: `${ASSET_BASE}bg_floor.webp`,
        tileHedge: `${ASSET_BASE}tile_hedge.png`,
        frog: `${ASSET_BASE}frog_explorer.png`,
        itemKey: `${ASSET_BASE}item_key.png`,
        itemBerry: `${ASSET_BASE}item_berry.png`,
        doorLocked: `${ASSET_BASE}prop_door_locked.png`,
        doorOpen: `${ASSET_BASE}prop_door_open.png`,
        mushroom: `${ASSET_BASE}prop_mushroom_pad.png`,
        hedgehog: `${ASSET_BASE}enemy_hedgehog.png`,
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
    const hintBanner = document.getElementById("hintBanner");

    const levelText = document.getElementById("levelText");
    const keysPill = document.getElementById("keysPill");
    const keysText = document.getElementById("keysText");
    const scoreText = document.getElementById("scoreText");
    const timeText = document.getElementById("timeText");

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
        easy: { label: "🌟 轻松", baseGrid: 9, maxGrid: 13, speed: 4.1, hogSpeed: 0.85, berryBonus: 6 },
        normal: { label: "🌿 探索", baseGrid: 11, maxGrid: 17, speed: 4.35, hogSpeed: 1.15, berryBonus: 9 },
        master: { label: "🔥 挑战", baseGrid: 13, maxGrid: 17, speed: 4.6, hogSpeed: 1.55, berryBonus: 12 }
    };

    const audio = Kit.createAudio();
    const storage = Kit.createStorage("frog-forest-maze");

    const controls = Kit.createTouchControls(controlsLayer, {
        joystick: true,
        deadzone: 0.10,
        buttons: [
            { id: "dash", label: "加速跳", icon: "💨", size: "lg", color: "#22c55e", key: "Space" },
            { id: "hint", label: "萤火指路", icon: "🧭", size: "md", color: "#facc15", key: "KeyE" }
        ]
    });

    const state = {
        phase: "ready", // "ready" | "playing" | "cleared"
        difficulty: "normal",
        level: 1,
        score: 0,
        highScore: storage.getHighScore(),
        frameCount: 0,
        elapsed: 0,
        cols: 11,
        rows: 11,
        grid: [],
        explored: [],
        exitCell: { r: 9, c: 9 },
        doorOpen: false,
        keys: [],
        berries: [],
        mushrooms: [],
        hedgehogs: [],
        bursts: [],
        popups: [],
        hintPath: [],
        hintTimer: 0,
        hintCd: 0,
        player: {
            x: 1.5,
            y: 1.5,
            radius: 0.29,
            facing: 1,
            hopPhase: 0,
            dashTimer: 0,
            dashCd: 0,
            invulnTimer: 0,
            teleportCd: 0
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

    function bfsDistances(grid, startR, startC) {
        const rows = grid.length;
        const cols = grid[0].length;
        const dist = Array.from({ length: rows }, () => new Array(cols).fill(-1));
        const queue = [[startR, startC]];
        dist[startR][startC] = 0;
        let head = 0;
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        while (head < queue.length) {
            const [r, c] = queue[head++];
            const d = dist[r][c];
            for (const [dr, dc] of dirs) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 0 && dist[nr][nc] === -1) {
                    dist[nr][nc] = d + 1;
                    queue.push([nr, nc]);
                }
            }
        }
        return dist;
    }

    function shortestPath(grid, startR, startC, goalR, goalC) {
        const rows = grid.length;
        const cols = grid[0].length;
        if (startR === goalR && startC === goalC) return [{ r: startR, c: startC }];
        const prev = Array.from({ length: rows }, () => new Array(cols).fill(null));
        const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
        const queue = [[startR, startC]];
        visited[startR][startC] = true;
        let head = 0;
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        while (head < queue.length) {
            const [r, c] = queue[head++];
            if (r === goalR && c === goalC) break;
            for (const [dr, dc] of dirs) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 0 && !visited[nr][nc]) {
                    visited[nr][nc] = true;
                    prev[nr][nc] = [r, c];
                    queue.push([nr, nc]);
                }
            }
        }
        if (!visited[goalR] || !visited[goalR][goalC]) return [];
        const path = [];
        let cur = [goalR, goalC];
        while (cur) {
            path.push({ r: cur[0], c: cur[1] });
            cur = prev[cur[0]][cur[1]];
        }
        path.reverse();
        return path;
    }

    function buildLevel(levelNum) {
        const diff = currentDiffCfg();
        const diffIdx = state.difficulty === "easy" ? 1 : (state.difficulty === "master" ? 3 : 2);
        const gridGrowth = Math.floor((levelNum - 1) / 2) * 2;
        const size = Math.min(diff.maxGrid, diff.baseGrid + gridGrowth);
        const cols = size;
        const rows = size;
        state.cols = cols;
        state.rows = rows;

        const rng = createRng(levelNum * 9973 + diffIdx * 131 + 2026);
        const grid = Array.from({ length: rows }, () => new Array(cols).fill(1));
        const dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]];

        // Recursive DFS maze carve starting at (1, 1)
        const stack = [[1, 1]];
        grid[1][1] = 0;
        while (stack.length > 0) {
            const [r, c] = stack[stack.length - 1];
            const candidates = [];
            for (const [dr, dc] of dirs) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr > 0 && nr < rows - 1 && nc > 0 && nc < cols - 1 && grid[nr][nc] === 1) {
                    candidates.push([nr, nc, r + dr / 2, c + dc / 2]);
                }
            }
            if (candidates.length === 0) {
                stack.pop();
            } else {
                const pick = candidates[Math.floor(rng() * candidates.length)];
                grid[pick[2]][pick[3]] = 0;
                grid[pick[0]][pick[1]] = 0;
                stack.push([pick[0], pick[1]]);
            }
        }

        // Open ~24% extra inner connectors to create alternate exploration loops around hedgehogs
        for (let r = 1; r < rows - 1; r++) {
            for (let c = 1; c < cols - 1; c++) {
                if (grid[r][c] !== 1) continue;
                const horizOpen = grid[r][c - 1] === 0 && grid[r][c + 1] === 0 && grid[r - 1][c] === 1 && grid[r + 1][c] === 1;
                const vertOpen = grid[r - 1][c] === 0 && grid[r + 1][c] === 0 && grid[r][c - 1] === 1 && grid[r][c + 1] === 1;
                if ((horizOpen || vertOpen) && rng() < 0.24) {
                    grid[r][c] = 0;
                }
            }
        }

        state.grid = grid;
        state.explored = Array.from({ length: rows }, () => new Array(cols).fill(false));

        const dist = bfsDistances(grid, 1, 1);
        const floorCells = [];
        for (let r = 1; r < rows - 1; r++) {
            for (let c = 1; c < cols - 1; c++) {
                if (grid[r][c] === 0 && dist[r][c] >= 0) {
                    const openN = (grid[r - 1][c] === 0 ? 1 : 0) + (grid[r + 1][c] === 0 ? 1 : 0) +
                        (grid[r][c - 1] === 0 ? 1 : 0) + (grid[r][c + 1] === 0 ? 1 : 0);
                    floorCells.push({ r, c, dist: dist[r][c], openN });
                }
            }
        }

        // Place Exit Door at farthest corner/cell from start (1, 1)
        floorCells.sort((a, b) => b.dist - a.dist);
        const exitPick = floorCells[0] || { r: rows - 2, c: cols - 2 };
        state.exitCell = { r: exitPick.r, c: exitPick.c };
        state.doorOpen = false;

        const used = new Set(["1,1", `${exitPick.r},${exitPick.c}`]);
        const keyTargetCount = levelNum === 1 ? 1 : (levelNum === 2 ? 2 : 3);
        const keyCandidates = floorCells
            .filter((cell) => !used.has(`${cell.r},${cell.c}`) && cell.dist >= 4)
            .sort((a, b) => {
                // Prioritize dead-end pockets & distinct quadrants
                const nDiff = a.openN - b.openN;
                if (nDiff !== 0) return nDiff;
                return b.dist - a.dist;
            });

        state.keys = [];
        for (const cand of keyCandidates) {
            if (state.keys.length >= keyTargetCount) break;
            const farEnough = state.keys.every((k) => Math.hypot(k.r - cand.r, k.c - cand.c) >= 3.2);
            if (farEnough || state.keys.length === 0) {
                state.keys.push({ r: cand.r, c: cand.c, collected: false });
                used.add(`${cand.r},${cand.c}`);
            }
        }
        // Fallback fill if tight grid needed another key
        if (state.keys.length < keyTargetCount) {
            for (const cand of floorCells) {
                if (state.keys.length >= keyTargetCount) break;
                if (used.has(`${cand.r},${cand.c}`) || cand.dist < 2) continue;
                state.keys.push({ r: cand.r, c: cand.c, collected: false });
                used.add(`${cand.r},${cand.c}`);
            }
        }

        // Teleporter Magic Mushroom pair starting from Level 2
        state.mushrooms = [];
        if (levelNum >= 2) {
            const mushPool = floorCells.filter((cell) => !used.has(`${cell.r},${cell.c}`) && cell.dist >= 3);
            if (mushPool.length >= 2) {
                const mA = mushPool[Math.floor(rng() * Math.min(4, mushPool.length))];
                const farPool = mushPool.filter((cell) => Math.hypot(cell.r - mA.r, cell.c - mA.c) >= 4.5);
                const mB = (farPool.length > 0 ? farPool : mushPool)[Math.floor(rng() * (farPool.length || mushPool.length))];
                if (mA && mB && (mA.r !== mB.r || mA.c !== mB.c)) {
                    state.mushrooms = [
                        { r: mA.r, c: mA.c, targetIdx: 1 },
                        { r: mB.r, c: mB.c, targetIdx: 0 }
                    ];
                    used.add(`${mA.r},${mA.c}`);
                    used.add(`${mB.r},${mB.c}`);
                }
            }
        }

        // Bonus Glowing Star-Strawberries
        const berryPool = floorCells.filter((cell) => !used.has(`${cell.r},${cell.c}`) && cell.dist >= 2);
        state.berries = [];
        const wantBerries = Math.min(diff.berryBonus, berryPool.length);
        for (let i = 0; i < berryPool.length && state.berries.length < wantBerries; i++) {
            const idx = Math.floor(rng() * berryPool.length);
            const cell = berryPool[idx];
            if (!cell || used.has(`${cell.r},${cell.c}`)) continue;
            used.add(`${cell.r},${cell.c}`);
            state.berries.push({ r: cell.r, c: cell.c, collected: false });
        }

        // Cute Patrolling Hedgehog Critters (fewer, gentler, keeping start & exit clear)
        const hogTarget = state.difficulty === "easy"
            ? (levelNum <= 1 ? 0 : 1)
            : (state.difficulty === "master"
                ? (levelNum <= 1 ? 1 : 2)
                : (levelNum <= 3 ? 1 : 2));
        state.hedgehogs = [];
        const corridors = [];
        for (let r = 1; r < rows - 1; r++) {
            for (let c = 1; c < cols - 1; c++) {
                if (grid[r][c] !== 0 || dist[r][c] < 6 || used.has(`${r},${c}`)) continue;
                if (Math.abs(r - exitPick.r) + Math.abs(c - exitPick.c) <= 2) continue;
                let maxC = c;
                while (maxC + 1 < cols - 1 && grid[r][maxC + 1] === 0 && `${r},${maxC + 1}` !== `${exitPick.r},${exitPick.c}`) {
                    maxC += 1;
                }
                if (maxC - c >= 2) {
                    corridors.push({ axis: "h", r, minC: c, maxC, span: maxC - c });
                }
                let maxR = r;
                while (maxR + 1 < rows - 1 && grid[maxR + 1][c] === 0 && `${maxR + 1},${c}` !== `${exitPick.r},${exitPick.c}`) {
                    maxR += 1;
                }
                if (maxR - r >= 2) {
                    corridors.push({ axis: "v", c, minR: r, maxR, span: maxR - r });
                }
            }
        }
        corridors.sort((a, b) => b.span - a.span);
        for (const corr of corridors) {
            if (state.hedgehogs.length >= hogTarget) break;
            if (corr.axis === "h") {
                const overlap = state.hedgehogs.some((h) => h.axis === "h" && h.r === corr.r);
                if (overlap) continue;
                state.hedgehogs.push({
                    axis: "h",
                    r: corr.r,
                    min: corr.minC + 0.5,
                    max: corr.maxC + 0.5,
                    x: (corr.minC + corr.maxC + 1) * 0.5,
                    y: corr.r + 0.5,
                    dir: rng() < 0.5 ? 1 : -1,
                    facing: 1,
                    sleepTimer: 0
                });
            } else {
                const overlap = state.hedgehogs.some((h) => h.axis === "v" && h.c === corr.c);
                if (overlap) continue;
                state.hedgehogs.push({
                    axis: "v",
                    c: corr.c,
                    min: corr.minR + 0.5,
                    max: corr.maxR + 0.5,
                    x: corr.c + 0.5,
                    y: (corr.minR + corr.maxR + 1) * 0.5,
                    dir: rng() < 0.5 ? 1 : -1,
                    facing: 1,
                    sleepTimer: 0
                });
            }
        }

        // Reset Player at (1.5, 1.5)
        state.player.x = 1.5;
        state.player.y = 1.5;
        state.player.facing = 1;
        state.player.hopPhase = 0;
        state.player.dashTimer = 0;
        state.player.dashCd = 0;
        state.player.invulnTimer = 0;
        state.player.teleportCd = 0;
        state.hintPath = [];
        state.hintTimer = 0;
        state.hintCd = 0;
        state.bursts = [];
        state.popups = [];
        revealAround(1, 1);
    }

    function revealAround(centerR, centerC) {
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const nr = centerR + dr;
                const nc = centerC + dc;
                if (nr >= 0 && nr < state.rows && nc >= 0 && nc < state.cols) {
                    state.explored[nr][nc] = true;
                }
            }
        }
    }

    function addPopup(wx, wy, text, color = "#fde047") {
        state.popups.push({ x: wx, y: wy, yOff: 0, text, color, life: 1.0 });
    }

    function addBurst(wx, wy, size = 76) {
        state.bursts.push({ x: wx, y: wy, size, life: 0.42, maxLife: 0.42 });
    }

    function computeHintPath() {
        const pr = Math.max(1, Math.min(state.rows - 2, Math.floor(state.player.y)));
        const pc = Math.max(1, Math.min(state.cols - 2, Math.floor(state.player.x)));
        const uncollected = state.keys.filter((k) => !k.collected);
        let bestPath = [];
        if (uncollected.length > 0) {
            for (const k of uncollected) {
                const candidate = shortestPath(state.grid, pr, pc, k.r, k.c);
                if (candidate.length > 0 && (bestPath.length === 0 || candidate.length < bestPath.length)) {
                    bestPath = candidate;
                }
            }
        } else {
            bestPath = shortestPath(state.grid, pr, pc, state.exitCell.r, state.exitCell.c);
        }
        state.hintPath = bestPath;
    }

    function triggerDash() {
        const p = state.player;
        if (state.phase !== "playing" || stage.isPaused() || p.dashCd > 0) return false;
        p.dashTimer = 1.8;
        p.dashCd = 2.6;
        audio.playShield();
        addPopup(p.x, p.y - 0.35, "💨 蛙跳加速！越过小刺猬！", "#4ade80");
        return true;
    }

    function triggerHint() {
        if (state.phase !== "playing" || stage.isPaused() || state.hintCd > 0) return false;
        computeHintPath();
        state.hintTimer = 4.5;
        state.hintCd = 4.0;
        audio.playPickup();
        const uncollected = state.keys.some((k) => !k.collected);
        if (hintBanner) {
            hintBanner.textContent = uncollected ? "✨ 萤火虫带你去找黄金钥匙！" : "✨ 大门已开，跟着萤火虫冲出门！";
            hintBanner.classList.remove("is-hidden");
        }
        addPopup(state.player.x, state.player.y - 0.35, "🧭 萤火虫指路！", "#fde047");
        return true;
    }

    controls.onButtonPress("dash", () => {
        triggerDash();
    });

    controls.onButtonPress("hint", () => {
        triggerHint();
    });

    function syncDifficultyUi() {
        if (!diffPicker) return;
        diffPicker.querySelectorAll(".diff-chip").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-diff") === state.difficulty);
        });
    }

    function syncHud() {
        const totalKeys = state.keys.length;
        const gotKeys = state.keys.filter((k) => k.collected).length;
        levelText.textContent = String(state.level);
        keysText.textContent = `${gotKeys}/${totalKeys}`;
        if (keysPill) {
            keysPill.classList.toggle("is-ready", state.doorOpen);
        }
        scoreText.textContent = String(state.score);
        timeText.textContent = String(Math.floor(state.elapsed));
        if (hintBanner) {
            hintBanner.classList.toggle("is-hidden", !(state.phase === "playing" && !stage.isPaused() && state.hintTimer > 0));
        }
        controls.setCooldown("dash", state.player.dashCd, 2.6);
        controls.setCooldown("hint", state.hintCd, 4.0);
    }

    function startMazeLevel(resetProgress = false) {
        audio.unlock();
        audio.playButton();
        if (resetProgress) {
            state.level = 1;
            state.score = 0;
        }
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

    function completeLevel() {
        if (state.phase !== "playing") return;
        state.phase = "cleared";
        const speedBonus = Math.max(80, Math.round(320 - state.elapsed * 4));
        const levelBonus = 250 + state.level * 80 + speedBonus;
        state.score += levelBonus;
        const saved = storage.submitScore(state.score);
        state.highScore = saved.highScore;
        audio.playLevelUp();

        clearTitle.textContent = `🎉 第 ${state.level} 关森林迷宫通关！`;
        clearSubtitle.textContent = `小青蛙仅用 ${state.elapsed.toFixed(1)} 秒走出迷宫，赢得 +${levelBonus} 奖励分！下一关还有更多奇趣岔路和神秘宝藏哦！`;
        finalLevelText.textContent = `第${state.level}关`;
        finalScoreText.textContent = String(state.score);
        finalHighScoreText.textContent = String(state.highScore);
        nextLevelBtn.textContent = `🚀 挑战第 ${state.level + 1} 关迷宫！`;
        syncHud();
        clearOverlay.classList.remove("is-hidden");
    }

    function isWallAt(r, c) {
        if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return true;
        return state.grid[r][c] === 1;
    }

    function pushOutOfWalls(p) {
        const rMin = Math.floor(p.y - p.radius) - 1;
        const rMax = Math.floor(p.y + p.radius) + 1;
        const cMin = Math.floor(p.x - p.radius) - 1;
        const cMax = Math.floor(p.x + p.radius) + 1;
        for (let r = rMin; r <= rMax; r++) {
            for (let c = cMin; c <= cMax; c++) {
                if (!isWallAt(r, c)) continue;
                const nearestX = Math.max(c, Math.min(c + 1, p.x));
                const nearestY = Math.max(r, Math.min(r + 1, p.y));
                const dx = p.x - nearestX;
                const dy = p.y - nearestY;
                const d2 = dx * dx + dy * dy;
                if (d2 < p.radius * p.radius) {
                    const d = Math.sqrt(d2);
                    if (d > 0.0001) {
                        const overlap = p.radius - d;
                        p.x += (dx / d) * overlap;
                        p.y += (dy / d) * overlap;
                    } else {
                        p.x += p.radius * 0.5;
                    }
                }
            }
        }
    }

    function updateGame(dt) {
        if (state.phase !== "playing") return;
        state.frameCount += 1;
        state.elapsed += dt;

        const diff = currentDiffCfg();
        const p = state.player;
        if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
        if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
        if (p.teleportCd > 0) p.teleportCd = Math.max(0, p.teleportCd - dt);
        if (state.hintCd > 0) state.hintCd = Math.max(0, state.hintCd - dt);
        if (state.hintTimer > 0) {
            state.hintTimer = Math.max(0, state.hintTimer - dt);
            if (state.frameCount % 12 === 0 && state.hintTimer > 0) {
                computeHintPath();
            }
        }

        const vec = controls.getVector();
        const mag = Math.hypot(vec.x, vec.y);
        if (mag > 0.05) {
            const spd = diff.speed * (p.dashTimer > 0 ? 1.65 : 1.0);
            if (Math.abs(vec.x) > 0.12) p.facing = vec.x >= 0 ? 1 : -1;
            p.x += vec.x * spd * dt;
            pushOutOfWalls(p);
            p.y += vec.y * spd * dt;
            pushOutOfWalls(p);
            p.hopPhase += dt * (p.dashTimer > 0 ? 18 : 13);
        } else {
            p.hopPhase = 0;
        }

        const pr = Math.floor(p.y);
        const pc = Math.floor(p.x);
        revealAround(pr, pc);

        // Collect Golden Keys
        for (const k of state.keys) {
            if (k.collected) continue;
            if (Math.hypot(p.x - (k.c + 0.5), p.y - (k.r + 0.5)) < 0.58) {
                k.collected = true;
                state.score += 100;
                addBurst(k.c + 0.5, k.r + 0.5, 84);
                const gotCount = state.keys.filter((item) => item.collected).length;
                if (gotCount >= state.keys.length && !state.doorOpen) {
                    state.doorOpen = true;
                    audio.playLevelUp();
                    addBurst(state.exitCell.c + 0.5, state.exitCell.r + 0.5, 110);
                    addPopup(p.x, p.y - 0.4, "🌈 彩虹大门打开啦！快冲出口！", "#4ade80");
                } else {
                    audio.playPickup();
                    addPopup(k.c + 0.5, k.r + 0.35, "+100 🔑 拿到金钥匙！", "#fde047");
                }
                if (state.hintTimer > 0) computeHintPath();
            }
        }

        // Collect Star-Strawberries
        for (const b of state.berries) {
            if (b.collected) continue;
            if (Math.hypot(p.x - (b.c + 0.5), p.y - (b.r + 0.5)) < 0.52) {
                b.collected = true;
                state.score += 30;
                audio.playPickup();
                addPopup(b.c + 0.5, b.r + 0.35, "+30 🍓", "#fda4af");
            }
        }

        // Bounce Teleport Mushrooms
        if (p.teleportCd <= 0 && state.mushrooms.length >= 2) {
            for (const m of state.mushrooms) {
                if (Math.hypot(p.x - (m.c + 0.5), p.y - (m.r + 0.5)) < 0.46) {
                    const dest = state.mushrooms[m.targetIdx];
                    if (dest) {
                        addBurst(p.x, p.y, 82);
                        p.x = dest.c + 0.5;
                        p.y = dest.r + 0.5;
                        p.teleportCd = 1.6;
                        audio.playShield();
                        addBurst(p.x, p.y, 92);
                        addPopup(p.x, p.y - 0.4, "🍄 嗖！蘑菇传送成功！", "#c084fc");
                        if (state.hintTimer > 0) computeHintPath();
                        break;
                    }
                }
            }
        }

        // Patrol Hedgehog Critters (hop past during dash or nap gently to clear the path)
        for (const h of state.hedgehogs) {
            h.sleepTimer = Math.max(0, (h.sleepTimer || 0) - dt);
            if (h.sleepTimer <= 0) {
                if (h.axis === "h") {
                    h.x += h.dir * diff.hogSpeed * dt;
                    if (h.x >= h.max) { h.x = h.max; h.dir = -1; }
                    else if (h.x <= h.min) { h.x = h.min; h.dir = 1; }
                    h.facing = h.dir >= 0 ? 1 : -1;
                } else {
                    h.y += h.dir * diff.hogSpeed * dt;
                    if (h.y >= h.max) { h.y = h.max; h.dir = -1; }
                    else if (h.y <= h.min) { h.y = h.min; h.dir = 1; }
                }
            }

            const hDist = Math.hypot(p.x - h.x, p.y - h.y);
            if (p.dashTimer > 0 && h.sleepTimer <= 0 && hDist < 1.15) {
                h.sleepTimer = 4.0;
                state.score += 20;
                audio.playPickup();
                addBurst(h.x, h.y, 68);
                addPopup(h.x, h.y - 0.35, "💤 蛙跳越过！+20", "#86efac");
            } else if (h.sleepTimer <= 0 && p.invulnTimer <= 0 && p.dashTimer <= 0 && hDist < 0.35) {
                p.invulnTimer = 2.0;
                h.sleepTimer = 3.0;
                const kx = p.x - h.x;
                const ky = p.y - h.y;
                const kd = Math.hypot(kx, ky) || 1;
                p.x += (kx / kd) * 0.22;
                p.y += (ky / kd) * 0.22;
                pushOutOfWalls(p);
                audio.playHurt();
                stage.triggerShake(4, 0.14);
                addBurst(p.x, p.y, 64);
                addPopup(p.x, p.y - 0.4, "💤 小刺猬打瞌睡让路啦！快过去！", "#fde047");
            }
        }

        // Update VFX
        for (let i = state.bursts.length - 1; i >= 0; i--) {
            state.bursts[i].life -= dt;
            if (state.bursts[i].life <= 0) state.bursts.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
            state.popups[i].life -= dt;
            state.popups[i].yOff += 34 * dt;
            if (state.popups[i].life <= 0) state.popups.splice(i, 1);
        }

        // Check Open Exit Gate
        const exitDist = Math.hypot(p.x - (state.exitCell.c + 0.5), p.y - (state.exitCell.r + 0.5));
        if (exitDist < 0.56) {
            if (state.doorOpen) {
                completeLevel();
                return;
            } else if (state.frameCount % 45 === 1) {
                addPopup(state.exitCell.c + 0.5, state.exitCell.r + 0.2, "🔒 还差金钥匙才能开门哦！", "#fde047");
            }
        }

        syncHud();
    }

    function renderGame(ctx, metrics) {
        const w = metrics.width || 560;
        const h = metrics.height || 820;
        const shake = stage.getShakeOffset();

        ctx.fillStyle = "#13311a";
        ctx.fillRect(0, 0, w, h);

        const tileSz = Math.max(46, Math.min(72, Math.floor(Math.min(w, h) / (Math.min(state.cols, 11) + 0.6))));
        const worldW = state.cols * tileSz;
        const worldH = state.rows * tileSz;

        const targetCamX = state.player.x * tileSz - w * 0.5;
        const targetCamY = state.player.y * tileSz - h * 0.5;
        const camX = worldW <= w ? -(w - worldW) * 0.5 : Math.max(-18, Math.min(worldW - w + 18, targetCamX));
        const camY = worldH <= h ? -(h - worldH) * 0.5 : Math.max(-64, Math.min(worldH - h + 28, targetCamY));

        ctx.save();
        ctx.translate(-Math.round(camX) + shake.x, -Math.round(camY) + shake.y);

        // 1. Textured floor tiles
        const startC = Math.max(0, Math.floor(camX / tileSz) - 1);
        const endC = Math.min(state.cols - 1, Math.ceil((camX + w) / tileSz) + 1);
        const startR = Math.max(0, Math.floor(camY / tileSz) - 1);
        const endR = Math.min(state.rows - 1, Math.ceil((camY + h) / tileSz) + 1);

        if (imgReady(images.bgFloor)) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, worldW, worldH);
            ctx.clip();
            const tileSpan = tileSz * 3;
            for (let r = startR; r <= endR; r += 3) {
                for (let c = startC; c <= endC; c += 3) {
                    ctx.drawImage(images.bgFloor, c * tileSz, r * tileSz, tileSpan, tileSpan);
                }
            }
            ctx.restore();
        } else {
            ctx.fillStyle = "#8f6b47";
            ctx.fillRect(0, 0, worldW, worldH);
        }

        // 2. Hint BFS glowing firefly breadcrumbs on floor
        if (state.hintTimer > 0 && state.hintPath.length > 1) {
            ctx.save();
            for (let i = 1; i < state.hintPath.length; i++) {
                const node = state.hintPath[i];
                const pulse = 0.68 + 0.32 * Math.sin(state.elapsed * 8 - i * 0.6);
                const fx = (node.c + 0.5) * tileSz;
                const fy = (node.r + 0.5) * tileSz + Math.sin(state.elapsed * 6 + i) * 3;
                const rad = tileSz * 0.16 * pulse;
                const grad = ctx.createRadialGradient(fx, fy, 1, fx, fy, rad * 2.1);
                grad.addColorStop(0, "rgba(254, 240, 138, 0.96)");
                grad.addColorStop(0.45, "rgba(250, 204, 21, 0.72)");
                grad.addColorStop(1, "rgba(250, 204, 21, 0)");
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(fx, fy, rad * 2.1, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // 3. Soft drop shadow beneath hedge wall blocks + lush AI Hedge tiles
        for (let r = startR; r <= endR; r++) {
            for (let c = startC; c <= endC; c++) {
                if (state.grid[r][c] !== 1) continue;
                const x = c * tileSz;
                const y = r * tileSz;
                if (r + 1 < state.rows && state.grid[r + 1][c] === 0) {
                    ctx.fillStyle = "rgba(2, 6, 23, 0.28)";
                    ctx.fillRect(x, y + tileSz, tileSz, Math.round(tileSz * 0.16));
                }
                if (imgReady(images.tileHedge)) {
                    ctx.drawImage(images.tileHedge, x - 1, y - 1, tileSz + 2, tileSz + 2);
                } else {
                    ctx.fillStyle = "#166534";
                    ctx.fillRect(x, y, tileSz, tileSz);
                }
            }
        }

        // 4. Exit Gate (Closed Locked Gate -> Open Rainbow Portal Gate)
        const exX = (state.exitCell.c + 0.5) * tileSz;
        const exY = (state.exitCell.r + 0.5) * tileSz;
        const doorImg = state.doorOpen ? images.doorOpen : images.doorLocked;
        if (imgReady(doorImg)) {
            const dSz = tileSz * 0.98;
            if (state.doorOpen && imgReady(images.vfxShield)) {
                ctx.save();
                ctx.translate(exX, exY);
                ctx.rotate(state.elapsed * 1.4);
                ctx.globalCompositeOperation = "screen";
                ctx.globalAlpha = 0.55;
                ctx.drawImage(images.vfxShield, -dSz * 0.75, -dSz * 0.75, dSz * 1.5, dSz * 1.5);
                ctx.restore();
            }
            ctx.drawImage(doorImg, exX - dSz * 0.5, exY - dSz * 0.54, dSz, dSz);
        }

        // 5. Magic Bouncy Teleporter Mushrooms
        if (imgReady(images.mushroom)) {
            const mSz = tileSz * 0.74;
            for (const m of state.mushrooms) {
                const mx = (m.c + 0.5) * tileSz;
                const my = (m.r + 0.5) * tileSz + Math.sin(state.elapsed * 5 + m.r) * 2.5;
                ctx.drawImage(images.mushroom, mx - mSz * 0.5, my - mSz * 0.5, mSz, mSz);
            }
        }

        // 6. Bonus Star-Strawberries
        if (imgReady(images.itemBerry)) {
            const bSz = tileSz * 0.56;
            for (const b of state.berries) {
                if (b.collected) continue;
                const bx = (b.c + 0.5) * tileSz;
                const by = (b.r + 0.5) * tileSz + Math.sin(state.elapsed * 5.2 + b.c) * 2.5;
                ctx.drawImage(images.itemBerry, bx - bSz * 0.5, by - bSz * 0.5, bSz, bSz);
            }
        }

        // 7. Golden Lotus Keys
        if (imgReady(images.itemKey)) {
            const kSz = tileSz * 0.68;
            for (const k of state.keys) {
                if (k.collected) continue;
                const kx = (k.c + 0.5) * tileSz;
                const ky = (k.r + 0.5) * tileSz + Math.sin(state.elapsed * 4.5 + k.r * 0.7) * 3.5;
                ctx.drawImage(images.itemKey, kx - kSz * 0.5, ky - kSz * 0.5, kSz, kSz);
            }
        }

        // 8. Patrolling Cute Hedgehog Critters
        if (imgReady(images.hedgehog)) {
            const hSz = tileSz * 0.54;
            for (const hog of state.hedgehogs) {
                const hx = hog.x * tileSz;
                const hy = hog.y * tileSz;
                const sleeping = (hog.sleepTimer || 0) > 0;
                const bob = sleeping ? Math.sin(state.elapsed * 3 + hog.x) * 1.2 : Math.abs(Math.sin(state.elapsed * 8 + hog.x)) * -3;
                ctx.save();
                ctx.fillStyle = "rgba(15, 23, 42, 0.30)";
                ctx.beginPath();
                ctx.ellipse(hx, hy + hSz * 0.34, hSz * 0.34, hSz * 0.13, 0, 0, Math.PI * 2);
                ctx.fill();
                if (sleeping) {
                    ctx.globalAlpha = 0.72;
                }
                ctx.translate(hx, hy + bob);
                ctx.scale(hog.facing < 0 ? -1 : 1, 1);
                ctx.drawImage(images.hedgehog, -hSz * 0.5, -hSz * 0.5, hSz, hSz);
                ctx.restore();
                if (sleeping) {
                    ctx.save();
                    ctx.font = "900 13px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
                    ctx.textAlign = "center";
                    ctx.fillText("💤", hx, hy - hSz * 0.55 + Math.sin(state.elapsed * 4) * 2);
                    ctx.restore();
                }
            }
        }

        // 9. Explorer Frog Character
        const p = state.player;
        const px = p.x * tileSz;
        const py = p.y * tileSz;
        const fSz = tileSz * 0.84;
        const hopOffset = Math.abs(Math.sin(p.hopPhase)) * 6;
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
        ctx.beginPath();
        ctx.ellipse(px, py + fSz * 0.34, fSz * 0.32, fSz * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        if (p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
            ctx.globalAlpha = 0.55;
        }
        ctx.translate(px, py - hopOffset);
        ctx.scale(p.facing < 0 ? -1 : 1, 1);
        if (imgReady(images.frog)) {
            ctx.drawImage(images.frog, -fSz * 0.5, -fSz * 0.52, fSz, fSz);
        }
        ctx.restore();

        if ((p.dashTimer > 0 || p.invulnTimer > 0) && imgReady(images.vfxShield)) {
            const sh = fSz * 1.32;
            ctx.save();
            ctx.translate(px, py - hopOffset);
            ctx.rotate(state.elapsed * 2.5);
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = 0.72;
            ctx.drawImage(images.vfxShield, -sh * 0.5, -sh * 0.5, sh, sh);
            ctx.restore();
        }

        // 10. Sparkle bursts & floating score popups
        if (imgReady(images.vfxExplosion)) {
            for (const b of state.bursts) {
                const frac = 1 - b.life / b.maxLife;
                const sz = b.size * (0.65 + frac * 0.55);
                ctx.save();
                ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
                ctx.globalCompositeOperation = "lighter";
                ctx.drawImage(images.vfxExplosion, b.x * tileSz - sz * 0.5, b.y * tileSz - sz * 0.5, sz, sz);
                ctx.restore();
            }
        }
        for (const pop of state.popups) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.4));
            ctx.font = "900 14px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
            ctx.fillStyle = pop.color;
            ctx.strokeText(pop.text, pop.x * tileSz, pop.y * tileSz - 24 - pop.yOff);
            ctx.fillText(pop.text, pop.x * tileSz, pop.y * tileSz - 24 - pop.yOff);
            ctx.restore();
        }

        ctx.restore();

        // Cozy lantern atmosphere gently on master difficulty
        if (state.difficulty === "master") {
            const screenPx = px - Math.round(camX);
            const screenPy = py - Math.round(camY);
            const vig = ctx.createRadialGradient(screenPx, screenPy, tileSz * 2.1, screenPx, screenPy, Math.max(w, h) * 0.55);
            vig.addColorStop(0, "rgba(0,0,0,0)");
            vig.addColorStop(1, "rgba(6, 20, 10, 0.48)");
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, w, h);
        }

        // Translucent top-right mini-map cleanly below HUD bar
        const mapSz = w < 600 ? 78 : 96;
        const mapX = w - mapSz - 10;
        const mapY = w < 600 ? 66 : 56;
        const cellPx = mapSz / Math.max(1, state.cols);
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.strokeStyle = "rgba(74, 222, 128, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mapX - 4, mapY - 4, mapSz + 8, mapSz + 8, 10);
        ctx.fill();
        ctx.stroke();

        for (let r = 0; r < state.rows; r++) {
            for (let c = 0; c < state.cols; c++) {
                if (state.grid[r][c] === 1) {
                    ctx.fillStyle = state.explored[r][c] ? "rgba(34, 197, 94, 0.55)" : "rgba(30, 41, 59, 0.65)";
                } else {
                    ctx.fillStyle = state.explored[r][c] ? "rgba(253, 230, 138, 0.30)" : "rgba(15, 23, 42, 0.25)";
                }
                ctx.fillRect(mapX + c * cellPx, mapY + r * cellPx, Math.ceil(cellPx), Math.ceil(cellPx));
            }
        }
        // Exit gate dot
        ctx.fillStyle = state.doorOpen ? "#4ade80" : "#f43f5e";
        ctx.fillRect(mapX + state.exitCell.c * cellPx, mapY + state.exitCell.r * cellPx, Math.max(4, cellPx), Math.max(4, cellPx));
        // Uncollected keys dots
        ctx.fillStyle = "#fde047";
        for (const k of state.keys) {
            if (!k.collected) {
                ctx.beginPath();
                ctx.arc(mapX + (k.c + 0.5) * cellPx, mapY + (k.r + 0.5) * cellPx, Math.max(2.5, cellPx * 0.45), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // Player dot
        ctx.fillStyle = "#22c55e";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mapX + p.x * cellPx, mapY + p.y * cellPx, Math.max(3.5, cellPx * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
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

    Kit.createStudioBridge("frog-forest-maze", audio, stage, {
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
        startMazeLevel(true);
    });

    nextLevelBtn.addEventListener("click", () => {
        state.level += 1;
        startMazeLevel(false);
    });

    replayBtn.addEventListener("click", () => {
        startMazeLevel(false);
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
            const keysCollected = state.keys.filter((k) => k.collected).length;
            return {
                phase: state.phase,
                level: state.level,
                difficulty: state.difficulty,
                score: state.score,
                highScore: state.highScore,
                keysCollected,
                keysTotal: state.keys.length,
                doorOpen: state.doorOpen,
                gridCols: state.cols,
                gridRows: state.rows,
                hintActive: state.hintTimer > 0 && state.hintPath.length > 0,
                frameCount: state.frameCount,
                assetsLoaded: assetsLoadedCount,
                paused: stage.isPaused(),
                hedgehogsCount: state.hedgehogs.length
            };
        }
    });
})();
