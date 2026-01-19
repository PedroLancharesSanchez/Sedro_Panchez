const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const livesElement = document.getElementById('lives');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScoreElement = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');



const musicVolumeSlider = document.getElementById('music-volume');
const sfxVolumeSlider = document.getElementById('sfx-volume');

class AudioController {
    constructor() {
        this.music = new Audio('music.mp3');
        this.music.loop = true;
        this.musicVolume = 0.5;
        this.music.volume = this.musicVolume;

        this.sfxVolume = 0.5;

        // Preload sounds
        this.coin = new Audio('coin.mp3');
        this.hit = new Audio('hit.mp3');
        this.life = new Audio('life.mp3');
        this.gameover = new Audio('gameover.mp3');
    }

    playSFX(audioElement) {
        const clone = audioElement.cloneNode();
        clone.volume = this.sfxVolume;
        clone.play().catch(e => console.log("Audio play failed", e));
    }

    playCoin() {
        this.playSFX(this.coin);
    }

    playHit() {
        this.playSFX(this.hit);
    }

    playLife() {
        this.playSFX(this.life);
    }

    playGameOver() {
        this.playSFX(this.gameover);
    }

    startMusic() {
        this.music.play().catch(e => console.log("Music play failed", e));
    }

    stopMusic() {
        this.music.pause();
        this.music.currentTime = 0;
    }

    setMusicVolume(vol) {
        this.musicVolume = vol;
        this.music.volume = vol;
    }

    setSFXVolume(vol) {
        this.sfxVolume = vol;
    }
}

const audio = new AudioController();

// Volume Control Events
musicVolumeSlider.addEventListener('input', (e) => {
    audio.setMusicVolume(e.target.value);
});

sfxVolumeSlider.addEventListener('input', (e) => {
    audio.setSFXVolume(e.target.value);
});

// Game State
let isGameOver = false;
let score = 0;
let lives = 3;
let lastTime = 0;
let gameTime = 0;

// Assets
const playerImg = new Image();
playerImg.src = 'imagen2.png';
const hazardImg = new Image();
hazardImg.src = 'imagen1.png';
const moneyImg = new Image();
moneyImg.src = 'money.png';
const lifeImg = new Image();
lifeImg.src = 'life.png';

// Player
const player = {
    x: canvas.width / 2,
    y: canvas.height - 100,
    width: 64,
    height: 64,
    speed: 400, // pixels per second
    dx: 0,
    rotation: 0,
    targetRotation: 0
};

// Input
const keys = {
    ArrowRight: false,
    ArrowLeft: false
};

// Objects (Hazards, Money, Lives)
let objects = [];
let spawnTimer = 0;

// Difficulty Configuration
const BASE_SPAWN_Rate = 0.8; // seconds
const MIN_SPAWN_RATE = 0.2;
const BASE_HAZARD_PROBABILITY = 0.4;
const MAX_HAZARD_PROBABILITY = 0.8;
const BASE_SPEED = 200;
const MAX_SPEED = 600;

class GameObject {
    constructor(type) {
        this.type = type; // 'hazard', 'money', 'life'
        this.width = 40;
        this.height = 40;
        this.x = Math.random() * (canvas.width - this.width);
        this.y = -this.height;
        this.speed = BASE_SPEED + Math.random() * 100;
        this.markedForDeletion = false;

        // Difficulty scaling for hazards
        if (type === 'hazard') {
            const timeFactor = Math.min(gameTime / 60, 1); // 0 to 1 over 60 seconds
            this.width = 40 + (Math.random() * 40 * timeFactor); // Size increases with time
            this.height = this.width; // Keep aspect ratio roughly square
            this.speed += (timeFactor * 200); // Faster over time
        }
    }

    update(dt) {
        this.y += this.speed * dt;

        if (this.y > canvas.height) {
            this.markedForDeletion = true;
        }
    }

    draw() {
        let img;
        if (this.type === 'hazard') img = hazardImg;
        else if (this.type === 'money') img = moneyImg;
        else if (this.type === 'life') img = lifeImg;

        if (img && img.complete) {
            ctx.drawImage(img, this.x, this.y, this.width, this.height);
        } else {
            // Fallback if image not loaded
            ctx.fillStyle = this.type === 'hazard' ? 'black' : (this.type === 'money' ? 'green' : 'red');
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

function handleInput(e, isKeyDown) {
    if (e.key === 'ArrowRight' || e.key === 'd') keys.ArrowRight = isKeyDown;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.ArrowLeft = isKeyDown;
}

window.addEventListener('keydown', (e) => handleInput(e, true));
window.addEventListener('keyup', (e) => handleInput(e, false));

restartBtn.addEventListener('click', resetGame);

function resetGame() {
    isGameOver = false;
    score = 0;
    lives = 3;
    gameTime = 0;
    objects = [];
    player.x = canvas.width / 2 - player.width / 2;
    gameOverScreen.classList.add('hidden');
    updateUI();
    updateUI();
    lastTime = performance.now();
    audio.startMusic();
    requestAnimationFrame(gameLoop);
}

function spawnObjects(dt) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        const timeFactor = Math.min(gameTime / 60, 1);

        let spawnRate = BASE_SPAWN_Rate - (timeFactor * (BASE_SPAWN_Rate - MIN_SPAWN_RATE));
        spawnTimer = spawnRate;

        // Determine object type
        const rand = Math.random();
        const hazardProb = BASE_HAZARD_PROBABILITY + (timeFactor * (MAX_HAZARD_PROBABILITY - BASE_HAZARD_PROBABILITY));

        if (rand < hazardProb) {
            objects.push(new GameObject('hazard'));
        } else if (rand < hazardProb + 0.05) { // 5% chance for life (adjusted slightly)
            // make life rarer if needed, or constant
            // Let's make life rare: 2% + small chance
            objects.push(new GameObject('life'));
        } else {
            objects.push(new GameObject('money'));
        }
    }
}

function checkCollisions() {
    objects.forEach(obj => {
        if (!obj.markedForDeletion) {
            // Simple AABB collision
            if (
                player.x < obj.x + obj.width &&
                player.x + player.width > obj.x &&
                player.y < obj.y + obj.height &&
                player.y + player.height > obj.y
            ) {
                obj.markedForDeletion = true;
                if (obj.type === 'money') {
                    score += 100;
                    audio.playCoin();
                } else if (obj.type === 'life') {
                    lives++;
                    audio.playLife();
                } else if (obj.type === 'hazard') {
                    lives--;
                    audio.playHit();
                    player.targetRotation += 720 * (Math.PI / 180); // 2 spins in radians
                    if (lives <= 0) {
                        endGame();
                    }
                }
                updateUI();
            }
        }
    });
}

function updateUI() {
    scoreElement.textContent = `Dinero: $${score}`;
    livesElement.textContent = `Vidas: ${lives}`;
}

function endGame() {
    isGameOver = true;
    audio.stopMusic();
    audio.playGameOver();
    finalScoreElement.textContent = `$${score}`;
    gameOverScreen.classList.remove('hidden');
}

function gameLoop(timestamp) {
    if (isGameOver) return;

    let dt = (timestamp - lastTime) / 1000;
    if (isNaN(dt)) dt = 0;
    lastTime = timestamp;
    gameTime += dt;

    // Player Movement
    if (keys.ArrowRight) {
        player.x += player.speed * dt;
    }
    if (keys.ArrowLeft) {
        player.x -= player.speed * dt;
    }

    // Boundaries
    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;

    // Update Rotation
    if (player.rotation < player.targetRotation) {
        player.rotation += 10 * dt * Math.PI; // Spin speed
        if (player.rotation > player.targetRotation) player.rotation = player.targetRotation;
    }

    // Update Objects
    spawnObjects(dt);
    objects.forEach(obj => obj.update(dt));
    objects = objects.filter(obj => !obj.markedForDeletion);

    // Collisions
    checkCollisions();

    // Draw
    draw();

    requestAnimationFrame(gameLoop);
}

function draw() {
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Player
    if (playerImg.complete) {
        ctx.save();
        ctx.translate(player.x + player.width / 2, player.y + player.height / 2);
        ctx.rotate(player.rotation);
        ctx.drawImage(playerImg, -player.width / 2, -player.height / 2, player.width, player.height);
        ctx.restore();
    } else {
        ctx.fillStyle = 'blue';
        ctx.fillRect(player.x, player.y, player.width, player.height);
    }

    // Objects
    objects.forEach(obj => obj.draw());
}

// Start
updateUI();
requestAnimationFrame(gameLoop);
