import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CharacterRenderer, homeSequenceFrame, idleFrame } from './CharacterRenderer';

describe('CharacterRenderer', () => {
  it('holds the grounded pose between short blinks', () => {
    expect([0, 2649, 2650, 2799, 2800].map(idleFrame)).toEqual([0, 0, 2, 2, 0]);
  });

  it('cycles Home from idle to walk without a run state', () => {
    expect([0, 2999, 3000, 5999, 6000].map((elapsed) => homeSequenceFrame(elapsed).state)).toEqual([
      'IDLE',
      'IDLE',
      'WALK',
      'WALK',
      'IDLE',
    ]);
  });
  it('renders the sprite and separate champion effect layers', () => {
    render(
      <CharacterRenderer
        animation="RUN"
        facing="LEFT"
        character={{
          id: 'orathian-champion',
          name: 'Orathian Champion',
          min_level: 50,
          max_level: null,
          theme_color: '#F6C65B',
          visual_effect: 'gold-body-aura,star-glow',
          sprite_asset: 'characters/v1/orathian-champion.png',
          enabled: true,
          sort_order: 3,
        }}
      />,
    );
    expect(screen.getByRole('img', { name: 'Current ORA character' })).toHaveAttribute(
      'data-character-id',
      'orathian-champion',
    );
    expect(document.querySelectorAll('.ora-character__effect')).toHaveLength(2);
    expect(document.querySelector('.ora-character__effect--gold-body-aura')).toBeInTheDocument();
    expect(document.querySelector('.ora-character__effect--star-glow')).toBeInTheDocument();
    expect(document.querySelector('.ora-character')).toHaveAttribute('data-animation-state', 'RUN');
    expect(document.querySelector('.ora-character')).toHaveAttribute('data-facing', 'LEFT');
    expect(document.querySelector('.ora-character__sprite')).toBeInTheDocument();
  });

  it('keeps walking and running on front-facing animation rows', () => {
    render(
      <CharacterRenderer
        animation="RUN"
        facing="LEFT"
        animate={false}
        character={{
          id: 'novice-adventurer',
          name: 'Novice Adventurer',
          min_level: 1,
          max_level: 9,
          theme_color: '#4D9DE0',
          visual_effect: null,
          sprite_asset: 'characters/v1/novice-adventurer.png',
          enabled: true,
          sort_order: 0,
        }}
      />,
    );
    expect(document.querySelector('.ora-character__sprite')).toHaveStyle({
      backgroundPosition: '0% 100%',
      transform: 'translateX(calc(-1.96% - 5px))',
    });
    expect(document.querySelector('.ora-character__visual')).toHaveStyle({
      transform: 'scaleX(1)',
    });
  });

  it('keeps the auto sequence idle and walking in place', () => {
    render(
      <CharacterRenderer
        autoSequence
        animate={false}
        character={{
          id: 'novice-adventurer',
          name: 'Novice Adventurer',
          min_level: 1,
          max_level: 9,
          theme_color: '#4D9DE0',
          visual_effect: null,
          sprite_asset: 'characters/v1/novice-adventurer.png',
          enabled: true,
          sort_order: 0,
        }}
      />,
    );
    expect(document.querySelector('.ora-character')).toHaveAttribute('data-animation-state', 'IDLE');
    expect(document.querySelector('.ora-character')).toHaveAttribute('data-facing', 'RIGHT');
    expect(document.querySelector('.ora-character__actor')).toHaveStyle({
      transform: 'translateX(0%)',
    });
    expect(document.querySelector('.ora-character__sprite')).toHaveStyle({
      backgroundPosition: '0% 0%',
    });
  });

  it('renders an equipped wing atlas behind the character', () => {
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = () => ({
      width: 100,
      height: 133,
      top: 0,
      right: 100,
      bottom: 133,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as ReturnType<HTMLElement['getBoundingClientRect']>);
    try {
      render(
        <CharacterRenderer
          animate={false}
          wings={{
            type: 'wings',
            color: 'default',
            aura_id: 'guardian_wings',
            animation_fps: 10,
            animation_loop: true,
          }}
          character={{
            id: 'novice-adventurer',
            name: 'Novice Adventurer',
            min_level: 1,
            max_level: 9,
            theme_color: '#4D9DE0',
            visual_effect: null,
            sprite_asset: 'characters/v1/novice-adventurer.png',
            enabled: true,
            sort_order: 0,
          }}
        />,
      );
      const wings = document.querySelector('.ora-character__wings');
      expect(wings).toHaveAttribute('data-wings-id', 'guardian_wings');
      expect(wings).toHaveStyle({
        display: 'block',
        backgroundSize: '400% 300%',
        backgroundPosition: '0% 0%',
        zIndex: '0',
      });
      expect((wings as HTMLElement).style.left).not.toBe('0px');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
    }
  });

  it('sizes wings against the character visual when a halo shrinks the actor', () => {
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      const width = this.classList.contains('ora-character__visual') ? 82 : 100;
      return { width, height: width * 4 / 3, top: 0, left: 0, right: width, bottom: width * 4 / 3, x: 0, y: 0, toJSON: () => ({}) } as ReturnType<HTMLElement['getBoundingClientRect']>;
    };
    try {
      render(<CharacterRenderer animate={false} character={{ id: 'novice-adventurer', name: 'Novice', min_level: 1, max_level: 9, theme_color: '#fff', visual_effect: null, sprite_asset: '', enabled: true, sort_order: 0 }} wings={{ type: 'wings', color: 'default', aura_id: 'guardian_wings' }} headEffect={{ type: 'halo', color: 'blue', aura_id: 'halo-blue' }} />);
      const wings = document.querySelector('.ora-character__wings') as HTMLElement;
      expect(parseFloat(wings.style.width)).toBeCloseTo(352 * (82 * 0.8 * 1.6 * 0.8 / 278), 2);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
    }
  });

  it('keeps an empty visual slot when character data is not available', () => {
    const { container } = render(<CharacterRenderer character={undefined} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the supplied default aura when legacy aura data is absent', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'novice-adventurer',
          name: 'Novice Adventurer',
          min_level: 1,
          max_level: 9,
          theme_color: '#4D9DE0',
          visual_effect: null,
          sprite_asset: 'characters/v1/novice-adventurer.png',
          enabled: true,
          sort_order: 0,
        }}
        animate={false}
      />,
    );
    expect(document.querySelector('[data-aura-id="sparkle-blue"]')).toBeInTheDocument();
  });

  it('keeps the character and aura optical anchors aligned', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'adventure-runner',
          name: 'Adventure Runner',
          min_level: 10,
          max_level: 49,
          theme_color: '#43C6B4',
          visual_effect: null,
          sprite_asset: 'characters/v1/adventure-runner.png',
          enabled: true,
          sort_order: 1,
        }}
        aura={{ type: 'power', color: 'blue' }}
        secondaryAura={{ type: 'shield', color: 'blue' }}
        animate={false}
      />,
    );
    expect(document.querySelector('.ora-character__sprite')).toHaveStyle({
      transform: 'translate(calc(-3.83% - 19px), -2%)',
    });
    expect(document.querySelector('[data-aura-id="power-blue"]')).toHaveStyle({
      transform: 'translateX(calc(4.17% - 15px))',
    });
    expect(document.querySelector('[data-aura-id="shield-blue"]')).toHaveStyle({
      transform: 'translateX(calc(4.17% - 17px))',
    });
  });

  it('renders the new 24-frame circle shield atlas behind the character', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'novice-adventurer',
          name: 'Novice Adventurer',
          min_level: 1,
          max_level: 9,
          theme_color: '#4D9DE0',
          visual_effect: null,
          sprite_asset: 'characters/v1/novice-adventurer.png',
          enabled: true,
          sort_order: 0,
        }}
        aura={{ type: 'shield', color: 'blue' }}
        animate={false}
      />,
    );
    expect(document.querySelector('[data-aura-id="shield-blue"]')).toHaveStyle({
      backgroundSize: '600% 400%',
      backgroundPosition: '0% 0%',
    });
    expect(document.querySelector('.ora-character__aura--shield')).toBeInTheDocument();
  });

  it('renders the 8-frame storm aura wider and behind the character', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'novice-adventurer',
          name: 'Novice Adventurer',
          min_level: 1,
          max_level: 9,
          theme_color: '#4D9DE0',
          visual_effect: null,
          sprite_asset: 'characters/v1/novice-adventurer.png',
          enabled: true,
          sort_order: 0,
        }}
        stormAura={{
          aura_id: 'storm-verdant-tempest',
          type: 'storm',
          color: 'green',
          animation_fps: 10,
          animation_loop: true,
          display_scale: 1.1,
          display_width: 1.1,
          display_height: 1.18,
        }}
        animate={false}
      />,
    );
    expect(document.querySelector('[data-storm-aura-id="storm-verdant-tempest"]')).toHaveStyle({
      display: 'block',
      backgroundSize: '400% 200%',
      width: '110%',
      height: '118%',
      top: '-18%',
      zIndex: '0',
      transform: 'translate(calc(4.17% - 15px), 0px)',
    });
    expect(document.querySelector('.ora-character__aura--storm')).toBeInTheDocument();
  });

  it('renders supplied head effects in a separate animated layer above the sprite', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'orathian-champion',
          name: 'Orathian Champion',
          min_level: 50,
          max_level: null,
          theme_color: '#F6C65B',
          visual_effect: null,
          sprite_asset: 'characters/v1/orathian-champion.png',
          enabled: true,
          sort_order: 3,
        }}
        headEffect={{
          aura_id: 'halo-blue',
          type: 'halo',
          color: 'blue',
          animation_fps: 12,
          animation_loop: true,
          display_scale: 0.45,
          offset_y: -80,
        }}
        animate={false}
      />,
    );
    expect(document.querySelector('[data-head-effect-id="halo-blue"]')).toHaveStyle({
      display: 'block',
      backgroundSize: '600% 400%',
      width: '34%',
      top: '1%',
      transform: 'translate(calc(-50% + 0px), calc(-72% + 0px))',
    });
    expect(document.querySelector('.ora-character__head-effect')).toBeInTheDocument();
  });

  it('supports explicit no-aura custom previews without falling back to defaults', () => {
    render(
      <CharacterRenderer
        character={{
          id: 'orathian-champion',
          name: 'Orathian Champion',
          min_level: 50,
          max_level: null,
          theme_color: '#F6C65B',
          visual_effect: null,
          sprite_asset: 'characters/v1/orathian-champion.png',
          enabled: true,
          sort_order: 3,
        }}
        aura={null}
        secondaryAura={null}
        animate={false}
      />,
    );
    expect(document.querySelector('.ora-character__aura')).not.toBeInTheDocument();
  });
});
