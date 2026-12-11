import React, { useEffect, useRef } from 'react';
import { generateQuizQuestion } from '../data/radicals';
import { GameState, PlayerProfile, QuizQuestion, Radical } from '../types/game';
import { soundFX } from '../utils/sound';
import { pickAdaptiveRadical } from '../utils/storage';

export const GAME_WIDTH = 360;
export const GAME_HEIGHT = 600;
export const GROUND_HEIGHT = 84;
export const PLAYFIELD_HEIGHT = GAME_HEIGHT - GROUND_HEIGHT;

interface PipeObstacle {
  id: number;
  x: number;
  width: number;
  gapY: number;
  gapHeight: number;
  radical: Radical;
  question: QuizQuestion;
  quizTriggered: boolean;
  unlocked: boolean;
  failedGate: boolean;
  scored: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface QuizResolutionSignal {
  pipeId: number;
  correct: boolean;
  pointsDelta: number;
  nonce: number;
}

interface FlappyCanvasProps {
  gameState: GameState;
  profile: PlayerProfile | null;
  runKey: number;
  quizResolution: QuizResolutionSignal | null;
  onTriggerQuiz: (pipeId: number, question: QuizQuestion) => void;
  onPipeCleared: (points: number, radicalId: number) => void;
  onHeartChange: (hearts: number) => void;
  onGameOver: (finalPipesCleared: number) => void;
}

const BIRD_SPRITE_BASE = [
  '.....BBBBBB.....',
  '...BBYYYYWWBB...',
  '..BYYYYYYWWKWBB.',
  '.BYYYYYYYWWKWWB.',
  'BWWWWBYYYYWWWWB.',
  'BWWWWWBYYBBRRRRR',
  'BWWWWWBYYBRDDDDD',
  '.BBBBBOOYBBRRRR.',
  '..BBOOOOOOBBBB..',
  '...BBBBBBBB.....',
];

const SPRITE_COLORS: Record<string, string> = {
  B: '#3B2322',
  Y: '#FCE31D',
  O: '#F59E0B',
  W: '#FFFFFF',
  K: '#241514',
  R: '#F05A24',
  D: '#C83E14',
};

export const FlappyCanvas: React.FC<FlappyCanvasProps> = ({
  gameState,
  profile,
  runKey,
  quizResolution,
  onTriggerQuiz,
  onPipeCleared,
  onHeartChange,
  onGameOver,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const gameStateRef = useRef(gameState);
  const profileRef = useRef(profile);
  const callbacksRef = useRef({
    onTriggerQuiz,
    onPipeCleared,
    onHeartChange,
    onGameOver,
  });

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    callbacksRef.current = {
      onTriggerQuiz,
      onPipeCleared,
      onHeartChange,
      onGameOver,
    };
  }, [onTriggerQuiz, onPipeCleared, onHeartChange, onGameOver]);

  const worldRef = useRef({
    birdX: 92,
    birdY: 235,
    birdVy: 0,
    birdAngle: 0,
    wingTimer: 0,
    invulnTimer: 0,
    hearts: 3,
    pipesCleared: 0,
    groundOffset: 0,
    cloudOffset: 0,
    cityOffset: 0,
    nextPipeId: 1,
    pipes: [] as PipeObstacle[],
    particles: [] as Particle[],
    floatingTexts: [] as FloatingText[],
    recentRadicalIds: [] as number[],
    shakeTimer: 0,
    idleTime: 0,
  });

  const spawnParticles = (x: number, y: number, color: string, count = 10) => {
    const world = worldRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 60 + Math.random() * 140;
      world.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: Math.random() > 0.4 ? 5 : 3,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  };

  const spawnFloatingText = (x: number, y: number, text: string, color: string) => {
    worldRef.current.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  };

  const createPipe = (x: number, pipesClearedSoFar: number): PipeObstacle => {
    const world = worldRef.current;
    const baseGap = 158;
    const minGap = 138;
    const gapHeight = Math.max(minGap, baseGap - Math.floor(pipesClearedSoFar / 4) * 3);

    const minCenter = 108 + gapHeight / 2;
    const maxCenter = PLAYFIELD_HEIGHT - 108 - gapHeight / 2;
    const gapY = minCenter + Math.random() * Math.max(20, maxCenter - minCenter);

    const radical = pickAdaptiveRadical(profileRef.current, world.recentRadicalIds);
    world.recentRadicalIds.push(radical.id);
    if (world.recentRadicalIds.length > 10) {
      world.recentRadicalIds.shift();
    }

    const question = generateQuizQuestion(radical);
    const id = world.nextPipeId++;

    return {
      id,
      x,
      width: 62,
      gapY,
      gapHeight,
      radical,
      question,
      quizTriggered: false,
      unlocked: false,
      failedGate: false,
      scored: false,
    };
  };

  // Reset world strictly with 3 hearts whenever runKey changes
  useEffect(() => {
    const world = worldRef.current;
    world.birdX = 92;
    world.birdY = 235;
    world.birdVy = 0;
    world.birdAngle = 0;
    world.wingTimer = 0;
    world.invulnTimer = 0;
    world.hearts = 3;
    world.pipesCleared = 0;
    world.nextPipeId = 1;
    world.particles = [];
    world.floatingTexts = [];
    world.recentRadicalIds = [];
    world.shakeTimer = 0;
    world.pipes = [createPipe(GAME_WIDTH + 90, 0), createPipe(GAME_WIDTH + 90 + 252, 0)];
    callbacksRef.current.onHeartChange(3);
  }, [runKey]);

  // Handle quiz answer resolution
  useEffect(() => {
    if (!quizResolution) return;
    const world = worldRef.current;
    const pipe = world.pipes.find((p) => p.id === quizResolution.pipeId);
    if (!pipe) return;

    if (quizResolution.correct) {
      pipe.unlocked = true;
      pipe.failedGate = false;
      world.birdVy = -190;
      world.invulnTimer = Math.max(world.invulnTimer, 1.0);
      spawnParticles(pipe.x + pipe.width / 2, pipe.gapY, '#10B981', 14);
      spawnParticles(pipe.x + pipe.width / 2, pipe.gapY, '#FDE047', 8);
      spawnFloatingText(
        world.birdX + 12,
        world.birdY - 26,
        `+${quizResolution.pointsDelta} MỞ CỔNG!`,
        '#FDE047'
      );
    } else {
      pipe.unlocked = true;
      pipe.failedGate = true;
      world.shakeTimer = 0.28;
      spawnParticles(pipe.x + pipe.width / 2, pipe.gapY, '#EF4444', 12);

      world.hearts = Math.max(0, world.hearts - 1);
      callbacksRef.current.onHeartChange(world.hearts);

      if (world.hearts <= 0) {
        soundFX.playHit();
        callbacksRef.current.onGameOver(world.pipesCleared);
        return;
      }

      world.birdVy = -180;
      world.invulnTimer = 1.4;
      spawnFloatingText(world.birdX + 10, world.birdY - 24, '-1 TIM!', '#FCA5A5');
    }
  }, [quizResolution]);

  const doFlap = () => {
    if (gameStateRef.current !== 'PLAYING') return;
    const world = worldRef.current;
    world.birdVy = -345;
    world.wingTimer = 0.18;
    soundFX.playFlap();
    spawnParticles(world.birdX - 10, world.birdY + 6, '#FFFDF2', 4);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (
          document.activeElement instanceof HTMLInputElement ||
          document.activeElement instanceof HTMLTextAreaElement
        ) {
          return;
        }
        if (gameStateRef.current === 'PLAYING') {
          e.preventDefault();
          doFlap();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const triggerDamage = (reason: 'pipe' | 'ground') => {
      const world = worldRef.current;
      world.shakeTimer = 0.25;
      soundFX.playHit();

      world.hearts = Math.max(0, world.hearts - 1);
      callbacksRef.current.onHeartChange(world.hearts);

      if (world.hearts <= 0) {
        callbacksRef.current.onGameOver(world.pipesCleared);
        return;
      }

      world.invulnTimer = 1.4;
      if (reason === 'ground') {
        world.birdY = PLAYFIELD_HEIGHT - 22;
        world.birdVy = -350;
      } else {
        world.birdVy = -220;
      }
      spawnParticles(world.birdX, world.birdY, '#FCA5A5', 10);
      spawnFloatingText(world.birdX, world.birdY - 26, '-1 TIM', '#FCA5A5');
    };

    const drawPixelBird = (x: number, y: number, angle: number, wingOffset: number, blink: boolean) => {
      if (blink) return;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(angle);

      const scale = 2.5;
      const spriteW = 16 * scale;
      const spriteH = 10 * scale;
      const startX = -spriteW / 2;
      const startY = -spriteH / 2;

      for (let row = 0; row < BIRD_SPRITE_BASE.length; row++) {
        const line = BIRD_SPRITE_BASE[row];
        for (let col = 0; col < line.length; col++) {
          const ch = line[col];
          if (ch === '.') continue;
          ctx.fillStyle = SPRITE_COLORS[ch];
          let drawY = startY + row * scale;
          if (col >= 1 && col <= 6 && row >= 4 && row <= 6) {
            drawY += wingOffset;
          }
          ctx.fillRect(Math.floor(startX + col * scale), Math.floor(drawY), Math.ceil(scale), Math.ceil(scale));
        }
      }
      ctx.restore();
    };

    const drawBackground = () => {
      const world = worldRef.current;
      ctx.fillStyle = '#70C5CE';
      ctx.fillRect(0, 0, GAME_WIDTH, PLAYFIELD_HEIGHT);

      ctx.fillStyle = '#8AD9D8';
      ctx.fillRect(0, PLAYFIELD_HEIGHT - 170, GAME_WIDTH, 170);

      const cloudStep = 180;
      for (let i = -1; i < 4; i++) {
        const cx = ((i * cloudStep - world.cloudOffset) % (cloudStep * 4) + cloudStep * 4) % (cloudStep * 4) - 90;
        const cy = 90 + (i % 2) * 38;
        ctx.fillStyle = '#E8FCFA';
        ctx.fillRect(Math.floor(cx), cy, 68, 18);
        ctx.fillRect(Math.floor(cx + 10), cy - 10, 44, 12);
        ctx.fillRect(Math.floor(cx + 22), cy - 18, 22, 10);
      }

      const cityWidth = 240;
      for (let rep = 0; rep < 3; rep++) {
        const baseX = Math.floor(rep * cityWidth - (world.cityOffset % cityWidth));
        const buildings = [
          { x: 0, w: 34, h: 78 },
          { x: 32, w: 28, h: 108 },
          { x: 58, w: 38, h: 64 },
          { x: 94, w: 30, h: 96 },
          { x: 122, w: 42, h: 116 },
          { x: 162, w: 34, h: 72 },
          { x: 194, w: 46, h: 90 },
        ];
        for (const b of buildings) {
          ctx.fillStyle = '#7FD492';
          ctx.fillRect(baseX + b.x, PLAYFIELD_HEIGHT - 30 - b.h, b.w, b.h + 30);
          ctx.fillStyle = '#6AC27E';
          ctx.fillRect(baseX + b.x + b.w - 6, PLAYFIELD_HEIGHT - 30 - b.h, 6, b.h);
          ctx.fillStyle = '#A7EAC0';
          for (let wy = PLAYFIELD_HEIGHT - 22 - b.h; wy < PLAYFIELD_HEIGHT - 44; wy += 14) {
            ctx.fillRect(baseX + b.x + 6, wy, 5, 7);
            if (b.w > 32) {
              ctx.fillRect(baseX + b.x + 16, wy, 5, 7);
            }
          }
        }
      }

      const bushSpan = 60;
      for (let bx = -bushSpan; bx < GAME_WIDTH + bushSpan; bx += bushSpan) {
        const drawX = Math.floor(bx - (world.cityOffset * 1.4) % bushSpan);
        ctx.fillStyle = '#5BB957';
        ctx.fillRect(drawX, PLAYFIELD_HEIGHT - 26, 60, 26);
        ctx.fillRect(drawX + 8, PLAYFIELD_HEIGHT - 36, 44, 12);
        ctx.fillRect(drawX + 18, PLAYFIELD_HEIGHT - 42, 24, 8);
        ctx.fillStyle = '#73CE6B';
        ctx.fillRect(drawX + 12, PLAYFIELD_HEIGHT - 32, 16, 6);
      }
    };

    const drawPipe = (pipe: PipeObstacle) => {
      const px = Math.floor(pipe.x);
      const pw = pipe.width;
      const topHeight = Math.max(0, Math.floor(pipe.gapY - pipe.gapHeight / 2));
      const bottomY = Math.floor(pipe.gapY + pipe.gapHeight / 2);
      const bottomHeight = Math.max(0, PLAYFIELD_HEIGHT - bottomY);

      const drawColumn = (x: number, y: number, w: number, h: number, capAtBottom: boolean) => {
        if (h <= 0) return;
        ctx.fillStyle = '#73BF2E';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#9CE659';
        ctx.fillRect(x + 6, y, 8, h);
        ctx.fillRect(x + 17, y, 3, h);
        ctx.fillStyle = '#558C22';
        ctx.fillRect(x + w - 14, y, 14, h);
        ctx.strokeStyle = '#3B2322';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);

        const capH = 24;
        const capX = x - 4;
        const capW = w + 8;
        const capY = capAtBottom ? y + h - capH : y;
        ctx.fillStyle = '#73BF2E';
        ctx.fillRect(capX, capY, capW, capH);
        ctx.fillStyle = '#9CE659';
        ctx.fillRect(capX + 6, capY + 3, 10, capH - 6);
        ctx.fillStyle = '#558C22';
        ctx.fillRect(capX + capW - 14, capY + 3, 11, capH - 6);
        ctx.strokeStyle = '#3B2322';
        ctx.lineWidth = 3;
        ctx.strokeRect(capX + 1.5, capY + 1.5, capW - 3, capH - 3);
      };

      drawColumn(px, -3, pw, topHeight + 3, true);
      drawColumn(px, bottomY, pw, bottomHeight + 3, false);

      const gapTop = topHeight;
      const gapH = bottomY - topHeight;
      const centerX = px + pw / 2;
      const centerY = pipe.gapY;

      if (!pipe.unlocked) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
        ctx.fillRect(centerX - 6, gapTop + 2, 12, gapH - 4);

        ctx.fillStyle = '#F59E0B';
        for (let barY = gapTop + 6; barY < bottomY - 10; barY += 14) {
          ctx.fillRect(centerX - 2, barY, 4, 8);
        }

        const badgeSize = 40;
        ctx.fillStyle = '#FAF4D3';
        ctx.fillRect(centerX - badgeSize / 2, centerY - badgeSize / 2, badgeSize, badgeSize);
        ctx.strokeStyle = '#3B2322';
        ctx.lineWidth = 3;
        ctx.strokeRect(
          centerX - badgeSize / 2 + 1,
          centerY - badgeSize / 2 + 1,
          badgeSize - 2,
          badgeSize - 2
        );

        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          centerX - badgeSize / 2 + 4,
          centerY - badgeSize / 2 + 4,
          badgeSize - 8,
          badgeSize - 8
        );

        const displayGlyph = pipe.question.type === 'MEANING_TO_CHAR' ? '?' : pipe.radical.char;
        ctx.fillStyle = '#2C1E26';
        ctx.font = 'bold 22px "Noto Serif SC", "Chakra Petch", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(displayGlyph, centerX, centerY + 1);
      } else {
        ctx.fillStyle = pipe.failedGate
          ? 'rgba(239, 68, 68, 0.16)'
          : 'rgba(16, 185, 129, 0.15)';
        ctx.fillRect(centerX - 3, gapTop + 2, 6, gapH - 4);
      }
    };

    const drawGround = () => {
      const world = worldRef.current;
      ctx.fillStyle = '#3B2322';
      ctx.fillRect(0, PLAYFIELD_HEIGHT, GAME_WIDTH, 3);

      ctx.fillStyle = '#73BF2E';
      ctx.fillRect(0, PLAYFIELD_HEIGHT + 3, GAME_WIDTH, 16);

      const stripePeriod = 24;
      const offset = Math.floor(world.groundOffset % stripePeriod);
      ctx.fillStyle = '#9CE659';
      for (let x = -stripePeriod; x < GAME_WIDTH + stripePeriod; x += stripePeriod) {
        const sx = x - offset;
        ctx.beginPath();
        ctx.moveTo(sx, PLAYFIELD_HEIGHT + 19);
        ctx.lineTo(sx + 10, PLAYFIELD_HEIGHT + 3);
        ctx.lineTo(sx + 18, PLAYFIELD_HEIGHT + 3);
        ctx.lineTo(sx + 8, PLAYFIELD_HEIGHT + 19);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#558C22';
      ctx.fillRect(0, PLAYFIELD_HEIGHT + 19, GAME_WIDTH, 3);

      ctx.fillStyle = '#DED895';
      ctx.fillRect(0, PLAYFIELD_HEIGHT + 22, GAME_WIDTH, GROUND_HEIGHT - 22);

      ctx.fillStyle = '#D0C874';
      for (let x = -stripePeriod; x < GAME_WIDTH + stripePeriod; x += 36) {
        const px = x - (Math.floor(world.groundOffset) % 36);
        ctx.fillRect(px + 6, PLAYFIELD_HEIGHT + 34, 8, 5);
        ctx.fillRect(px + 22, PLAYFIELD_HEIGHT + 52, 6, 4);
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const world = worldRef.current;
      const state = gameStateRef.current;

      world.idleTime += dt;

      if (world.shakeTimer > 0) {
        world.shakeTimer = Math.max(0, world.shakeTimer - dt);
      }

      if (state === 'TITLE') {
        world.groundOffset += 95 * dt;
        world.cloudOffset += 16 * dt;
        world.cityOffset += 30 * dt;
        world.birdY = 175 + Math.sin(world.idleTime * 4.5) * 8;
        world.birdAngle = 0;
      } else if (state === 'PLAYING') {
        const speed = 138 + Math.min(46, world.pipesCleared * 2.2);

        world.groundOffset += speed * dt;
        world.cloudOffset += speed * 0.14 * dt;
        world.cityOffset += speed * 0.28 * dt;

        if (world.invulnTimer > 0) {
          world.invulnTimer = Math.max(0, world.invulnTimer - dt);
        }

        world.birdVy = Math.min(520, world.birdVy + 1140 * dt);
        world.birdY += world.birdVy * dt;
        if (world.birdY < 18) {
          world.birdY = 18;
          world.birdVy = 0;
        }

        const targetAngle =
          world.birdVy < 0
            ? -0.42
            : Math.min(1.15, (world.birdVy / 520) * 1.15);
        world.birdAngle += (targetAngle - world.birdAngle) * Math.min(1, dt * 11);

        for (const pipe of world.pipes) {
          pipe.x -= speed * dt;

          if (
            !pipe.unlocked &&
            !pipe.quizTriggered &&
            pipe.x - world.birdX <= 62 &&
            pipe.x + pipe.width > world.birdX - 10
          ) {
            pipe.quizTriggered = true;
            soundFX.playGateTrigger();
            callbacksRef.current.onTriggerQuiz(pipe.id, pipe.question);
          }

          if (!pipe.scored && pipe.x + pipe.width / 2 < world.birdX) {
            pipe.scored = true;
            world.pipesCleared += 1;
            soundFX.playScore();
            const passBonus = pipe.failedGate ? 0 : 10;
            callbacksRef.current.onPipeCleared(passBonus, pipe.radical.id);
            if (passBonus > 0) {
              spawnFloatingText(world.birdX, world.birdY - 30, '+10 VƯỢT ỐNG', '#FFFFFF');
            }
          }
        }

        if (world.pipes.length > 0 && world.pipes[0].x + world.pipes[0].width < -30) {
          world.pipes.shift();
          const lastPipe = world.pipes[world.pipes.length - 1];
          world.pipes.push(createPipe(lastPipe.x + 252, world.pipesCleared));
        }

        const hitR = 12;
        if (world.birdY + hitR >= PLAYFIELD_HEIGHT) {
          if (world.invulnTimer <= 0) {
            triggerDamage('ground');
          } else {
            world.birdY = PLAYFIELD_HEIGHT - hitR - 2;
            world.birdVy = -260;
          }
        }

        if (world.invulnTimer <= 0) {
          for (const pipe of world.pipes) {
            const inX =
              world.birdX + hitR > pipe.x + 2 &&
              world.birdX - hitR < pipe.x + pipe.width - 2;
            if (inX) {
              const gapTop = pipe.gapY - pipe.gapHeight / 2;
              const gapBottom = pipe.gapY + pipe.gapHeight / 2;
              if (world.birdY - hitR < gapTop || world.birdY + hitR > gapBottom) {
                triggerDamage('pipe');
                break;
              }
            }
          }
        }
      }

      for (let i = world.particles.length - 1; i >= 0; i--) {
        const p = world.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= dt;
        if (p.life <= 0) world.particles.splice(i, 1);
      }

      for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
        const ft = world.floatingTexts[i];
        ft.y -= 34 * dt;
        ft.life -= dt;
        if (ft.life <= 0) world.floatingTexts.splice(i, 1);
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;

      if (world.shakeTimer > 0) {
        const mag = 5 * (world.shakeTimer / 0.28);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      drawBackground();

      if (state !== 'TITLE') {
        for (const pipe of world.pipes) {
          drawPipe(pipe);
        }
      }

      drawGround();

      const flapCycle =
        state === 'QUIZ_GATE' || state === 'PAUSED'
          ? 0
          : Math.sin(world.idleTime * 18) > 0.3
            ? -2.5
            : Math.sin(world.idleTime * 18) < -0.3
              ? 2.5
              : 0;
      const isBlinking =
        world.invulnTimer > 0 && Math.floor(world.invulnTimer * 14) % 2 === 0;

      drawPixelBird(world.birdX, world.birdY, world.birdAngle, flapCycle, isBlinking);

      for (const p of world.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      for (const ft of world.floatingTexts) {
        ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.font = 'bold 13px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3B2322';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={GAME_WIDTH}
      height={GAME_HEIGHT}
      onPointerDown={(e) => {
        e.preventDefault();
        doFlap();
      }}
      className="w-full h-full block touch-none select-none cursor-pointer pixel-art"
      aria-label="Khu vực chơi Flappy Skills - chạm để vỗ cánh"
    />
  );
};
