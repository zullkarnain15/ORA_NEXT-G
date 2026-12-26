import { useEffect, useRef, useState } from 'react';
import type PhaserType from 'phaser';
import trailRunnerSheet from '../assets/orathia/characters/base/trail-runner.png';
import runnerMetadata from '../assets/orathia/characters/base/trail-runner.json';

const SCENE_KEY = 'OrathiaRunnerScene';

export function PhaserRunner({
  className = '',
  label = 'Trail Runner character',
}: {
  className?: string;
  label?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    let disposed = false;
    let game: PhaserType.Game | null = null;

    const start = async () => {
      try {
        const Phaser = (await import('phaser')).default;
        if (disposed || !hostRef.current) return;

        class RunnerScene extends Phaser.Scene {
          private runner?: PhaserType.GameObjects.Sprite;

          constructor() {
            super(SCENE_KEY);
          }

          preload() {
            this.load.spritesheet('trail-runner', trailRunnerSheet, {
              frameWidth: runnerMetadata.sheet.frameWidth,
              frameHeight: runnerMetadata.sheet.frameHeight,
            });
          }

          create() {
            const { animations } = runnerMetadata;
            this.anims.create({
              key: 'idle',
              frames: this.anims.generateFrameNumbers('trail-runner', {
                start: animations.idle.start,
                end: animations.idle.end,
              }),
              frameRate: animations.idle.frameRate,
              repeat: animations.idle.repeat,
            });
            this.anims.create({
              key: 'walk',
              frames: this.anims.generateFrameNumbers('trail-runner', {
                start: animations.walk.start,
                end: animations.walk.end,
              }),
              frameRate: animations.walk.frameRate,
              repeat: animations.walk.repeat,
            });
            this.anims.create({
              key: 'run',
              frames: this.anims.generateFrameNumbers('trail-runner', {
                start: animations.run.start,
                end: animations.run.end,
              }),
              frameRate: animations.run.frameRate,
              repeat: animations.run.repeat,
            });

            this.runner = this.add.sprite(0, 0, 'trail-runner', 0);
            this.runner.setOrigin(
              runnerMetadata.origin.x,
              runnerMetadata.origin.y,
            );
            this.positionRunner(this.scale.width, this.scale.height);
            if (
              !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ) {
              this.runner.play('idle');
            }
            this.scale.on('resize', (size: PhaserType.Structs.Size) => {
              this.positionRunner(size.width, size.height);
            });
          }

          private positionRunner(width: number, height: number) {
            if (!this.runner) return;
            this.runner.setPosition(width / 2, height * 0.98);
            this.runner.setScale(Math.max(1, Math.min(width, height) / 128));
          }
        }

        game = new Phaser.Game({
          type: Phaser.AUTO,
          parent: hostRef.current,
          width: 176,
          height: 176,
          transparent: true,
          render: { pixelArt: true, antialias: false, roundPixels: true },
          scale: {
            mode: Phaser.Scale.RESIZE,
            autoCenter: Phaser.Scale.CENTER_BOTH,
          },
          scene: RunnerScene,
        });

        const pauseWhenHidden = () => {
          if (!game) return;
          if (document.visibilityState === 'hidden') {
            game.scene.pause(SCENE_KEY);
          } else {
            game.scene.resume(SCENE_KEY);
          }
        };
        document.addEventListener('visibilitychange', pauseWhenHidden);
        game.events.once('destroy', () => {
          document.removeEventListener('visibilitychange', pauseWhenHidden);
        });
      } catch {
        if (!disposed) setFallback(true);
      }
    };

    void start();
    return () => {
      disposed = true;
      game?.destroy(true);
      game = null;
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`orathia-phaser ${className}`.trim()}
      role="img"
      aria-label={label}
    >
      {fallback && (
        <span
          className="orathia-runner-fallback"
          style={{ backgroundImage: `url(${trailRunnerSheet})` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
