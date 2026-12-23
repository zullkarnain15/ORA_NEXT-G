import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { Panel, PixelButton, Status } from './ui/Pixel';
import type {
  AdminDashboardData,
  AdminMappingData,
  AdminParticipant,
  AdminSessionData,
  ActivityData,
} from './types';
import './prototype/prototype.css';

type Tab =
  | 'dashboard'
  | 'participants'
  | 'import'
  | 'mapping'
  | 'activities'
  | 'quests'
  | 'events'
  | 'master-data'
  | 'audit';

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Admin request failed.';
}

function AdminLogin({
  onLogin,
}: {
  onLogin: (session: AdminSessionData) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin((await api.adminLogin(username, password)).data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="admin-center">
      <main className="admin-login">
        <p className="admin-kicker">ORA ADMIN CENTER</p>
        <h1>SECURE OPERATIONS</h1>
        <Panel title="ADMIN SIGN-IN" icon="lock.png">
          {error && <Status kind="error">{error}</Status>}
          <form onSubmit={(event) => void submit(event)}>
            <label htmlFor="admin-username">USERNAME</label>
            <input
              id="admin-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />
            <label htmlFor="admin-password">PASSWORD</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <button className="admin-button" type="submit" disabled={busy}>
              {busy ? 'CHECKING...' : 'ENTER ADMIN CENTER'}
            </button>
          </form>
        </Panel>
      </main>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="admin-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function localDateLabel(value: string) {
  if (!value) return 'Choose a date';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function parseFriendlyDate(value: string) {
  const match = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(value.trim());
  if (!match) return undefined;
  const [, day, month, year] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    parsed.getFullYear() !== Number(year) ||
    parsed.getMonth() !== Number(month) - 1 ||
    parsed.getDate() !== Number(day)
  )
    return undefined;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function jakartaIso(date: string, time: string, endOfDay = false) {
  if (!date) return undefined;
  return `${date}T${time || (endOfDay ? '23:59' : '00:00')}:00+07:00`;
}

function AdminDateTimeFields({
  idPrefix,
  label,
  date,
  time,
  onDateChange,
  onTimeChange,
  required = true,
  showTime = true,
}: {
  idPrefix: string;
  label: string;
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  required?: boolean;
  showTime?: boolean;
}) {
  const [dateDraft, setDateDraft] = useState(localDateLabel(date));

  useEffect(() => {
    setDateDraft(localDateLabel(date));
  }, [date]);

  return (
    <div className="admin-date-fields">
      <span className="admin-field-label">{label}</span>
      <div className={`admin-date-controls ${showTime ? '' : 'date-only'}`}>
        <label htmlFor={`${idPrefix}-date`}>DATE</label>
        <div className="admin-date-entry">
          <input
            id={`${idPrefix}-date`}
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            value={dateDraft === 'Choose a date' ? '' : dateDraft}
            onChange={(event) => {
              const value = event.target.value;
              setDateDraft(value);
              if (!value.trim()) onDateChange('');
              else {
                const parsed = parseFriendlyDate(value);
                if (parsed) onDateChange(parsed);
              }
            }}
            pattern="\\d{1,2}[/. -]\\d{1,2}[/. -]\\d{4}"
            aria-describedby={`${idPrefix}-hint`}
            required={required}
          />
          <input
            type="date"
            className="admin-native-date-picker"
            lang="id-ID"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            aria-label={`${label} calendar picker`}
          />
        </div>
        {showTime && (
          <>
            <label htmlFor={`${idPrefix}-time`}>TIME</label>
            <input
              id={`${idPrefix}-time`}
              type="time"
              value={time}
              onChange={(event) => onTimeChange(event.target.value)}
              aria-describedby={`${idPrefix}-hint`}
              required={required}
            />
          </>
        )}
      </div>
      <small id={`${idPrefix}-hint`} className="admin-field-hint">
        Easy format: {localDateLabel(date)} · 24-hour time
      </small>
    </div>
  );
}

function AdminConsole({
  session,
  onLogout,
}: {
  session: AdminSessionData;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [guilds, setGuilds] = useState<
    Awaited<ReturnType<typeof api.adminGuilds>>['data']['items']
  >([]);
  const [mappings, setMappings] = useState<AdminMappingData[]>([]);
  const [activities, setActivities] = useState<ActivityData[]>([]);
  const [quests, setQuests] = useState<
    Awaited<ReturnType<typeof api.adminQuests>>['data']['items']
  >([]);
  const [events, setEvents] = useState<
    Awaited<ReturnType<typeof api.adminEvents>>['data']['items']
  >([]);
  const [masterData, setMasterData] = useState<
    Awaited<ReturnType<typeof api.adminMasterData>>['data'] | null
  >(null);
  const [audit, setAudit] = useState<
    Array<{
      id: string;
      action: string;
      entity_type: string;
      result: string;
      occurred_at: string;
    }>
  >([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [csv, setCsv] = useState(
    'nik,nickname,status\nSYNTHETIC-NEW-001,RUNNER2,active',
  );
  const [preview, setPreview] = useState<{
    valid_count: number;
    error_count: number;
    errors: Array<Record<string, unknown>>;
  } | null>(null);
  const [athleteId, setAthleteId] = useState('');
  const [participantId, setParticipantId] = useState('');
  const [questName, setQuestName] = useState('');
  const [questType, setQuestType] = useState('DISTANCE');
  const [questTarget, setQuestTarget] = useState('1');
  const [questUnit, setQuestUnit] = useState('km');
  const [questRewardXp, setQuestRewardXp] = useState('10');
  const [questPeriod, setQuestPeriod] = useState('daily');
  const [questStartDate, setQuestStartDate] = useState('');
  const [questEndDate, setQuestEndDate] = useState('');
  const [eventName, setEventName] = useState('');
  const [eventStartDate, setEventStartDate] = useState('');
  const [eventStartTime, setEventStartTime] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [eventEndTime, setEventEndTime] = useState('');
  const [newNik, setNewNik] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newGuild, setNewGuild] = useState('');
  const canWrite = session.permissions.includes('participants.write');
  const canMap = session.permissions.includes('mapping.write');
  const load = useCallback(async () => {
    setError('');
    try {
      const [
        dash,
        people,
        maps,
        guildRows,
        rows,
        questRows,
        eventRows,
        masterRows,
        logs,
      ] = await Promise.all([
        api.adminDashboard(),
        api.adminParticipants(query, statusFilter),
        api.adminMappings(),
        api.adminGuilds(),
        api.adminActivities(),
        api.adminQuests(),
        api.adminEvents(),
        api.adminMasterData(),
        api.adminAudit(),
      ]);
      setDashboard(dash.data);
      setParticipants(people.data.items);
      setGuilds(guildRows.data.items);
      setMappings(maps.data.items);
      setActivities(rows.data.items);
      setQuests(questRows.data.items);
      setEvents(eventRows.data.items);
      setMasterData(masterRows.data);
      setAudit(logs.data.items);
    } catch (reason) {
      setError(messageOf(reason));
    }
  }, [query, statusFilter]);
  useEffect(() => {
    void load();
  }, [load]);
  async function previewImport() {
    try {
      setPreview((await api.adminPreviewImport('participants.csv', csv)).data);
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function commitImport() {
    try {
      await api.adminCommitImport('participants.csv', csv);
      setPreview(null);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function saveMapping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminMapAthlete({
        athlete_id: athleteId,
        participant_id: participantId,
        idempotency_key: `admin-map-${crypto.randomUUID()}`,
        confirmed: true,
      });
      setAthleteId('');
      setParticipantId('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await api.adminCreateParticipant({
        nik: newNik,
        nickname: newNickname,
        pin: newPin,
      });
      if (newGuild)
        await api.adminUpdateParticipant(result.data.participant.id, {
          guild_id: newGuild,
        });
      setNewNik('');
      setNewNickname('');
      setNewPin('');
      setNewGuild('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createGuild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateGuild({ name: newGuild });
      setNewGuild('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateQuest({
        name: questName,
        quest_type: questType,
        target_value: Number(questTarget),
        unit: questUnit,
        reward_xp: Number(questRewardXp),
        period_type: questPeriod,
        starts_at: jakartaIso(questStartDate, '00:00'),
        ends_at: jakartaIso(questEndDate, '23:59', true),
      });
      setQuestName('');
      setQuestStartDate('');
      setQuestEndDate('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await api.adminCreateEvent({
        name: eventName,
        starts_at: jakartaIso(eventStartDate, eventStartTime) || '',
        ends_at: jakartaIso(eventEndDate, eventEndTime, true) || '',
        count_for_streak: true,
      });
      setEventName('');
      setEventStartDate('');
      setEventStartTime('');
      setEventEndDate('');
      setEventEndTime('');
      setError(`Event created. QR token: ${result.data.qr_token}`);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function changeParticipantStatus(
    participantId: string,
    status: 'active' | 'inactive' | 'suspended',
  ) {
    try {
      await api.adminUpdateParticipant(participantId, { status });
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  const tabs: Array<[Tab, string]> = [
    ['dashboard', 'DASHBOARD'],
    ['participants', 'PARTICIPANTS'],
    ['import', 'BULK IMPORT'],
    ['mapping', 'STRAVA MAP'],
    ['activities', 'ACTIVITIES'],
    ['quests', 'QUESTS'],
    ['events', 'EVENTS / QR'],
    ['master-data', 'MASTER DATA'],
    ['audit', 'AUDIT'],
  ];
  return (
    <div className="admin-center">
      <div className="admin-shell">
        <header className="admin-topbar">
          <div>
            <p className="admin-kicker">ORA ADMIN CENTER</p>
            <h1>OPERATIONS CONSOLE</h1>
          </div>
          <div className="admin-session">
            <span>
              {session.actor} · {session.role}
            </span>
            <PixelButton secondary onClick={onLogout}>
              LOG OUT
            </PixelButton>
          </div>
        </header>
        <nav className="admin-tabs" aria-label="Admin navigation">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={tab === key ? 'selected' : ''}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        {error && <Status kind="error">{error}</Status>}
        <main className="admin-content">
          {tab === 'dashboard' && (
            <>
              <div className="admin-kpis">
                {dashboard && (
                  <>
                    <Kpi
                      label="ACTIVE PARTICIPANTS"
                      value={dashboard.active_participants}
                    />
                    <Kpi
                      label="ACTIVITIES"
                      value={dashboard.total_activities}
                    />
                    <Kpi
                      label="DISTANCE KM"
                      value={dashboard.total_distance_km.toFixed(1)}
                    />
                    <Kpi label="GUILDS" value={dashboard.guild_count} />
                  </>
                )}
              </div>
              <Panel title="SERVER STATUS" icon="level.png">
                <Status kind="empty">
                  Server-computed aggregates ·{' '}
                  {dashboard?.generated_at
                    ? new Date(dashboard.generated_at).toLocaleString()
                    : 'loading'}
                </Status>
              </Panel>
            </>
          )}
          {tab === 'participants' && (
            <Panel title="PARTICIPANT MANAGEMENT" icon="you.png">
              {canWrite && (
                <>
                  <form
                    className="admin-inline-form"
                    onSubmit={(event) => void createParticipant(event)}
                  >
                    <label htmlFor="new-nik">NIK</label>
                    <input
                      id="new-nik"
                      value={newNik}
                      onChange={(event) => setNewNik(event.target.value)}
                      required
                    />
                    <label htmlFor="new-nickname">NICKNAME</label>
                    <input
                      id="new-nickname"
                      value={newNickname}
                      onChange={(event) => setNewNickname(event.target.value)}
                      required
                    />
                    <label htmlFor="new-pin">PIN</label>
                    <input
                      id="new-pin"
                      type="password"
                      value={newPin}
                      onChange={(event) => setNewPin(event.target.value)}
                      minLength={4}
                      required
                    />
                    <label htmlFor="new-guild">GUILD</label>
                    <select
                      id="new-guild"
                      value={newGuild}
                      onChange={(event) => setNewGuild(event.target.value)}
                    >
                      <option value="">NO GUILD</option>
                      {guilds.map((guild) => (
                        <option key={guild.id} value={guild.id}>
                          {guild.display_name || guild.name}
                        </option>
                      ))}
                    </select>
                    <button className="admin-button" type="submit">
                      CREATE PARTICIPANT
                    </button>
                  </form>
                  <form
                    className="admin-inline-form"
                    onSubmit={(event) => void createGuild(event)}
                  >
                    <label htmlFor="create-guild">NEW GUILD</label>
                    <input
                      id="create-guild"
                      value={newGuild}
                      onChange={(event) => setNewGuild(event.target.value)}
                      required
                    />
                    <button className="admin-button" type="submit">
                      CREATE GUILD + DIVISION
                    </button>
                  </form>
                </>
              )}
              <form
                className="admin-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void load();
                }}
              >
                <label htmlFor="participant-search">SEARCH</label>
                <input
                  id="participant-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="NIK or nickname"
                />
                <label htmlFor="participant-status-filter">STATUS</label>
                <select
                  id="participant-status-filter"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="">ALL</option>
                  <option value="active">ACTIVE</option>
                  <option value="inactive">INACTIVE</option>
                  <option value="suspended">SUSPENDED</option>
                </select>
                <button className="admin-button" type="submit">
                  SEARCH
                </button>
              </form>
              <div className="admin-list">
                {participants.map((person) => (
                  <div className="admin-row" key={person.id}>
                    <strong>{person.nickname || 'UNNAMED'}</strong>
                    <span>
                      {person.nik_masked} · {person.guild || 'NO GUILD'} · LV{' '}
                      {person.current_level}
                    </span>
                    {canWrite ? (
                      <select
                        className={`admin-status-select ${person.status.toLowerCase()}`}
                        value={person.status.toLowerCase()}
                        aria-label={`Status ${person.nickname || person.nik_masked}`}
                        onChange={(event) =>
                          void changeParticipantStatus(
                            person.id,
                            event.target.value as
                              | 'active'
                              | 'inactive'
                              | 'suspended',
                          )
                        }
                      >
                        <option value="active">ACTIVE</option>
                        <option value="inactive">INACTIVE</option>
                        <option value="suspended">SUSPENDED</option>
                      </select>
                    ) : (
                      <span
                        className={`admin-status ${person.status.toLowerCase()}`}
                      >
                        {person.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          )}
          {tab === 'import' && (
            <Panel title="CSV / EXCEL IMPORT PREVIEW" icon="adventure.png">
              <p>
                Paste CSV content for preview. XLSX payloads are accepted by the
                API as base64.
              </p>
              <textarea
                className="admin-textarea"
                value={csv}
                onChange={(event) => setCsv(event.target.value)}
                aria-label="Participant CSV content"
              />
              <div className="admin-actions">
                <button
                  className="admin-button"
                  type="button"
                  onClick={() => void previewImport()}
                >
                  PREVIEW VALIDATION
                </button>
                {preview && canWrite && (
                  <button
                    className="admin-button"
                    type="button"
                    onClick={() => void commitImport()}
                    disabled={preview.error_count > 0}
                  >
                    COMMIT {preview.valid_count} ROWS
                  </button>
                )}
              </div>
              {preview && (
                <Status kind={preview.error_count ? 'error' : 'empty'}>
                  {preview.valid_count} valid · {preview.error_count} errors
                </Status>
              )}
            </Panel>
          )}
          {tab === 'mapping' && (
            <Panel title="STRAVA ATHLETE MAPPING" icon="guild.png">
              <Status kind="empty">
                {canMap
                  ? 'Mapping writes require explicit server-side permission.'
                  : 'Viewer mode: read-only mapping queue.'}
              </Status>
              {canMap && (
                <form
                  className="admin-inline-form"
                  onSubmit={(event) => void saveMapping(event)}
                >
                  <label htmlFor="athlete-id">ATHLETE ID</label>
                  <input
                    id="athlete-id"
                    value={athleteId}
                    onChange={(event) => setAthleteId(event.target.value)}
                    required
                  />
                  <label htmlFor="participant-id">PARTICIPANT PUBLIC ID</label>
                  <input
                    id="participant-id"
                    value={participantId}
                    onChange={(event) => setParticipantId(event.target.value)}
                    required
                  />
                  <button className="admin-button" type="submit">
                    SAVE MAP
                  </button>
                </form>
              )}
              {mappings.map((mapping) => (
                <div className="admin-row" key={mapping.id}>
                  <strong>{mapping.athlete_id}</strong>
                  <span>
                    {mapping.participant.nickname ||
                      mapping.participant.nik_masked}
                  </span>
                  <span>{mapping.mapped_by}</span>
                </div>
              ))}
            </Panel>
          )}
          {tab === 'activities' && (
            <Panel title="ACTIVITY MONITOR" icon="run.png">
              {activities.map((activity) => (
                <div className="admin-row" key={activity.id}>
                  <strong>{activity.distance_km.toFixed(2)} KM</strong>
                  <span>
                    {activity.source_system} · {activity.status}
                  </span>
                  <span>{new Date(activity.started_at).toLocaleString()}</span>
                </div>
              ))}
            </Panel>
          )}
          {tab === 'quests' && (
            <Panel title="QUEST AND REWARD CONFIGURATION" icon="quest.png">
              {session.permissions.includes('quests.write') && (
                <form
                  className="admin-inline-form"
                  onSubmit={(event) => void createQuest(event)}
                >
                  <label htmlFor="quest-name">QUEST NAME</label>
                  <input
                    id="quest-name"
                    value={questName}
                    onChange={(event) => setQuestName(event.target.value)}
                    required
                  />
                  <label htmlFor="quest-type">QUEST TYPE</label>
                  <select
                    id="quest-type"
                    value={questType}
                    onChange={(event) => setQuestType(event.target.value)}
                  >
                    {[
                      'DISTANCE',
                      'RUN_COUNT',
                      'TOTAL_RUNS',
                      'RUN_DAYS',
                      'SINGLE_RUN',
                      'DURATION',
                      'XP',
                      'STREAK',
                      'GUILD_DISTANCE',
                    ].map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="quest-target">TARGET</label>
                  <input
                    id="quest-target"
                    type="number"
                    min="0"
                    step="0.001"
                    value={questTarget}
                    onChange={(event) => setQuestTarget(event.target.value)}
                    required
                  />
                  <label htmlFor="quest-unit">UNIT</label>
                  <input
                    id="quest-unit"
                    value={questUnit}
                    onChange={(event) => setQuestUnit(event.target.value)}
                    required
                  />
                  <label htmlFor="quest-reward">REWARD XP</label>
                  <input
                    id="quest-reward"
                    type="number"
                    min="0"
                    value={questRewardXp}
                    onChange={(event) => setQuestRewardXp(event.target.value)}
                    required
                  />
                  <label htmlFor="quest-period">PERIOD</label>
                  <select
                    id="quest-period"
                    value={questPeriod}
                    onChange={(event) => setQuestPeriod(event.target.value)}
                  >
                    <option value="daily">DAILY</option>
                    <option value="weekly">WEEKLY</option>
                    <option value="monthly">MONTHLY</option>
                  </select>
                  <AdminDateTimeFields
                    idPrefix="quest-start"
                    label="START DATE (OPTIONAL)"
                    date={questStartDate}
                    time="00:00"
                    onDateChange={setQuestStartDate}
                    onTimeChange={() => undefined}
                    required={false}
                    showTime={false}
                  />
                  <AdminDateTimeFields
                    idPrefix="quest-end"
                    label="END DATE (OPTIONAL)"
                    date={questEndDate}
                    time="23:59"
                    onDateChange={setQuestEndDate}
                    onTimeChange={() => undefined}
                    required={false}
                    showTime={false}
                  />
                  <button className="admin-button" type="submit">
                    CREATE QUEST
                  </button>
                </form>
              )}
              {quests.map((quest) => (
                <div className="admin-row" key={quest.id}>
                  <strong>{quest.name}</strong>
                  <span>
                    {quest.quest_type} · {quest.target_value} {quest.unit}
                  </span>
                  <span>
                    {quest.reward_xp} XP - {quest.period_type}
                    {quest.starts_at
                      ? ` - ${new Date(quest.starts_at).toLocaleDateString('id-ID')}`
                      : ''}
                  </span>
                </div>
              ))}
            </Panel>
          )}
          {tab === 'events' && (
            <Panel title="EVENTS AND QR ATTENDANCE" icon="location.png">
              {session.permissions.includes('events.write') && (
                <form
                  className="admin-inline-form"
                  onSubmit={(event) => void createEvent(event)}
                >
                  <label htmlFor="event-name">EVENT NAME</label>
                  <input
                    id="event-name"
                    value={eventName}
                    onChange={(event) => setEventName(event.target.value)}
                    required
                  />
                  <AdminDateTimeFields
                    idPrefix="event-start"
                    label="START"
                    date={eventStartDate}
                    time={eventStartTime}
                    onDateChange={setEventStartDate}
                    onTimeChange={setEventStartTime}
                  />
                  <AdminDateTimeFields
                    idPrefix="event-end"
                    label="END"
                    date={eventEndDate}
                    time={eventEndTime}
                    onDateChange={setEventEndDate}
                    onTimeChange={setEventEndTime}
                  />
                  <button className="admin-button" type="submit">
                    CREATE EVENT + QR
                  </button>
                </form>
              )}
              {events.map((item) => (
                <div className="admin-row" key={item.id}>
                  <strong>{item.name}</strong>
                  <span>{new Date(item.starts_at).toLocaleString()}</span>
                  <span>{item.status}</span>
                </div>
              ))}
            </Panel>
          )}
          {tab === 'master-data' && (
            <>
              <Panel title="LEVEL MASTER" icon="level.png">
                {masterData?.levels.map((item) => (
                  <div className="admin-row" key={item.level}>
                    <strong>
                      LV {item.level} · {item.name}
                    </strong>
                    <span>{item.required_total_xp} XP required</span>
                  </div>
                ))}
              </Panel>
              <Panel title="APPLICATION CONFIGURATION" icon="lock.png">
                {masterData?.configurations.map((item) => (
                  <div
                    className="admin-row"
                    key={`${item.key}-${item.version}`}
                  >
                    <strong>{item.key}</strong>
                    <span>{item.value}</span>
                    <span>
                      v{item.version} · {item.data_type}
                    </span>
                  </div>
                ))}
              </Panel>
              <Panel title="ATTENDANCE REWARD RULES" icon="adventure.png">
                {masterData?.attendance_rewards.map((item) => (
                  <div className="admin-row" key={item.id}>
                    <strong>{item.reward_type}</strong>
                    <span>
                      {item.event_name || 'GLOBAL'} · milestone {item.milestone}
                    </span>
                    <span>{item.xp_delta} XP</span>
                  </div>
                ))}
              </Panel>
            </>
          )}
          {tab === 'audit' && (
            <Panel title="AUDIT HISTORY" icon="trophy.png">
              {audit.map((item) => (
                <div className="admin-row" key={item.id}>
                  <strong>{item.action}</strong>
                  <span>
                    {item.entity_type} · {item.result}
                  </span>
                  <span>{new Date(item.occurred_at).toLocaleString()}</span>
                </div>
              ))}
            </Panel>
          )}
        </main>
      </div>
    </div>
  );
}

export default function AdminApplication() {
  const [session, setSession] = useState<AdminSessionData | null | undefined>(
    undefined,
  );
  useEffect(() => {
    api
      .adminMe()
      .then((result) => setSession(result.data))
      .catch(() => setSession(null));
  }, []);
  function logout() {
    void api.adminLogout().finally(() => setSession(null));
  }
  if (session === undefined)
    return (
      <div className="admin-center">
        <Status kind="loading">Loading admin session...</Status>
      </div>
    );
  return session ? (
    <AdminConsole session={session} onLogout={logout} />
  ) : (
    <AdminLogin onLogin={setSession} />
  );
}
