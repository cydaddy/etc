/* ============================================================
   크롬북 터치패드 마스터 — script.js
   Features: Aurora BG | Secret Game Mode | Web Audio FX | Stopwatch
   ============================================================ */

// ── State ──────────────────────────────────────────────────────
let currentStep = 0;
const totalSteps = 7;

// Game Mode
let isGameMode = false;
let gameTimerMS = 0; // Stopwatch in milliseconds
let gameTimerInterval = null;
let secretClickCount = 0;
let secretClickTimer = null;

// ── Elements ───────────────────────────────────────────────────
const progressBar = document.getElementById('progress-bar');
const stepIndicator = document.getElementById('step-indicator');
const gameBadge = document.getElementById('game-mode-badge');
const gameHud = document.getElementById('game-hud');
const hudTimerVal = document.getElementById('hud-timer-val');
const touchWarning = document.getElementById('touch-warning');

// Modal Elements
const modalOverlay = document.getElementById('robot-modal');
const modalEmoji = document.getElementById('modal-emoji');
const modalMsg = document.getElementById('modal-msg');

// ── Touch Block Logic ──────────────────────────────────────────
// Try to gently remind users not to use the touch screen if they tap outside of designated areas
document.addEventListener('touchstart', (e) => {
    // We allow touches on buttons to prevent complete blocking of navigation if they get stuck
    if (e.target.tagName === 'BUTTON') return;
    
    // Briefly highlight the warning
    touchWarning.style.transform = 'scale(1.05)';
    touchWarning.style.background = 'linear-gradient(90deg, rgba(255,107,203,0.9), rgba(255,50,50,0.9))';
    setTimeout(() => {
        touchWarning.style.transform = '';
        touchWarning.style.background = '';
    }, 300);
}, { passive: true });

// ── Aurora Background ──────────────────────────────────────────
(function initAurora() {
    const canvas = document.getElementById('aurora-canvas');
    const ctx = canvas.getContext('2d');

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    const blobs = [
        { x: 0.2, y: 0.3, vx: 0.00018, vy: 0.00012, hue: 185, size: 0.45, amp: 0.12 },
        { x: 0.6, y: 0.5, vx: -0.00015, vy: 0.00020, hue: 270, size: 0.55, amp: 0.14 },
        { x: 0.8, y: 0.2, vx: -0.00020, vy: -0.00010, hue: 310, size: 0.40, amp: 0.10 },
        { x: 0.3, y: 0.7, vx: 0.00012, vy: -0.00018, hue: 140, size: 0.50, amp: 0.13 },
    ];

    let t = 0;
    function draw() {
        t += 1;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        blobs.forEach(b => {
            b.x += b.vx + Math.sin(t * 0.008 + b.hue) * 0.0003;
            b.y += b.vy + Math.cos(t * 0.010 + b.hue) * 0.0003;
            if (b.x < -0.2) b.x = 1.1;
            if (b.x > 1.2) b.x = -0.1;
            if (b.y < -0.2) b.y = 1.1;
            if (b.y > 1.2) b.y = -0.1;

            const cx = b.x * canvas.width;
            const cy = b.y * canvas.height;
            const r = b.size * Math.max(canvas.width, canvas.height);
            const pulse = 1 + b.amp * Math.sin(t * 0.015 + b.hue);

            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * pulse);
            const alpha = 0.18 + 0.07 * Math.sin(t * 0.013 + b.hue);
            grad.addColorStop(0, `hsla(${b.hue}, 100%, 65%, ${alpha})`);
            grad.addColorStop(0.4, `hsla(${b.hue}, 80%,  50%, ${alpha * 0.5})`);
            grad.addColorStop(1, `hsla(${b.hue}, 60%,  30%, 0)`);

            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(cx, cy, r * pulse, r * pulse * 0.55, t * 0.002, 0, Math.PI * 2);
            ctx.fill();
        });
        requestAnimationFrame(draw);
    }
    draw();
})();

// ── Sound Engine ───────────────────────────────────────────────
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function getAudioCtx() {
    if (!audioCtx) audioCtx = new AudioCtx();
    return audioCtx;
}

function playSound(type) {
    try {
        const ctx = getAudioCtx();

        const map = {
            pop: () => synth(ctx, [600, 900], [0.12, 0.06], 'sine', 0.18),
            tap: () => synth(ctx, [440, 660], [0.08, 0.04], 'triangle', 0.14),
            success: () => chord(ctx, [523, 659, 784], 'sine', 0.35),
            unlock: () => jingle(ctx),
            menu: () => synth(ctx, [300, 450], [0.05, 0.05], 'square', 0.08),
            drop: () => synth(ctx, [200, 500], [0.10, 0.08], 'sine', 0.25),
            wrong: () => synth(ctx, [200, 150], [0.08, 0.10], 'sawtooth', 0.20),
            fanfare: () => fanfare(ctx),
            hit: () => synth(ctx, [100, 80], [0.1, 0.15], 'sawtooth', 0.3), // new obstacle sound
        };
        if (map[type]) map[type]();
    } catch (e) {}
}

function synth(ctx, freqs, durs, type, vol) {
    let time = ctx.currentTime;
    freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = type;
        osc.frequency.setValueAtTime(f, time + (i > 0 ? durs[i - 1] : 0));
        gain.gain.setValueAtTime(vol, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + durs[i] + 0.05);
        osc.start(time + (i > 0 ? durs[i - 1] : 0));
        osc.stop(time + durs[i] + 0.1);
    });
}
function blip(ctx, freq, dur, vol) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur + 0.02);
}
function chord(ctx, freqs, type, dur) {
    const vol = 0.12;
    freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = type;
        osc.frequency.value = f;
        gain.gain.setValueAtTime(vol, ctx.currentTime + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        osc.start(ctx.currentTime + i * 0.05);
        osc.stop(ctx.currentTime + dur + 0.1);
    });
}
function jingle(ctx) {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => { setTimeout(() => blip(ctx, f, 0.18, 0.15), i * 80); });
}
function fanfare(ctx) {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319];
    seq.forEach((f, i) => { setTimeout(() => blip(ctx, f, 0.22, 0.16), i * 90); });
}

// ── Secret Game Mode ───────────────────────────────────────────
document.getElementById('secret-trigger').addEventListener('click', () => {
    secretClickCount++;
    playSound('tap');
    if (secretClickTimer) clearTimeout(secretClickTimer);
    secretClickTimer = setTimeout(() => { secretClickCount = 0; }, 2000);

    const el = document.getElementById('secret-trigger');
    el.style.transform = `scale(0.75) rotate(${(Math.random() - 0.5) * 30}deg)`;
    setTimeout(() => el.style.transform = '', 150);

    if (secretClickCount >= 5) {
        secretClickCount = 0;
        activateGameMode();
    }
});

function activateGameMode() {
    isGameMode = true;
    gameBadge.classList.remove('hide');
    document.getElementById('secret-hint').classList.remove('hide');
    gameBadge.style.animation = 'none';
    void gameBadge.offsetWidth;
    gameBadge.style.animation = '';
    playSound('unlock');

    const app = document.getElementById('app');
    app.style.animation = 'none';
    app.style.transform = 'scale(1.03)';
    setTimeout(() => app.style.transform = '', 300);
}

// ── Stopwatch HUD ──────────────────────────────────────────────
function formatTime(ms) {
    const totalS = Math.floor(ms / 1000);
    const m = Math.floor(totalS / 60);
    const s = totalS % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

function startGameTimer() {
    if (!isGameMode) return;
    gameHud.classList.remove('hide');
    gameTimerMS = 0;
    hudTimerVal.textContent = '0:00';
    
    clearInterval(gameTimerInterval);
    const startObj = Date.now();
    gameTimerInterval = setInterval(() => {
        gameTimerMS = Date.now() - startObj;
        hudTimerVal.textContent = formatTime(gameTimerMS);
    }, 100); // UI update rate
}

function stopGameTimer() {
    clearInterval(gameTimerInterval);
}

// ── Modal Actions ──────────────────────────────────────────────
function openModal(emoji, text) {
    modalEmoji.textContent = emoji;
    modalMsg.textContent = text;
    modalOverlay.classList.remove('hide');
    playSound('pop');
}
function closeModal() {
    modalOverlay.classList.add('hide');
    playSound('tap');
}
window.robotAction = function(type) {
    if (type === 'hello') openModal('👋', '안녕! 만나서 반가워요!');
    if (type === 'dance') openModal('💃', '둠칫 둠칫~ 신나게 춤춰요!');
    if (type === 'sing')  openModal('🎤', '라라라~ 룰루랄라~♪');
};

// ── Navigation ────────────────────────────────────────────────
function updateProgress() {
    const pct = (currentStep / totalSteps) * 100;
    progressBar.style.width = pct + '%';
    if (currentStep === 0) stepIndicator.textContent = '시작 준비!';
    else if (currentStep >= totalSteps) stepIndicator.textContent = '완료! 🎉';
    else stepIndicator.textContent = `단계 ${currentStep} / ${totalSteps - 1}`;
}

function showStep(idx) {
    document.querySelectorAll('.step-section').forEach((sec, i) => {
        if (i === idx) sec.classList.remove('hide');
        else sec.classList.add('hide');
    });

    // In step 4 (Scroll), hide the warning text temporarily as it clutters tight spaces
    if (idx === 4) touchWarning.classList.add('hide');
    else touchWarning.classList.remove('hide');

    if (idx === 1) initHoverGame();
    if (idx === 2) initTapGame();
    if (idx === 3) initContextMenu();
    if (idx === 4) initScrollArea();
    if (idx === 5) initDragAndDrop('apple-1', 'basket-1', 'btn-next-5', 1);
    if (idx === 6) initDragAndDrop('dog-1', 'house-1', 'btn-next-6', 2);
    if (idx === 7) initFinish();
}

// Exposed to window so HTML inline onclicks work
window.nextStep = function() {
    if (currentStep < totalSteps) {
        playSound('success');
        currentStep++;
        updateProgress();
        showStep(currentStep);
        if (currentStep === 1) startGameTimer(); // start clock on first real step
    }
}

// ── Step 1 : Hover Stars ───────────────────────────────────────
let starsPopped = 0;
let starMoveInterval = null;

function initHoverGame() {
    const area = document.getElementById('game-hover');
    area.innerHTML = '';
    starsPopped = 0;
    document.getElementById('btn-next-1').classList.add('hide');

    const count = isGameMode ? 15 : 6;
    document.getElementById('hover-target-count').textContent = count;
    if (starMoveInterval) clearInterval(starMoveInterval);

    const stars = [];
    for (let i = 0; i < count; i++) {
        const star = document.createElement('div');
        star.className = 'star' + (isGameMode ? ' fast' : '');
        const emojis = ['⭐', '🌟', '✨', '💫', '🌠'];
        star.textContent = emojis[i % emojis.length];
        star.style.left = (Math.random() * 80 + 5) + '%';
        star.style.top = (Math.random() * 75 + 5) + '%';

        function popStar() {
            if (!star.classList.contains('popped')) {
                star.classList.add('popped');
                starsPopped++;
                playSound('pop');
                checkHoverWin(count);
            }
        }
        
        // Touchpad pointer hover
        star.addEventListener('mouseover', popStar);
        // Fallback for click if they tap instead of hover
        star.addEventListener('click', popStar);

        area.appendChild(star);
        stars.push(star);
    }

    const speed = isGameMode ? 200 : 800;
    starMoveInterval = setInterval(() => {
        stars.forEach(s => {
            if (s.classList.contains('popped')) return;
            let l = parseFloat(s.style.left);
            let t = parseFloat(s.style.top);
            l = Math.max(2, Math.min(92, l + (Math.random() * 6 - 3)));
            t = Math.max(2, Math.min(90, t + (Math.random() * 6 - 3)));
            s.style.left = l + '%';
            s.style.top = t + '%';
        });
    }, speed);
}

function checkHoverWin(total) {
    if (starsPopped >= total) {
        clearInterval(starMoveInterval);
        setTimeout(() => {
            document.getElementById('btn-next-1').classList.remove('hide');
        }, 400);
    }
}

// ── Step 2 : Tap Bubbles ───────────────────────────────────────
let bubblesPopped = 0;
let bubbleMoveInterval = null;

function initTapGame() {
    const area = document.getElementById('game-tap');
    area.innerHTML = '';
    bubblesPopped = 0;
    document.getElementById('btn-next-2').classList.add('hide');
    if (bubbleMoveInterval) clearInterval(bubbleMoveInterval);

    const count = isGameMode ? 15 : 5;
    document.getElementById('tap-target-count').textContent = count;

    const bubbles = [];
    for (let i = 0; i < count; i++) {
        const bub = document.createElement('div');
        bub.className = 'bubble' + (isGameMode ? ' small' : '');
        const emojis = ['🫧', '❄️', '💧', '☁️'];
        bub.textContent = emojis[i % emojis.length];
        bub.style.left = (Math.random() * 78 + 5) + '%';
        bub.style.top = (Math.random() * 72 + 5) + '%';
        bub.style.animationDelay = (Math.random() * 2) + 's';

        bub.addEventListener('click', function () {
            if (this.classList.contains('gone')) return;
            this.classList.add('gone');
            this.style.transform = 'scale(0)';
            this.style.opacity = '0';
            this.style.pointerEvents = 'none';
            bubblesPopped++;
            playSound('pop');
            checkTapWin(count);
        });

        area.appendChild(bub);
        bubbles.push(bub);
    }

    if (isGameMode) {
        bubbleMoveInterval = setInterval(() => {
            bubbles.forEach(b => {
                if (b.classList.contains('gone')) return;
                let l = parseFloat(b.style.left);
                let t = parseFloat(b.style.top);
                l = Math.max(3, Math.min(88, l + (Math.random() * 10 - 5)));
                t = Math.max(3, Math.min(85, t + (Math.random() * 10 - 5)));
                b.style.left = l + '%';
                b.style.top = t + '%';
            });
        }, 500);
    }
}

function checkTapWin(total) {
    if (bubblesPopped >= total) {
        clearInterval(bubbleMoveInterval);
        setTimeout(() => {
            document.getElementById('btn-next-2').classList.remove('hide');
        }, 300);
    }
}

// ── Step 3 : Context Menu ─────────────────────────────────────
let menuDecoyInterval = null;

function initContextMenu() {
    const area = document.getElementById('game-context');
    const menu = document.getElementById('custom-menu');
    const nextBtn = document.getElementById('btn-next-3');

    menu.classList.add('hide');
    nextBtn.classList.add('hide');

    const newArea = area.cloneNode(true);
    area.parentNode.replaceChild(newArea, area);

    // Initial setup
    const robot = newArea.querySelector('#robot-target');
    robot.innerHTML = '🤖<br><span class="robot-label">Zzz... (두 손가락 톡!)</span>';
    
    // In game mode, we can add a fake decoy robot
    if (isGameMode) {
        newArea.innerHTML = '';
        newArea.style.display = 'grid';
        newArea.style.gridTemplateColumns = 'repeat(5, 1fr)';
        newArea.style.gridTemplateRows = 'repeat(2, 1fr)';
        newArea.style.gap = '8px';
        newArea.style.width = '100%';
        newArea.style.height = '240px';
        newArea.style.minHeight = '240px';
        newArea.style.padding = '20px 10px';

        const robots = [];
        // True robot
        const trueRobot = document.createElement('div');
        trueRobot.className = 'robot true-robot';
        trueRobot.style.fontSize = '2.4rem';
        trueRobot.innerHTML = '🤖<br><span class="robot-label" style="font-size:0.7rem">Zzz...</span>';
        robots.push(trueRobot);

        // Fake robots
        for(let i=0; i<9; i++) {
            const decoy = document.createElement('div');
            decoy.className = 'robot decoy';
            decoy.style.fontSize = '2.4rem';
            decoy.innerHTML = '🤖<br><span class="robot-label" style="font-size:0.7rem">Zzz...</span>';
            robots.push(decoy);
        }

        robots.sort(() => Math.random() - 0.5);
        robots.forEach(r => newArea.appendChild(r));
        newArea.appendChild(menu);
    }

    newArea.addEventListener('contextmenu', e => {
        const clickedRobot = e.target.closest('.robot');
        if (!clickedRobot) return;

        e.preventDefault();
        playSound('menu');
        
        window.currentCtxRobot = clickedRobot;

        const rect = newArea.getBoundingClientRect();
        let x = e.clientX - rect.left;
        let y = e.clientY - rect.top;
        x = Math.min(x, newArea.clientWidth - 195);
        y = Math.min(y, newArea.clientHeight - 180);

        const m = newArea.querySelector('#custom-menu');
        m.style.left = x + 'px';
        m.style.top = y + 'px';
        m.classList.remove('hide');

        if (!isGameMode) {
             newArea.querySelector('#robot-target').innerHTML = '🤖<br><span class="robot-label">앗! 비밀 문을 찾아봐!</span>';
        }
    });

    newArea.addEventListener('click', e => {
        const m = newArea.querySelector('#custom-menu');
        if (m && !m.contains(e.target)) m.classList.add('hide');
    });
}

window.unlockSecret = function() {
    const area = document.getElementById('game-context');
    const m = area.querySelector('#custom-menu');
    if (m) m.classList.add('hide');

    if (isGameMode) {
        if (window.currentCtxRobot && window.currentCtxRobot.classList.contains('decoy')) {
            playSound('wrong');
            window.currentCtxRobot.innerHTML = '🤖<br><span class="robot-label" style="font-size:0.6rem">가짜에요</span>';
        } else {
            if (window.currentCtxRobot) window.currentCtxRobot.innerHTML = '🤩<br><span class="robot-label" style="font-size:0.6rem">진짜 발견!</span>';
            playSound('success');
            document.getElementById('btn-next-3').classList.remove('hide');
        }
    } else {
        const r = area.querySelector('#robot-target');
        if (r) r.innerHTML = '🤩<br><span class="robot-label">대단해요! 비밀 문 열림!</span>';
        playSound('success');
        document.getElementById('btn-next-3').classList.remove('hide');
    }
};

// ── Step 4 : Scroll ───────────────────────────────────────────
function initScrollArea() {
    document.getElementById('btn-next-4').classList.add('hide');
    const container = document.getElementById('game-scroll');
    const content = container.querySelector('.scroll-content');
    
    // Scroll back to top
    container.scrollTop = 0;

    if (isGameMode) {
        content.innerHTML = '';
        const numItems = 30; // 3배 스크롤
        const realIndex = Math.floor(Math.random() * 20) + 5; 
        for(let i=0; i<numItems; i++) {
            const item = document.createElement('div');
            item.className = 'scroll-item scroll-mid'; // 폰트와 상자 모양을 전부 같게
            item.style.marginTop = '20px';
            
            if (i === realIndex) {
                item.id = 'key-target';
                item.innerHTML = '🔑 황금 열쇠 클릭하세요.';
                item.onclick = findKey;
            } else {
                const fakes = ['🪐 가짜 열쇠 클릭하세요.', '☄️ 우주 먼지 클릭하세요.', '👾 소행성 좀 클릭하세요.', '🌙 외계인 집 클릭하세요.', '🗝️ 고장난 문 클릭하세요.', '✨ 은하수 별 클릭하세요.'];
                item.innerHTML = fakes[Math.floor(Math.random() * fakes.length)];
                item.onclick = function() {
                    playSound('wrong');
                    this.innerHTML = '💥 꽝!! 넘어갈 수 없어요!';
                    this.style.pointerEvents = 'none';
                };
            }
            content.appendChild(item);
        }
    }
}

window.findKey = function() {
    const keyEl = document.getElementById('key-target');
    keyEl.textContent = '✨ 짠! 진짜 황금 열쇠 획득! ✨';
    keyEl.style.cursor = 'default';
    keyEl.style.animation = 'none';
    keyEl.style.transform = 'scale(1.1)';
    keyEl.style.border = '2px solid #0aff99';
    keyEl.style.background = 'rgba(10,255,153,0.2)';
    playSound('success');
    document.getElementById('btn-next-4').classList.remove('hide');
};

// ── Step 5 & 6 : Drag and Drop ───────────────────────────────
let obsInterval = null;

function initDragAndDrop(dragId, dropId, btnId, methodType) {
    const dropZone = document.getElementById(dropId);
    const btn = document.getElementById(btnId);
    const area = document.getElementById(`game-drag-${methodType}`);
    
    btn.classList.add('hide');
    
    if (obsInterval) {
        clearInterval(obsInterval);
        document.querySelectorAll('.obstacle').forEach(e => e.remove());
    }

    // Reset drop zone UI
    dropZone.classList.remove('hovered', 'success');
    const icon = dropId === 'basket-1' ? '🛒' : '🏠';
    const label = dropId === 'basket-1' ? '바구니' : '집';
    dropZone.innerHTML = `
        <span class="drop-zone-icon">${icon}</span>
        <span class="drop-zone-label">${label}</span>
    `;

    // Clone item to clear old event listeners
    const oldItem = document.getElementById(dragId);
    oldItem.style.display = 'block';
    oldItem.style.left = (dragId === 'apple-1') ? '40px' : '40px';
    oldItem.style.top = (dragId === 'apple-1') ? '40px' : '150px';

    const item = oldItem.cloneNode(true);
    oldItem.replaceWith(item);

    let dragging = false;
    let ox = 0, oy = 0, iLeft = 0, iTop = 0;

    // --- GAME MODE: ADD OBSTACLES ---
    let obstacles = [];
    if (isGameMode) {
        // Simple Walls
        const wall = document.createElement('div');
        wall.className = 'wall';
        wall.style.position = 'absolute';
        wall.style.width = '20px';
        wall.style.height = '120px';
        wall.style.background = 'rgba(0, 255, 255, 0.4)';
        wall.style.left = '200px';
        wall.style.top = methodType === 1 ? '20px' : '150px';
        wall.style.borderRadius = '10px';
        wall.style.border = '2px solid cyan';
        area.appendChild(wall);

        let wallY = methodType === 1 ? 20 : 150;
        obstacles.push({
            el: wall,
            x: 200,
            y: wallY,
            dirY: 1,
            speed: 2 + Math.random() * 1.5,
            minY: 10,
            maxY: 180
        });

        const count = methodType === 1 ? 1 : 2;
        for (let i = 0; i < count; i++) {
            const obs = document.createElement('div');
            obs.className = 'obstacle';
            obs.innerHTML = methodType === 1 ? '☄️' : '🛸';
            obs.style.width = '60px';
            obs.style.height = '60px';
            area.appendChild(obs);
            obstacles.push({
                el: obs,
                x: 280 + i * 130,
                y: 50 + i * 100,
                dirY: i % 2 === 0 ? 1 : -1,
                speed: 4 + Math.random() * 3,
                minY: 20,
                maxY: 260
            });
        }
        
        obsInterval = setInterval(() => {
            obstacles.forEach(o => {
                o.y += o.speed * o.dirY;
                if (o.y < o.minY || o.y > o.maxY) o.dirY *= -1;
                o.el.style.left = o.x + 'px';
                o.el.style.top = o.y + 'px';
                
                // Collision check if dragging
                if (dragging) {
                    const r1 = item.getBoundingClientRect();
                    const r2 = o.el.getBoundingClientRect();
                    // Shrink hitbox slightly to be forgiving
                    const hit = !(r1.right - 10 < r2.left + 10 || 
                                r1.left + 10 > r2.right - 10 || 
                                r1.bottom - 10 < r2.top + 10 || 
                                r1.top + 10 > r2.bottom - 10);
                    if (hit) {
                        handleDragFail();
                    }

                    const wallEl = area.querySelector('.wall');
                    if (wallEl) {
                        const wr = wallEl.getBoundingClientRect();
                        const wallHit = !(r1.right - 10 < wr.left || 
                                        r1.left + 10 > wr.right || 
                                        r1.bottom - 10 < wr.top || 
                                        r1.top + 10 > wr.bottom);
                        if (wallHit) {
                            handleDragFail();
                        }
                    }
                }
            });
        }, 30);
    }

    function handleDragFail() {
        if (!dragging) return;
        dragging = false;
        if (item.hasPointerCapture(item.tempPointerId)) {
            item.releasePointerCapture(item.tempPointerId);
        }
        item.classList.add('hit');
        playSound('hit');
        dropZone.classList.remove('hovered');
        
        // Reset to start
        setTimeout(() => {
            item.style.transition = 'left 0.4s, top 0.4s';
            item.style.left = (dragId === 'apple-1') ? '40px' : '40px';
            item.style.top  = (dragId === 'apple-1') ? '40px' : '150px';
            setTimeout(() => { 
                item.style.transition = ''; 
                item.classList.remove('hit');
            }, 400);
        }, 50);
    }

    item.addEventListener('pointerdown', e => {
        dragging = true;
        ox = e.clientX;
        oy = e.clientY;
        iLeft = parseFloat(item.style.left) || 40;
        iTop = parseFloat(item.style.top) || 40;
        item.tempPointerId = e.pointerId; // store for manual release
        item.setPointerCapture(e.pointerId);
        item.style.zIndex = 20;
        playSound('tap');
    });

    item.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - ox;
        const dy = e.clientY - oy;
        item.style.left = (iLeft + dx) + 'px';
        item.style.top = (iTop + dy) + 'px';

        const r1 = item.getBoundingClientRect();
        const r2 = dropZone.getBoundingClientRect();
        const overlap = !(r1.right < r2.left || r1.left > r2.right ||
            r1.bottom < r2.top || r1.top > r2.bottom);
        dropZone.classList.toggle('hovered', overlap);
    });

    item.addEventListener('pointerup', e => {
        if (!dragging) return;
        dragging = false;
        item.releasePointerCapture(e.pointerId);

        if (dropZone.classList.contains('hovered')) {
            dropZone.classList.remove('hovered');
            dropZone.classList.add('success');
            // Clean legible victory text
            dropZone.innerHTML = `
                <div class="drop-zone-success-text">
                    🎉<br>도착!
                </div>
            `;
            item.style.opacity = '0';
            item.style.pointerEvents = 'none';
            playSound('drop');
            if (obsInterval) clearInterval(obsInterval);
            btn.classList.remove('hide');
        } else {
            handleDragFail();
        }
        item.style.zIndex = 10;
    });

    item.addEventListener('pointercancel', () => handleDragFail());
}

// ── Finish Screen ─────────────────────────────────────────────
function initFinish() {
    stopGameTimer();
    fireConfetti();
    playSound('fanfare');

    if (isGameMode) {
        document.getElementById('game-mode-result').classList.remove('hide');
        document.getElementById('final-time-display').textContent = formatTime(gameTimerMS);

        let rank = '';
        const s = gameTimerMS / 1000;
        if (s <= 35) rank = '⚡ 빛의 속도! 눈에 보이지 않아요!';
        else if (s <= 60) rank = '🥇 환상적인 스피드! 대단해요!';
        else rank = '🎖️ 멋지게 완주했어요! 수고했어요!';
        document.getElementById('rank-message').textContent = rank;
    }
}

// ── Survey ────────────────────────────────────────────────────
window.finishSurvey = function(method) {
    document.getElementById('survey-box').classList.add('hide');
    const result = document.getElementById('survey-result');
    result.classList.remove('hide');
    document.getElementById('survey-msg').innerHTML =
        `👏 선택 완료!<br><strong>[${method}]</strong> 방식으로<br>터치패드를 자유롭게 써봐요! 🚀`;
    playSound('success');
};

// ── Confetti ─────────────────────────────────────────────────
function fireConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#00d4ff', '#7b2ff7', '#0aff99', '#ff6bcb', '#ffd700', '#ff8c00'];
    const pieces = Array.from({ length: 180 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,
        r: Math.random() * 7 + 2,
        d: Math.random() * 180 + 10,
        color: colors[Math.floor(Math.random() * colors.length)],
        tilt: Math.random() * 10 - 10,
        tia: (Math.random() * 0.07) + 0.04,
        ta: 0,
    }));

    let angle = 0;
    let id;
    (function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        angle += 0.01;
        pieces.forEach(p => {
            p.ta += p.tia;
            p.y += (Math.cos(angle + p.d) + 1 + p.r / 2) / 2;
            p.x += Math.sin(angle) * 0.8;
            p.tilt = Math.sin(p.ta) * 15;
            if (p.y > canvas.height) { p.x = Math.random() * canvas.width; p.y = -20; }

            ctx.beginPath();
            ctx.lineWidth = p.r;
            ctx.strokeStyle = p.color;
            ctx.moveTo(p.x + p.tilt + p.r, p.y);
            ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r);
            ctx.stroke();
        });
        id = requestAnimationFrame(draw);
    })();

    setTimeout(() => {
        cancelAnimationFrame(id);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }, 5500);
}

// ── Boot ─────────────────────────────────────────────────────
showStep(0);
updateProgress();
