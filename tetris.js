document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('tetris');
    if (!canvas) {
        console.error("Tetris canvas element not found.");
        return;
    }
    const ctx = canvas.getContext('2d');
    ctx.scale(20, 20);

    const nextCanvas = document.getElementById('next');
    const nextCtx = nextCanvas ? nextCanvas.getContext('2d') : null;
    if (nextCtx) nextCtx.scale(20, 20);

    const startBtn = document.getElementById('startBtn');

    const gameMusic = document.getElementById('gameMusic');
    const clearSound = document.getElementById('clearSound');
    const roarSound = document.getElementById('roarSound');
    
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');
    const btnDown = document.getElementById('btn-down');
    const btnRotate = document.getElementById('btn-rotate');
    const btnPause = document.getElementById('btn-pause');

    const clearSoundQueue = [];
    let isClearSoundPlaying = false;

    const WIN_SCORE = 6000;

    let animationId = null;

    function playNextClearSound() {
        if (clearSoundQueue.length === 0 || isClearSoundPlaying) {
            return;
        }

        isClearSoundPlaying = true;
        clearSoundQueue.shift(); 

        if (clearSound) {
            clearSound.currentTime = 0;
            
            const onSoundEnd = () => {
                clearSound.removeEventListener('ended', onSoundEnd);
                isClearSoundPlaying = false;
                playNextClearSound(); 
            };
            
            clearSound.addEventListener('ended', onSoundEnd);
            
            clearSound.play().catch(error => {
                console.warn("Clear sound playback failed:", error);
                isClearSoundPlaying = false;
                playNextClearSound(); 
            });
        } else {
            isClearSoundPlaying = false;
            playNextClearSound();
        }
    }
    
    function safeAudioPlay(audioElement, errorMsg) {
        if (audioElement) {
            audioElement.currentTime = 0;
            audioElement.play().catch(error => {
                    console.warn(errorMsg);
            });
        }
    }

    const COLORS = [
        null,
        '#FF0D72', '#0DC2FF', '#0DFF72',
        '#F538FF', '#FF8E0D', '#FFE138', '#3877FF'
    ];

    const pieces = 'TJLOSZI';
    function createPiece(type) {
        if (type === 'T') return [[0, 1, 0], [1, 1, 1], [0, 0, 0]];
        if (type === 'O') return [[2, 2], [2, 2]];
        if (type === 'L') return [[0, 0, 3], [3, 3, 3], [0, 0, 0]];
        if (type === 'J') return [[4, 0, 0], [4, 4, 4], [0, 0, 0]];
        if (type === 'I') return [[0, 0, 0, 0], [5, 5, 5, 5], [0, 0, 0, 0], [0, 0, 0, 0]];
        if (type === 'S') return [[0, 6, 6], [6, 6, 0], [0, 0, 0]];
        if (type === 'Z') return [[7, 7, 0], [0, 7, 7], [0, 0, 0]];
        return [[0]];
    }

    function createMatrix(w, h) {
        const m = [];
        while (h--) m.push(new Array(w).fill(0));
        return m;
    }
    const arena = createMatrix(10, 20);

    const player = {
        pos: { x: 0, y: 0 },
        matrix: null,
        next: null,
        score: 0,
        level: 1,
        lines: 0
    };

    let dropCounter = 0;
    const baseDropInterval = 1000;
    let lastTime = 0;
    let paused = false;
    let started = false;
    let gameWon = false;
    
    let activeInterval = null;
    let initialTimeout = null;

    function drawMatrix(matrix, offset, context = ctx) {
        matrix.forEach((row, y) => {
            row.forEach((val, x) => {
                if (!val) return;
                context.fillStyle = COLORS[val];
                context.fillRect(x + offset.x, y + offset.y, 1, 1);
                context.strokeStyle = '#222';
                context.lineWidth = 0.05;
                context.strokeRect(x + offset.x, y + offset.y, 1, 1);
            });
        });
    }

    function draw() {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width / 20, canvas.height / 20);
        
        drawMatrix(arena, { x: 0, y: 0 });
        if (player.matrix) drawMatrix(player.matrix, player.pos);
    }

    function merge(arena, pl) {
        pl.matrix.forEach((row, y) => {
            row.forEach((val, x) => {
                if (val) arena[y + pl.pos.y][x + pl.pos.x] = val;
            });
        });
    }

    function collide(arena, pl) {
        const m = pl.matrix, o = pl.pos;
        for (let y = 0; y < m.length; y++) {
            for (let x = 0; x < m[y].length; x++) {
                if (m[y][x] &&
                    (!arena[y + o.y] || arena[y + o.y][x + o.x] !== 0)) {
                    return true;
                }
            }
        }
        return false;
    }

    function updateNextBackground() {
        if (!nextCanvas) return;
        
        nextCanvas.className = ''; 

        if (player.level > 1) {
            nextCanvas.classList.add(`next-level-${player.level}`); 
        }
    }

    function drawWinScreen() {
        draw(); 
        console.log("!!! Forced Final Draw of Win Screen.");

        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(0, 0, canvas.width / 20, canvas.height / 20);
        
        ctx.fillStyle = '#FFD700';
        ctx.font = 'bold 1.5px Arial, sans-serif'; 
        ctx.textAlign = 'center';
        ctx.fillText('MEOW WIN', 5, 3); 
        ctx.textAlign = 'left';

        setTimeout(() => {
            if (startBtn) startBtn.style.display = 'block';
        }, 10);
    }

    function arenaSweep() {
        let rowCount = 0;
        
        const previousLevel = player.level; 

        for (let y = arena.length - 1; y >= 0; y--) {
            if (arena[y].every(v => v > 0)) {
                arena.splice(y, 1);
                arena.unshift(new Array(arena[0].length).fill(0));
                
                clearSoundQueue.push(true); 

                rowCount++;
                y++;
            }
        }

        if (rowCount > 0) {
            playNextClearSound(); 
            
            const points = [0, 50, 100, 500, 1500];
            const lineScore = points[rowCount] * player.level;
            player.score += lineScore;
            player.lines += rowCount;
            
            if (player.score >= WIN_SCORE) {
                console.log(`!!! WINNING SCORE REACHED: ${player.score}. Setting gameWon state.`);
                player.score = WIN_SCORE; 
                gameWon = true;
                started = false; 
                
                if (animationId !== null) {
                    cancelAnimationFrame(animationId);
                    animationId = null;
                    console.log("Animation frame canceled upon win.");
                }

                drawWinScreen(); 
                
                if (gameMusic) {
                    gameMusic.pause();
                    gameMusic.currentTime = 0;
                }
                
                return;
            } else {
                    console.log(`Score updated: ${player.score}`);
            }
            
            player.level = Math.floor(player.lines / 4) + 1;
            
            if (player.level > previousLevel) {
                safeAudioPlay(roarSound, "Level up sound failed to play:");
                updateNextBackground(); 
            }
            
            updateScore();
        }
    }

    function playerMove(dir) {
        if (gameWon) return; 
        player.pos.x += dir;
        if (collide(arena, player)) {
            player.pos.x -= dir;
        }
    }

    function playerDrop() {
        if (gameWon) return; 

        player.pos.y++;
        if (collide(arena, player)) {
            player.pos.y--;
            merge(arena, player);
            arenaSweep();
            
            if (!gameWon) { 
                    playerReset();
            } else {
                    console.log("Game is won, skipping playerReset.");
            }
        }
        dropCounter = 0;
    }

    function rotated(matrix, dir) {
        if (gameWon) return player.matrix; 
        const m = matrix.map(r => r.slice());
        
        for (let y = 0; y < m.length; y++) {
            for (let x = 0; x < y; x++) {
                [m[x][y], m[y][x]] = [m[y][x], m[x][y]]; 
            }
        }
        
        if (dir > 0) m.forEach(row => row.reverse());
        else m.reverse();
        return m;
    }

    function playerRotate(dir) {
        if (gameWon) return; 
        if (player.matrix.length === 2 && player.matrix[0][0] === 2) return;
        const origMatrix = player.matrix;
        const origPosX = player.pos.x;
        player.matrix = rotated(origMatrix, dir);

        let offset = 1;
        while (collide(arena, player)) {
            player.pos.x += offset;
            offset = -(offset + (offset > 0 ? 1 : -1));

            if (Math.abs(offset) > player.matrix[0].length * 2) {
                player.matrix = origMatrix;
                player.pos.x = origPosX;
                return;
            }
        }
    }

    function handlePauseToggle() {
        if (!started || gameWon) return;
        paused = !paused;
        if (gameMusic) {
            if (paused) gameMusic.pause();
            else safeAudioPlay(gameMusic, "Music failed to resume:");
        }
    }

    function drawNext() {
        if (!nextCtx) return;
        nextCtx.clearRect(0, 0, nextCanvas.width / 20, nextCanvas.height / 20); 
        if (!player.next) return;

        const m = player.next;
        const cols = nextCanvas.width / 20;
        const rows = nextCanvas.height / 20;
        const w = m[0].length, h = m.length;
        const offsetX = Math.floor((cols - w) / 2);
        
        const shiftDown = 1; 
        const offsetY = Math.floor((rows - h) / 2) + shiftDown; 

        drawMatrix(m, { x: offsetX, y: offsetY }, nextCtx);
    }

    function playerReset() {
        if (!player.matrix) {
            player.matrix = createPiece(pieces[Math.random() * pieces.length | 0]);
            player.next = createPiece(pieces[Math.random() * pieces.length | 0]);
        } else {
            player.matrix = player.next;
            player.next = createPiece(pieces[Math.random() * pieces.length | 0]);
        }

        const matrixWidth = player.matrix[0].length;
        player.pos.y = 0;
        player.pos.x = ((arena[0].length / 2) | 0) - ((matrixWidth / 2) | 0);

        if (collide(arena, player)) {
            arena.forEach(row => row.fill(0));
            started = false;
            paused = false;

            if (animationId !== null) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }

            if (startBtn) startBtn.style.display = 'block';
            if (gameMusic) {
                gameMusic.pause();
                gameMusic.currentTime = 0;
            }
            safeAudioPlay(roarSound, "Game over sound failed to play:");
            
            return;
        }
        drawNext();
    }

    function updateScore() {
        const scoreEl = document.getElementById('score');
        const levelEl = document.getElementById('level');
        const linesEl = document.getElementById('lines');

        if (scoreEl) scoreEl.innerText = player.score;
        if (levelEl) levelEl.innerText = player.level;
        if (linesEl) linesEl.innerText = player.lines;
    }

    function update(time = 0) {
        
        if (gameWon) {
            return; 
        }
        
        if (!started) {
            draw();
            animationId = requestAnimationFrame(update);
            return;
        }
        
        if (paused) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, canvas.width / 20, canvas.height / 20);
            ctx.fillStyle = '#fff';
            ctx.font = '1px Inter';
            ctx.textAlign = 'center';
            ctx.fillText('Taking a Cat Nap', 5, 10);
            ctx.textAlign = 'left';
            animationId = requestAnimationFrame(update);
            return;
        }

        const delta = time - lastTime;
        lastTime = time;
        dropCounter += delta;

        const dropInterval = baseDropInterval / (player.level);
        if (dropCounter > dropInterval) {
            playerDrop();
        }
        
        if (gameWon) {
            return;
        }

        draw();
        animationId = requestAnimationFrame(update); 
    }

    document.addEventListener('keydown', e => {
        const tetrisKeys = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyQ', 'KeyW', 'Space'];
        if (tetrisKeys.includes(e.code)) {
            e.preventDefault();
        }

        if (!started || gameWon) return; 

        switch (e.code) {
            case 'ArrowLeft':
                if (!paused) playerMove(-1);
                break;
            case 'ArrowRight':
                if (!paused) playerMove(1);
                break;
            case 'ArrowDown':
                if (!paused) playerDrop();
                break;
            case 'KeyQ':
                if (!paused) playerRotate(-1);
                break;
            case 'KeyW':
                if (!paused) playerRotate(1);
                break;
            case 'Space':
                handlePauseToggle(); 
                break;
        }
    });

    function handlePressStart(actionFunction) {
        if (!started || paused || gameWon) return;
        
        handlePressEnd();
        
        actionFunction();

        initialTimeout = setTimeout(() => {
            activeInterval = setInterval(actionFunction, 100); 
        }, 150); 
    }

    function handlePressEnd() {
        if (initialTimeout) {
            clearTimeout(initialTimeout);
            initialTimeout = null;
        }
        if (activeInterval) {
            clearInterval(activeInterval);
            activeInterval = null;
        }
    }

    function setupContinuousControl(button, actionFunction) {
        if (!button) return;

        ['mousedown', 'touchstart'].forEach(event => {
            button.addEventListener(event, (e) => {
                e.preventDefault();
                handlePressStart(actionFunction);
            });
        });

        ['mouseup', 'mouseleave', 'touchend', 'touchcancel'].forEach(event => {
            button.addEventListener(event, (e) => {
                handlePressEnd();
            });
        });
        
        document.addEventListener('blur', handlePressEnd);
    }
    
    function setupTapControl(button, actionFunction) {
        if (!button) return;
        button.addEventListener('touchstart', (e) => {
            e.preventDefault(); 
            if (!paused && !gameWon) actionFunction();
        });
        button.addEventListener('click', (e) => {
            e.preventDefault();
            if (!paused && !gameWon) actionFunction();
        });
    }

    setupContinuousControl(btnLeft, () => playerMove(-1));
    setupContinuousControl(btnRight, () => playerMove(1));
    setupContinuousControl(btnDown, playerDrop);
    
    setupTapControl(btnRotate, () => playerRotate(1));
    
    if (btnPause) {
        btnPause.addEventListener('touchstart', (e) => {
            e.preventDefault(); 
            if (!gameWon) handlePauseToggle();
        });
        btnPause.addEventListener('click', (e) => {
            e.preventDefault(); 
            if (!gameWon) handlePauseToggle();
        });
    }

    if (startBtn) {
        startBtn.addEventListener('click', () => {
            startBtn.style.display = 'none';
            arena.forEach(row => row.fill(0));
            player.matrix = null;
            player.next = null;
            
            player.score = 0;
            player.level = 1;
            player.lines = 0;
            
            paused = false;
            started = true;
            gameWon = false;
            
            // PRIMES AUDIO ELEMENTS FOR MOBILE PLAYBACK
            if (clearSound) {
                clearSound.load(); 
                clearSound.muted = true;
                clearSound.play().then(() => {
                    clearSound.pause();
                    clearSound.muted = false;
                    clearSound.currentTime = 0;
                }).catch(e => console.log("Clear sound priming failed:", e));
            }
            if (roarSound) {
                roarSound.load(); 
            }

            updateNextBackground(); 
            safeAudioPlay(gameMusic, "Autoplay Error: Music could not start.");

            updateScore();
            playerReset();
            lastTime = 0;
            dropCounter = 0;
            draw();
            
            if (animationId !== null) {
                cancelAnimationFrame(animationId);
            }
            animationId = requestAnimationFrame(update);
        });
    }

    update();
});