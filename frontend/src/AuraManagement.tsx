import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from './api';
import type { AdminAura, AdminCharacterConfig } from './types';
import { CharacterRenderer } from './ui/CharacterRenderer';
import { Panel, PixelButton, Status } from './ui/Pixel';
import auraFlameAtlas from './assets/orathia/auras/v2/aura-flame-atlas.png';
import auraOrbitAtlas from './assets/orathia/auras/v2/aura-orbit-atlas.png';
import auraPowerAtlas from './assets/orathia/auras/v2/aura-power-atlas.png';
import auraSparkleAtlas from './assets/orathia/auras/v2/aura-sparkle-atlas.png';
import circleShieldBlueAtlas from './assets/orathia/auras/v2/circle-shield-blue.png';
import circleShieldGoldAtlas from './assets/orathia/auras/v2/circle-shield-gold.png';
import circleShieldGreenAtlas from './assets/orathia/auras/v2/circle-shield-green.png';
import circleShieldRedAtlas from './assets/orathia/auras/v2/circle-shield-red.png';
import haloBlueAtlas from './assets/orathia/head-effects/halo-blue.png';
import haloGoldAtlas from './assets/orathia/head-effects/halo-gold.png';
import infernoCrownAtlas from './assets/orathia/head-effects/crown-inferno.png';
import stormAstralAtlas from './assets/orathia/auras/v4/storm-astral-tempest.png';
import stormEmeraldAtlas from './assets/orathia/auras/v4/storm-emerald-tempest.png';
import guardianWingsAtlas from './assets/orathia/wings/v1/guardian-wings.png';
import emeraldElementalWingsAtlas from './assets/orathia/wings/v1/emerald-elemental-wings.png';
import frostElementalWingsAtlas from './assets/orathia/wings/v1/frost-elemental-wings.png';
import divineSeraphimWingsAtlas from './assets/orathia/wings/v1/divine-seraphim-wings.png';

const atlasByType: Record<string, Record<string, string> | string> = {
  flame: auraFlameAtlas,
  power: auraPowerAtlas,
  orbit: auraOrbitAtlas,
  sparkle: auraSparkleAtlas,
  shield: {
    blue: circleShieldBlueAtlas,
    green: circleShieldGreenAtlas,
    red: circleShieldRedAtlas,
    gold: circleShieldGoldAtlas,
  },
  halo: {
    blue: haloBlueAtlas,
    green: haloBlueAtlas,
    red: haloGoldAtlas,
    gold: haloGoldAtlas,
  },
  crown: infernoCrownAtlas,
  storm: {
    green: stormEmeraldAtlas,
    orange: stormAstralAtlas,
  },
};

const wingsAtlases: Record<string, string> = {
  guardian_wings: guardianWingsAtlas,
  emerald_elemental_wings: emeraldElementalWingsAtlas,
  frost_elemental_wings: frostElementalWingsAtlas,
  divine_seraphim_wings: divineSeraphimWingsAtlas,
};

function thumbnailStyle(aura: AdminAura) {
  const atlas = aura.type === 'wings' ? wingsAtlases[aura.id] : atlasByType[aura.type];
  const url = typeof atlas === 'string' ? atlas : atlas[aura.color];
  const colorIndex = ['blue', 'green', 'red', 'gold'].indexOf(aura.color);
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: aura.type === 'wings'
      ? '400% 300%'
      : aura.type === 'storm'
      ? '400% 200%'
      : aura.type === 'shield' || aura.slot === 'HEAD_ACCESSORY'
        ? '600% 400%'
        : '800% 400%',
    backgroundPosition: aura.type === 'wings' || aura.type === 'storm' || aura.type === 'shield' || aura.slot === 'HEAD_ACCESSORY'
      ? '0% 0%'
      : `0% ${(colorIndex / 3) * 100}%`,
  };
}

function visualDefaults(aura: AdminAura) {
  return {
    animation_fps: aura.type === 'storm' || aura.type === 'wings' ? 10 : 12,
    animation_loop: true,
    display_scale: aura.type === 'storm' ? 1.1 : 1,
    display_width: aura.type === 'storm' ? 1.1 : 1,
    display_height: aura.type === 'storm' ? 1.18 : 1,
    opacity: 1,
    offset_x: 0,
    offset_y: 0,
    render_layer: (aura.type === 'orbit' || aura.type === 'sparkle' ? 'above-character' : 'behind-character') as AdminAura['render_layer'],
  };
}

function AuraThumb({ aura }: { aura: AdminAura }) {
  return <span className="admin-aura-thumb" style={thumbnailStyle(aura)} aria-hidden="true" />;
}

export function AuraManagement({ canWrite }: { canWrite: boolean }) {
  const [items, setItems] = useState<AdminAura[]>([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ q: '', category: 'ALL', rarity: 'ALL', active: 'ALL', slot: 'ALL' });
  const [selected, setSelected] = useState<AdminAura | null>(null);
  const [draft, setDraft] = useState<AdminAura | null>(null);
  const [preview, setPreview] = useState<{ aura: AdminAura; characters: AdminCharacterConfig[]; selected_character: AdminCharacterConfig | null } | null>(null);
  const [previewCharacterId, setPreviewCharacterId] = useState('');
  const [grantQuery, setGrantQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    setBusy('load');
    try {
      const result = await api.adminAuras(filters);
      setItems(result.data.items);
      setTotal(result.data.total);
      setFeedback(null);
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to load aura catalog.' });
    } finally {
      setBusy('');
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => ['ALL', ...Array.from(new Set(items.map((item) => item.category))).sort()], [items]);
  const rarities = useMemo(() => ['ALL', ...Array.from(new Set(items.map((item) => item.rarity))).sort()], [items]);
  const slots = ['ALL', 'PRIMARY_AURA', 'SECONDARY_AURA', 'HEAD_ACCESSORY', 'WINGS'];

  function edit(aura: AdminAura) {
    setSelected(aura);
    setDraft({ ...aura });
    setGrantQuery('');
    setPreview(null);
    setFeedback(null);
  }

  async function openPreview(aura: AdminAura, characterId?: string) {
    setBusy('preview');
    try {
      const result = await api.adminAuraPreview(aura.id, characterId);
      setPreview(result.data);
      setPreviewCharacterId(result.data.selected_character?.id ?? result.data.characters[0]?.id ?? '');
      setFeedback(null);
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to load aura preview.' });
    } finally {
      setBusy('');
    }
  }

  function updateDraft(field: keyof AdminAura, value: string | number | boolean | null) {
    setDraft((current) => (current ? { ...current, [field]: value } : current));
  }

  async function save() {
    if (!draft || !canWrite || busy) return;
    setBusy('save');
    try {
      const result = await api.adminAuraUpdate(draft.id, {
        name: draft.name,
        description: draft.description,
        category: draft.category,
        rarity: draft.rarity,
        active: draft.active,
        auto_equip_priority: draft.auto_equip_priority,
        unlock_condition: draft.unlock_condition,
        required_level: draft.required_level,
        animation_fps: draft.animation_fps,
        animation_loop: draft.animation_loop,
        display_scale: draft.display_scale,
        display_width: draft.display_width,
        display_height: draft.display_height,
        opacity: draft.opacity,
        offset_x: draft.offset_x,
        offset_y: draft.offset_y,
        render_layer: draft.render_layer,
        slot: draft.slot,
        display_order: draft.display_order,
      });
      setSelected(result.data.aura);
      setDraft(result.data.aura);
      setFeedback({ kind: 'success', message: `${result.data.aura.name} saved.` });
      await load();
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to save aura.' });
    } finally {
      setBusy('');
    }
  }

  function resetVisuals() {
    if (!draft) return;
    setDraft((current) => (current ? { ...current, ...visualDefaults(current) } : current));
    setFeedback({ kind: 'success', message: 'Visual defaults restored in the editor. Save to persist.' });
  }

  function cancelEdit() {
    setDraft(selected ? { ...selected } : null);
    setFeedback(null);
  }

  async function grant() {
    if (!selected || !grantQuery.trim() || !canWrite || busy) return;
    setBusy('grant');
    setFeedback(null);
    try {
      const result = await api.adminAuraGrant(selected.id, grantQuery.trim());
      const participant = result.data.participant.nickname || result.data.participant.nik;
      setFeedback({ kind: 'success', message: result.data.status === 'GRANTED'
        ? `${selected.name} granted to ${participant}.`
        : `${participant} already owns ${selected.name}.` });
      setGrantQuery('');
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to grant cosmetic.' });
    } finally {
      setBusy('');
    }
  }

  const previewCharacter = preview?.selected_character;
  return (
    <section className="admin-aura-management" aria-labelledby="aura-management-title">
      <div className="admin-section-heading">
        <div>
          <p className="admin-kicker">GLOBAL COSMETIC CATALOG</p>
          <h2 id="aura-management-title">AURA MANAGEMENT</h2>
          <p>One database-backed catalog for unlocks, AUTO priority, ownership and animated visual settings.</p>
        </div>
        <strong className="admin-aura-total">{total} COSMETICS</strong>
      </div>
      {feedback && <Status kind={feedback.kind === 'error' ? 'error' : 'empty'}>{feedback.message}</Status>}
      <div className="admin-aura-toolbar">
        <label>SEARCH<input value={filters.q} placeholder="Name or aura ID" onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))} /></label>
        <label>CATEGORY<select value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>RARITY<select value={filters.rarity} onChange={(event) => setFilters((current) => ({ ...current, rarity: event.target.value }))}>{rarities.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>STATUS<select value={filters.active} onChange={(event) => setFilters((current) => ({ ...current, active: event.target.value }))}><option>ALL</option><option>ACTIVE</option><option>INACTIVE</option></select></label>
        <label>SLOT<select value={filters.slot} onChange={(event) => setFilters((current) => ({ ...current, slot: event.target.value }))}>{slots.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <div className="admin-aura-layout">
        <Panel title="COSMETIC CATALOG" icon="adventure.png">
          <div className="admin-aura-list" aria-live="polite">
            {items.map((aura) => (
              <article className={`admin-aura-row${selected?.id === aura.id ? ' is-selected' : ''}${!aura.active ? ' is-inactive' : ''}`} key={aura.id}>
                <AuraThumb aura={aura} />
                <div className="admin-aura-row-copy"><strong>{aura.name}</strong><span>{aura.id}</span><small>{aura.slot} · {aura.category} · {aura.rarity} · {aura.required_level ? `LV ${aura.required_level}` : 'LEVEL NOT SET'}</small></div>
                <span className={`admin-status${aura.active ? '' : ' inactive'}`}>{aura.active ? 'ACTIVE' : 'INACTIVE'}</span>
                <div className="admin-aura-row-actions"><button className="admin-button" type="button" onClick={() => edit(aura)}>EDIT</button><button className="admin-button secondary" type="button" disabled={busy === 'preview'} onClick={() => void openPreview(aura)}>PREVIEW</button></div>
              </article>
            ))}
            {!items.length && !busy && <p className="admin-empty">No aura matches these filters.</p>}
          </div>
        </Panel>
        <div className="admin-aura-side">
          {draft && (
            <>
            <Panel title={`EDIT · ${draft.name}`} icon="level.png">
              <form className="admin-aura-editor" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void save(); }}>
                <div className="admin-aura-editor-heading"><AuraThumb aura={draft} /><div><strong>{draft.id}</strong><span>Type/color and asset identity are fixed.</span></div></div>
                <label>NAME<input value={draft.name} disabled={!canWrite} onChange={(event) => updateDraft('name', event.target.value)} /></label>
                <label>DESCRIPTION<textarea value={draft.description ?? ''} disabled={!canWrite} onChange={(event) => updateDraft('description', event.target.value)} /></label>
                <div className="admin-aura-field-grid">
                <label>CATEGORY<input value={draft.category} disabled={!canWrite} onChange={(event) => updateDraft('category', event.target.value.toUpperCase())} /></label>
                <label>EQUIPMENT SLOT<select value={draft.slot} disabled={!canWrite} onChange={(event) => updateDraft('slot', event.target.value)}><option value="PRIMARY_AURA">PRIMARY AURA</option><option value="SECONDARY_AURA">SECONDARY AURA</option><option value="HEAD_ACCESSORY">HALO &amp; CROWN</option><option value="WINGS">WINGS</option></select></label>
                  <label>DISPLAY ORDER<input type="number" value={draft.display_order} disabled={!canWrite} onChange={(event) => updateDraft('display_order', Number(event.target.value))} /></label>
                  <label>RARITY<input value={draft.rarity} disabled={!canWrite} onChange={(event) => updateDraft('rarity', event.target.value.toUpperCase())} /></label>
                  <label>REQUIRED LEVEL<input type="number" min="1" value={draft.required_level ?? ''} disabled={!canWrite} onChange={(event) => updateDraft('required_level', event.target.value ? Number(event.target.value) : null)} /></label>
                  <label>AUTO PRIORITY<input type="number" value={draft.auto_equip_priority} disabled={!canWrite} onChange={(event) => updateDraft('auto_equip_priority', Number(event.target.value))} /></label>
                </div>
                <label className="admin-aura-check"><input type="checkbox" checked={draft.active} disabled={!canWrite} onChange={(event) => updateDraft('active', event.target.checked)} /> ACTIVE FOR NEW EQUIPS</label>
                <fieldset><legend>VISUAL SETTINGS</legend><div className="admin-aura-field-grid"><label>FPS<input type="number" min="1" max="60" value={draft.animation_fps} disabled={!canWrite} onChange={(event) => updateDraft('animation_fps', Number(event.target.value))} /></label>{draft.type === 'storm' ? <><label>WIDTH<input type="number" min="1" max="1.2" step="0.05" value={draft.display_width} disabled={!canWrite} onChange={(event) => updateDraft('display_width', Number(event.target.value))} /></label><label>HEIGHT<input type="number" min="1" max="1.4" step="0.05" value={draft.display_height} disabled={!canWrite} onChange={(event) => updateDraft('display_height', Number(event.target.value))} /></label></> : draft.type === 'wings' ? <><label>WIDTH<input type="number" min="0.25" max="3" step="0.05" value={draft.display_width} disabled={!canWrite} onChange={(event) => updateDraft('display_width', Number(event.target.value))} /></label><label>HEIGHT<input type="number" min="0.25" max="3" step="0.05" value={draft.display_height} disabled={!canWrite} onChange={(event) => updateDraft('display_height', Number(event.target.value))} /></label></> : <label>SCALE<input type="number" min="0.25" max="3" step="0.05" value={draft.display_scale} disabled={!canWrite} onChange={(event) => updateDraft('display_scale', Number(event.target.value))} /></label>}<label>OPACITY<input type="number" min="0" max="1" step="0.05" value={draft.opacity} disabled={!canWrite} onChange={(event) => updateDraft('opacity', Number(event.target.value))} /></label><label>LAYER<select value={draft.render_layer} disabled={!canWrite} onChange={(event) => updateDraft('render_layer', event.target.value)}><option value="behind-character">BEHIND CHARACTER</option><option value="above-character">ABOVE CHARACTER</option></select></label><label>OFFSET X<input type="number" value={draft.offset_x} disabled={!canWrite} onChange={(event) => updateDraft('offset_x', Number(event.target.value))} /></label><label>OFFSET Y<input type="number" value={draft.offset_y} disabled={!canWrite} onChange={(event) => updateDraft('offset_y', Number(event.target.value))} /></label></div><label className="admin-aura-check"><input type="checkbox" checked={draft.animation_loop} disabled={!canWrite} onChange={(event) => updateDraft('animation_loop', event.target.checked)} /> LOOP ANIMATION</label></fieldset>
                <div className="admin-aura-editor-actions"><PixelButton secondary onClick={cancelEdit} disabled={Boolean(busy)}>CANCEL</PixelButton><PixelButton secondary onClick={resetVisuals} disabled={!canWrite || Boolean(busy)}>RESET VISUALS</PixelButton><PixelButton onClick={() => void save()} disabled={!canWrite || Boolean(busy)}>{busy === 'save' ? 'SAVING...' : 'SAVE AURA'}</PixelButton></div>
              </form>
            </Panel>
            <Panel title={`MANUAL GRANT · ${selected?.name ?? draft.name}`} icon="adventure.png">
              <div className="admin-title-grant">
                <label>NIK OR NICKNAME<input value={grantQuery} onChange={(event) => setGrantQuery(event.target.value)} placeholder="Participant lookup" disabled={!canWrite || Boolean(busy)} /></label>
                <button className="admin-button" type="button" disabled={!canWrite || !selected?.active || !grantQuery.trim() || Boolean(busy)} onClick={() => void grant()}>{busy === 'grant' ? 'GRANTING...' : 'GRANT COSMETIC'}</button>
                <p className="admin-field-hint">Grants ownership; the participant chooses when to equip it.</p>
              </div>
            </Panel>
            </>
          )}
          {preview && (
            <Panel title="LIVE AURA PREVIEW" icon="adventure.png">
              <label className="admin-aura-character-select">CHARACTER<select value={previewCharacterId} onChange={(event) => { setPreviewCharacterId(event.target.value); void openPreview(preview.aura, event.target.value); }}>{preview.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}</select></label>
              <div className="admin-aura-live-preview"><CharacterRenderer character={previewCharacter} aura={preview.aura.slot === 'PRIMARY_AURA' ? preview.aura : null} secondaryAura={preview.aura.slot === 'SECONDARY_AURA' ? preview.aura : null} headEffect={preview.aura.slot === 'HEAD_ACCESSORY' ? preview.aura : null} wings={preview.aura.slot === 'WINGS' ? preview.aura : null} label={`${preview.aura.name} live preview`} animate /></div>
              <p className="admin-field-hint">Preview bypasses participant ownership and level checks. It never mutates participant equipment.</p>
            </Panel>
          )}
        </div>
      </div>
    </section>
  );
}
