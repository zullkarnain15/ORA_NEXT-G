import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import type { AdminTitle } from './types';
import { Panel, Status } from './ui/Pixel';
import { TitleRenderer } from './ui/TitleRenderer';

const blankTitle: AdminTitle = {
  id: '',
  title_id: '',
  name: '',
  description: '',
  family: 'CLASSIC',
  display_type: 'TEXT',
  rarity: 'COMMON',
  nameplate_asset_ref: null,
  nameplate_text_safe_area: null,
  text_color: '#F4E7C5',
  text_gradient: null,
  text_outline: { color: '#151019', width: 1 },
  glow_config: { enabled: false, color: '#F4E7C5', blur: 8 },
  ornament: null,
  unlock_method: 'LEVEL',
  unlock_config: { minimum_level: 1 },
  required_level: 1,
  enabled: true,
  sort_order: 0,
  unlocked: false,
  equipped: false,
  owner_count: 0,
};

export function TitleManagement({ canWrite }: { canWrite: boolean }) {
  const [items, setItems] = useState<AdminTitle[]>([]);
  const [selected, setSelected] = useState<AdminTitle | null>(null);
  const [draft, setDraft] = useState<AdminTitle | null>(null);
  const [createDraft, setCreateDraft] = useState<AdminTitle>(blankTitle);
  const [filters, setFilters] = useState({ q: '', family: 'ALL', display_type: 'ALL', active: 'ALL' });
  const [grantQuery, setGrantQuery] = useState('');
  const [owners, setOwners] = useState<Array<{ participant_id: string; nik: string; nickname: string | null; unlock_source: string }>>([]);
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    setBusy('load');
    try {
      const result = await api.adminTitles(filters);
      setItems(result.data.items);
      setFeedback(null);
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to load titles.' });
    } finally {
      setBusy('');
    }
  }, [filters]);

  useEffect(() => { void load(); }, [load]);

  function updateDraft(field: keyof AdminTitle, value: string | number | boolean | null) {
    setDraft((current) => (current ? { ...current, [field]: value } : current));
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy) return;
    setBusy('create');
    try {
      await api.adminTitleCreate({
        title_id: createDraft.title_id,
        name: createDraft.name,
        description: createDraft.description,
        family: createDraft.family,
        display_type: createDraft.display_type,
        rarity: createDraft.rarity,
        nameplate_asset_ref: createDraft.nameplate_asset_ref,
        nameplate_text_safe_area: createDraft.nameplate_text_safe_area,
        text_color: createDraft.text_color,
        text_outline: createDraft.text_outline,
        glow_config: createDraft.glow_config,
        unlock_method: createDraft.unlock_method,
        unlock_config: createDraft.unlock_config,
        enabled: createDraft.enabled,
        sort_order: createDraft.sort_order,
      });
      setCreateDraft({ ...blankTitle });
      setFeedback({ kind: 'success', message: 'Title created.' });
      await load();
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to create title.' });
    } finally {
      setBusy('');
    }
  }

  async function save() {
    if (!draft || !canWrite || busy) return;
    setBusy('save');
    try {
      const result = await api.adminTitleUpdate(draft.title_id, {
        name: draft.name,
        description: draft.description,
        family: draft.family,
        display_type: draft.display_type,
        rarity: draft.rarity,
        nameplate_asset_ref: draft.nameplate_asset_ref,
        nameplate_text_safe_area: draft.nameplate_text_safe_area,
        text_color: draft.text_color,
        text_outline: draft.text_outline,
        glow_config: draft.glow_config,
        unlock_method: draft.unlock_method,
        unlock_config: draft.unlock_config,
        enabled: draft.enabled,
        sort_order: draft.sort_order,
      });
      setSelected(result.data.title);
      setDraft(result.data.title);
      setFeedback({ kind: 'success', message: `${result.data.title.name} saved.` });
      await load();
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to save title.' });
    } finally {
      setBusy('');
    }
  }

  async function grant() {
    if (!draft || !grantQuery.trim() || !canWrite || busy) return;
    setBusy('grant');
    try {
      const result = await api.adminTitleGrant(draft.title_id, grantQuery.trim());
      setGrantQuery('');
      setFeedback({ kind: 'success', message: `${result.data.status}: ${result.data.participant.nickname || result.data.participant.nik}.` });
      await loadOwners();
    } catch (reason) {
      setFeedback({ kind: 'error', message: reason instanceof Error ? reason.message : 'Unable to grant title.' });
    } finally {
      setBusy('');
    }
  }

  async function loadOwners() {
    if (!draft) return;
    const result = await api.adminTitleOwners(draft.title_id);
    setOwners(result.data.items);
  }

  return (
    <section className="admin-title-management" aria-labelledby="title-management-heading">
      <div className="admin-section-heading">
        <div><p className="admin-kicker">RPG PLAYER IDENTITY</p><h2 id="title-management-heading">TITLE MASTER</h2><p>Static TEXT and NAMEPLATE titles with level, quest, or manual ownership.</p></div>
        <strong className="admin-aura-total">{items.length} TITLES</strong>
      </div>
      {feedback && <Status kind={feedback.kind === 'error' ? 'error' : 'empty'}>{feedback.message}</Status>}
      <div className="admin-aura-toolbar">
        <label>SEARCH<input value={filters.q} placeholder="Name or title ID" onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))} /></label>
        <label>FAMILY<select value={filters.family} onChange={(event) => setFilters((current) => ({ ...current, family: event.target.value }))}><option>ALL</option><option>CLASSIC</option><option>ROYAL</option><option>ELEMENTAL</option></select></label>
        <label>DISPLAY<select value={filters.display_type} onChange={(event) => setFilters((current) => ({ ...current, display_type: event.target.value }))}><option>ALL</option><option>TEXT</option><option>NAMEPLATE</option></select></label>
        <label>STATUS<select value={filters.active} onChange={(event) => setFilters((current) => ({ ...current, active: event.target.value }))}><option>ALL</option><option>ACTIVE</option><option>INACTIVE</option></select></label>
      </div>
      <div className="admin-aura-layout">
        <Panel title="TITLE CATALOG" icon="trophy.png">
          <div className="admin-aura-list">
            {items.map((item) => <article className={`admin-aura-row${selected?.title_id === item.title_id ? ' is-selected' : ''}`} key={item.title_id}>
              <div className="admin-title-row-preview"><TitleRenderer title={item} mode="standalone" /></div>
              <div className="admin-aura-row-copy"><strong>{item.name}</strong><span>{item.title_id}</span><small>{item.family} · {item.display_type} · {item.rarity} · {item.unlock_method} · {item.owner_count} OWNERS</small></div>
              <span className={`admin-status${item.enabled ? '' : ' inactive'}`}>{item.enabled ? 'ACTIVE' : 'INACTIVE'}</span>
              <div className="admin-aura-row-actions"><button className="admin-button" type="button" onClick={() => { setSelected(item); setDraft({ ...item }); void api.adminTitleOwners(item.title_id).then((result) => setOwners(result.data.items)); }}>EDIT</button></div>
            </article>)}
            {!items.length && !busy && <p className="admin-empty">No title matches these filters.</p>}
          </div>
        </Panel>
        <div className="admin-aura-side">
          {canWrite && <Panel title="CREATE TITLE" icon="level.png">
            <form className="admin-aura-editor" onSubmit={(event) => void create(event)}>
              <label>TITLE ID<input required value={createDraft.title_id} onChange={(event) => setCreateDraft((current) => ({ ...current, title_id: event.target.value }))} /></label>
              <label>NAME<input required value={createDraft.name} onChange={(event) => setCreateDraft((current) => ({ ...current, name: event.target.value }))} /></label>
              <div className="admin-aura-field-grid"><label>FAMILY<select value={createDraft.family} onChange={(event) => setCreateDraft((current) => ({ ...current, family: event.target.value }))}><option>CLASSIC</option><option>ROYAL</option><option>ELEMENTAL</option></select></label><label>DISPLAY<select value={createDraft.display_type} onChange={(event) => setCreateDraft((current) => ({ ...current, display_type: event.target.value as AdminTitle['display_type'] }))}><option>TEXT</option><option>NAMEPLATE</option></select></label><label>RARITY<select value={createDraft.rarity} onChange={(event) => setCreateDraft((current) => ({ ...current, rarity: event.target.value }))}><option>COMMON</option><option>UNCOMMON</option><option>RARE</option><option>EPIC</option><option>LEGENDARY</option><option>MYTHIC</option></select></label><label>UNLOCK<select value={createDraft.unlock_method} onChange={(event) => setCreateDraft((current) => ({ ...current, unlock_method: event.target.value }))}><option>LEVEL</option><option>QUEST_REWARD</option><option>MANUAL_GRANT</option></select></label><label>MIN LEVEL<input type="number" min="1" value={createDraft.unlock_config?.minimum_level ?? ''} onChange={(event) => setCreateDraft((current) => ({ ...current, unlock_config: { ...(current.unlock_config ?? {}), minimum_level: event.target.value ? Number(event.target.value) : undefined } }))} /></label></div>
              <label>NAMEPLATE ASSET REF<input value={createDraft.nameplate_asset_ref ?? ''} placeholder="nameplates/classic/bronze.png" onChange={(event) => setCreateDraft((current) => ({ ...current, nameplate_asset_ref: event.target.value || null, display_type: event.target.value ? 'NAMEPLATE' : current.display_type }))} /></label>
              <label>TEXT COLOR<input value={createDraft.text_color ?? ''} onChange={(event) => setCreateDraft((current) => ({ ...current, text_color: event.target.value }))} /></label>
              <button className="admin-button" type="submit" disabled={busy !== ''}>{busy === 'create' ? 'CREATING...' : 'CREATE TITLE'}</button>
            </form>
          </Panel>}
          {draft && <Panel title={`EDIT · ${draft.name}`} icon="level.png">
            <div className="admin-title-live-preview"><TitleRenderer title={draft} mode="standalone" /><p>LIVE PREVIEW · participant HUD and character foot anchor use this same renderer.</p></div>
            <form className="admin-aura-editor" onSubmit={(event) => { event.preventDefault(); void save(); }}><label>NAME<input value={draft.name} disabled={!canWrite} onChange={(event) => updateDraft('name', event.target.value)} /></label><label>DESCRIPTION<textarea value={draft.description ?? ''} disabled={!canWrite} onChange={(event) => updateDraft('description', event.target.value)} /></label><div className="admin-aura-field-grid"><label>FAMILY<select value={draft.family} disabled={!canWrite} onChange={(event) => updateDraft('family', event.target.value)}><option>CLASSIC</option><option>ROYAL</option><option>ELEMENTAL</option></select></label><label>DISPLAY<select value={draft.display_type} disabled={!canWrite} onChange={(event) => updateDraft('display_type', event.target.value)}><option>TEXT</option><option>NAMEPLATE</option></select></label><label>RARITY<select value={draft.rarity} disabled={!canWrite} onChange={(event) => updateDraft('rarity', event.target.value)}><option>COMMON</option><option>UNCOMMON</option><option>RARE</option><option>EPIC</option><option>LEGENDARY</option><option>MYTHIC</option></select></label><label>UNLOCK METHOD<select value={draft.unlock_method} disabled={!canWrite} onChange={(event) => updateDraft('unlock_method', event.target.value)}><option>LEVEL</option><option>QUEST_REWARD</option><option>MANUAL_GRANT</option></select></label><label>MIN LEVEL<input type="number" min="1" disabled={!canWrite} value={draft.unlock_config?.minimum_level ?? ''} onChange={(event) => setDraft((current) => current ? { ...current, unlock_config: { ...(current.unlock_config ?? {}), minimum_level: event.target.value ? Number(event.target.value) : undefined } } : current)} /></label></div><label>NAMEPLATE ASSET REF<input value={draft.nameplate_asset_ref ?? ''} disabled={!canWrite} onChange={(event) => updateDraft('nameplate_asset_ref', event.target.value || null)} /></label><label className="admin-aura-check"><input type="checkbox" checked={draft.enabled} disabled={!canWrite} onChange={(event) => updateDraft('enabled', event.target.checked)} /> ENABLED</label><button className="admin-button" type="submit" disabled={!canWrite || busy !== ''}>{busy === 'save' ? 'SAVING...' : 'SAVE TITLE'}</button></form>
            <div className="admin-title-grant"><label>MANUAL GRANT · NIK OR NICKNAME<input value={grantQuery} onChange={(event) => setGrantQuery(event.target.value)} placeholder="Participant lookup" /></label><button className="admin-button" type="button" disabled={!canWrite || !grantQuery.trim() || busy !== ''} onClick={() => void grant()}>GRANT TITLE</button><button className="admin-button secondary" type="button" onClick={() => void loadOwners()}>REFRESH OWNERS</button>{owners.map((owner) => <div className="admin-row" key={owner.participant_id}><strong>{owner.nickname || owner.nik}</strong><span>{owner.unlock_source}</span></div>)}</div>
          </Panel>}
        </div>
      </div>
    </section>
  );
}
