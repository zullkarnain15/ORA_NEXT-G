import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { api } from './api';
import type { AdminGameplaySettings, GameplaySettingField } from './types';
import { PixelDialog } from './ui/Pixel';

type GameplaySettingsProps = {
  settings: AdminGameplaySettings | null;
  canWrite: boolean;
  onSaved: () => Promise<void> | void;
};

type GameplayForm = {
  xpPerKm: string;
  minimumValidRunDistanceKm: string;
  gameplayCutoffDate: string;
  ocrDailySubmissionLimit: string;
  nicknameMinLength: string;
  nicknameMaxLength: string;
  nicknameAllowSpaces: boolean;
  nicknameAllowNumbers: boolean;
};

function formFromSettings(settings: AdminGameplaySettings): GameplayForm {
  return {
    xpPerKm: String(settings.experience_rules.xp_per_km.value ?? ''),
    minimumValidRunDistanceKm: String(
      settings.activity_requirements.minimum_valid_run_distance_km.value ?? '',
    ),
    gameplayCutoffDate: String(
      settings.activity_requirements.gameplay_cutoff_date.value ?? '',
    ),
    ocrDailySubmissionLimit: String(
      settings.activity_requirements.ocr_daily_submission_limit.value ?? '',
    ),
    nicknameMinLength: String(settings.adventurer_settings.min_length),
    nicknameMaxLength: String(settings.adventurer_settings.max_length),
    nicknameAllowSpaces: settings.adventurer_settings.allow_spaces,
    nicknameAllowNumbers: settings.adventurer_settings.allow_numbers,
  };
}

function numberValue(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function SettingField({
  id,
  label,
  field,
  value,
  onChange,
  canWrite,
  min = 0,
  max,
  step = '0.1',
}: {
  id: string;
  label: string;
  field: GameplaySettingField;
  value: string;
  onChange: (value: string) => void;
  canWrite: boolean;
  min?: number;
  max?: number;
  step?: string;
}) {
  return (
    <div className="admin-setting-card">
      <label htmlFor={id}>{label}</label>
      <div className="admin-setting-input-row">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={!canWrite || !field.editable}
          required
        />
        <span className="admin-setting-unit">{field.unit}</span>
      </div>
      <p>{field.description}</p>
      {!field.active && <span className="admin-setting-state">NOT ACTIVE</span>}
      {!canWrite && field.active && (
        <span className="admin-setting-state">READ ONLY</span>
      )}
    </div>
  );
}

function InactiveField({
  label,
  field,
}: {
  label: string;
  field: GameplaySettingField;
}) {
  return (
    <div className="admin-setting-card admin-setting-card-inactive">
      <div className="admin-setting-label">{label}</div>
      <div className="admin-setting-input-row">
        <output>—</output>
        <span className="admin-setting-unit">{field.unit}</span>
      </div>
      <p>{field.description}</p>
      <span className="admin-setting-state">NOT ACTIVE</span>
    </div>
  );
}

function DateSettingField({
  id,
  label,
  field,
  value,
  onChange,
  canWrite,
}: {
  id: string;
  label: string;
  field: GameplaySettingField;
  value: string;
  onChange: (value: string) => void;
  canWrite: boolean;
}) {
  return (
    <div className="admin-setting-card">
      <label htmlFor={id}>{label}</label>
      <div className="admin-setting-input-row">
        <input
          id={id}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={!canWrite || !field.editable}
          required
        />
        <span className="admin-setting-unit">{field.unit}</span>
      </div>
      <p>{field.description}</p>
      {!field.active && <span className="admin-setting-state">NOT ACTIVE</span>}
      {!canWrite && field.active && (
        <span className="admin-setting-state">READ ONLY</span>
      )}
    </div>
  );
}

export function GameplaySettings({
  settings,
  canWrite,
  onSaved,
}: GameplaySettingsProps) {
  const [form, setForm] = useState<GameplayForm | null>(
    settings ? formFromSettings(settings) : null,
  );
  const [previewDistance, setPreviewDistance] = useState('5');
  const [preview, setPreview] = useState<{
    xp_awarded: number;
    raw_xp: string;
    formula: string;
  } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recalculationPreview, setRecalculationPreview] = useState<
    Awaited<ReturnType<typeof api.adminPreviewGameplayRecalculation>>['data'] | null
  >(null);
  const [recalculationBusy, setRecalculationBusy] = useState(false);
  const [showRecalculationConfirmation, setShowRecalculationConfirmation] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (settings) setForm(formFromSettings(settings));
  }, [settings]);

  const previewRate = useMemo(
    () => (form ? numberValue(form.xpPerKm) : null),
    [form],
  );
  useEffect(() => {
    const distance = numberValue(previewDistance);
    if (
      distance === null ||
      previewRate === null ||
      distance < 0 ||
      previewRate < 0
    ) {
      setPreview(null);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setPreviewBusy(true);
      void api
        .adminPreviewGameplayXp({
          distance_km: distance,
          xp_per_km: previewRate,
        })
        .then((result) => {
          if (!cancelled) setPreview(result.data);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        })
        .finally(() => {
          if (!cancelled) setPreviewBusy(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [previewDistance, previewRate]);

  if (!settings || !form) {
    return (
      <div className="admin-settings-empty">
        Gameplay settings are loading...
      </div>
    );
  }
  const currentForm = form;

  function update(field: keyof GameplayForm, value: string | boolean) {
    setForm((current) => (current ? { ...current, [field]: value } : current));
    setRecalculationPreview(null);
    setShowRecalculationConfirmation(false);
    setFeedback(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const xpPerKm = numberValue(currentForm.xpPerKm);
    const minimumDistance = numberValue(currentForm.minimumValidRunDistanceKm);
    const ocrLimit = numberValue(currentForm.ocrDailySubmissionLimit);
    const minLength = numberValue(currentForm.nicknameMinLength);
    const maxLength = numberValue(currentForm.nicknameMaxLength);
    const cutoffDate = currentForm.gameplayCutoffDate;
    if (
      xpPerKm === null ||
      minimumDistance === null ||
      ocrLimit === null ||
      minLength === null ||
      maxLength === null ||
      !Number.isInteger(ocrLimit) ||
      !Number.isInteger(minLength) ||
      !Number.isInteger(maxLength) ||
      minLength < 1 ||
      maxLength < minLength ||
      ocrLimit < 1 ||
      ocrLimit > 100 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)
    ) {
      setFeedback({
        kind: 'error',
        message: 'Periksa angka dan pastikan batas nickname tidak terbalik.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await api.adminSaveGameplaySettings({
        xp_per_km: xpPerKm,
        minimum_valid_run_distance_km: minimumDistance,
        gameplay_cutoff_date: cutoffDate,
        ocr_daily_submission_limit: ocrLimit,
        nickname_min_length: minLength,
        nickname_max_length: maxLength,
        nickname_allow_spaces: currentForm.nicknameAllowSpaces,
        nickname_allow_numbers: currentForm.nicknameAllowNumbers,
      });
      setFeedback({ kind: 'success', message: 'Gameplay settings saved.' });
      setRecalculationPreview(null);
      setShowRecalculationConfirmation(false);
      await onSaved();
    } catch (reason) {
      setFeedback({
        kind: 'error',
        message:
          reason instanceof Error
            ? reason.message
            : 'Unable to save gameplay settings.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function previewRecalculation() {
    if (!canWrite || !currentForm.gameplayCutoffDate) return;
    setRecalculationBusy(true);
    setFeedback(null);
    try {
      const result = await api.adminPreviewGameplayRecalculation(
        currentForm.gameplayCutoffDate,
      );
      setRecalculationPreview(result.data);
    } catch (reason) {
      setFeedback({
        kind: 'error',
        message: reason instanceof Error ? reason.message : 'Unable to preview recalculation.',
      });
    } finally {
      setRecalculationBusy(false);
    }
  }

  async function recalculateGameplay() {
    if (!recalculationPreview) return;
    setRecalculationBusy(true);
    setFeedback(null);
    try {
      const result = await api.adminRecalculateGameplay(
        recalculationPreview.cutoff_date,
        recalculationPreview.preview_fingerprint,
      );
      setShowRecalculationConfirmation(false);
      setRecalculationPreview(null);
      setFeedback({
        kind: 'success',
        message: `Gameplay recalculated: ${String(result.data.activities_affected ?? 0)} activities updated.`,
      });
      await onSaved();
    } catch (reason) {
      setShowRecalculationConfirmation(false);
      setFeedback({
        kind: 'error',
        message: reason instanceof Error ? reason.message : 'Unable to recalculate gameplay.',
      });
    } finally {
      setRecalculationBusy(false);
    }
  }

  const exampleNames = ['Dark Knight', 'Sky Runner', 'Lord Zull', 'Runner 007'];
  return (
    <form
      className="admin-gameplay-settings"
      onSubmit={(event) => void save(event)}
    >
      <div className="admin-settings-intro">
        <div>
          <p className="admin-kicker">MASTER DATA / GAMEPLAY SETTINGS</p>
          <h2>Gameplay Settings</h2>
          <p>
            Atur aturan yang benar-benar digunakan backend tanpa menyentuh XP
            historis, quest, season, atau reward yang sudah tercatat.
          </p>
        </div>
        {!canWrite && <span className="admin-setting-state">READ ONLY</span>}
      </div>

      <section
        className="admin-settings-section"
        aria-labelledby="experience-rules-title"
      >
        <div className="admin-settings-section-heading">
          <h3 id="experience-rules-title">EXPERIENCE RULES</h3>
          <span>XP calculation tetap mengikuti formula backend.</span>
        </div>
        <div className="admin-settings-grid">
          <SettingField
            id="gameplay-xp-per-km"
            label="XP per Kilometer"
            field={settings.experience_rules.xp_per_km}
            value={form.xpPerKm}
            onChange={(value) => update('xpPerKm', value)}
            canWrite={canWrite}
            min={0}
            step="0.1"
          />
          <InactiveField
            label="Daily Base XP Cap"
            field={settings.experience_rules.daily_base_xp_cap}
          />
        </div>
        <div className="admin-settings-preview" aria-live="polite">
          <div>
            <h4>LIVE XP CALCULATION PREVIEW</h4>
            <p>
              Masukkan jarak untuk melihat hasil aktual: distance × XP/km,
              dibulatkan HALF_UP.
            </p>
          </div>
          <label htmlFor="gameplay-preview-distance">
            TEST DISTANCE
            <div className="admin-setting-input-row">
              <input
                id="gameplay-preview-distance"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={previewDistance}
                onChange={(event) => setPreviewDistance(event.target.value)}
              />
              <span className="admin-setting-unit">KM</span>
            </div>
          </label>
          <div className="admin-preview-result">
            {previewBusy ? 'CALCULATING...' : `${preview?.xp_awarded ?? 0} XP`}
            <span>
              {preview
                ? `${preview.raw_xp} raw XP → ${preview.xp_awarded} XP`
                : 'Enter a valid distance'}
            </span>
          </div>
        </div>
      </section>

      <section
        className="admin-settings-section"
        aria-labelledby="activity-requirements-title"
      >
        <div className="admin-settings-section-heading">
          <h3 id="activity-requirements-title">ACTIVITY REQUIREMENTS</h3>
          <span>Feature limit dan quest threshold yang aktif.</span>
        </div>
        <div className="admin-settings-grid">
          <SettingField
            id="gameplay-min-valid-run"
            label="Minimum Valid Run Distance"
            field={settings.activity_requirements.minimum_valid_run_distance_km}
            value={form.minimumValidRunDistanceKm}
            onChange={(value) => update('minimumValidRunDistanceKm', value)}
            canWrite={canWrite}
            min={0}
            step="0.1"
          />
          <DateSettingField
            id="gameplay-cutoff-date"
            label="Gameplay Cut-off Date"
            field={settings.activity_requirements.gameplay_cutoff_date}
            value={form.gameplayCutoffDate}
            onChange={(value) => update('gameplayCutoffDate', value)}
            canWrite={canWrite}
          />
          <InactiveField
            label="Minimum Distance to Earn XP"
            field={settings.activity_requirements.minimum_distance_to_earn_xp}
          />
          <SettingField
            id="gameplay-ocr-limit"
            label="OCR Daily Submission Limit"
            field={settings.activity_requirements.ocr_daily_submission_limit}
            value={form.ocrDailySubmissionLimit}
            onChange={(value) => update('ocrDailySubmissionLimit', value)}
            canWrite={canWrite}
            min={1}
            max={100}
            step="1"
          />
        </div>
      </section>

      <section
        className="admin-settings-section admin-recalculation-section"
        aria-labelledby="gameplay-recalculation-title"
      >
        <div className="admin-settings-section-heading">
          <h3 id="gameplay-recalculation-title">RECALCULATE GAMEPLAY</h3>
          <span>Manual only; saving the date never recalculates automatically.</span>
        </div>
        <p className="admin-recalculation-help">
          Activities before the cut-off stay in Activity History but do not contribute to XP,
          quests, gameplay distance, season, guild, or leaderboard metrics after recalculation.
        </p>
        <div className="admin-recalculation-actions">
          <button
            className="admin-button secondary"
            type="button"
            disabled={!canWrite || recalculationBusy || !currentForm.gameplayCutoffDate}
            onClick={() => void previewRecalculation()}
          >
            {recalculationBusy ? 'PREVIEWING...' : 'PREVIEW IMPACT'}
          </button>
          {recalculationPreview && (
            <button
              className="admin-button danger"
              type="button"
              disabled={!canWrite || recalculationBusy}
              onClick={() => setShowRecalculationConfirmation(true)}
            >
              RECALCULATE GAMEPLAY
            </button>
          )}
        </div>
        {recalculationPreview && (
          <div className="admin-recalculation-preview" aria-live="polite">
            <strong>PREVIEW · CUTOFF {recalculationPreview.cutoff_date}</strong>
            <span>
              Activities: {recalculationPreview.activities_affected} affected · Participants:{' '}
              {recalculationPreview.participants_affected}
            </span>
            <span>
              Eligible: {recalculationPreview.gameplay_eligible_activities.current} →{' '}
              {recalculationPreview.gameplay_eligible_activities.after} · History Only:{' '}
              {recalculationPreview.history_only_activities.current} →{' '}
              {recalculationPreview.history_only_activities.after}
            </span>
            <span>
              XP delta: {recalculationPreview.permanent_xp_delta} · Distance delta:{' '}
              {recalculationPreview.gameplay_distance_delta_km} KM
            </span>
            <span>
              Season XP delta: {String(recalculationPreview.season_xp_delta)} · Level changes:{' '}
              {recalculationPreview.level_changes}
            </span>
          </div>
        )}
      </section>

      <section
        className="admin-settings-section"
        aria-labelledby="adventurer-settings-title"
      >
        <div className="admin-settings-section-heading">
          <h3 id="adventurer-settings-title">ADVENTURER SETTINGS</h3>
          <span>{settings.adventurer_settings.description}</span>
        </div>
        <div className="admin-settings-grid">
          <SettingField
            id="nickname-min-length"
            label="Minimum Nickname Length"
            field={{
              value: form.nicknameMinLength,
              active: true,
              editable: true,
              unit: 'CHARACTERS',
              description:
                'Default 3 karakter untuk nickname baru atau yang diubah.',
            }}
            value={form.nicknameMinLength}
            onChange={(value) => update('nicknameMinLength', value)}
            canWrite={canWrite}
            min={1}
            max={64}
            step="1"
          />
          <SettingField
            id="nickname-max-length"
            label="Maximum Nickname Length"
            field={{
              value: form.nicknameMaxLength,
              active: true,
              editable: true,
              unit: 'CHARACTERS',
              description: 'Rekomendasi default 16 karakter.',
            }}
            value={form.nicknameMaxLength}
            onChange={(value) => update('nicknameMaxLength', value)}
            canWrite={canWrite}
            min={1}
            max={64}
            step="1"
          />
        </div>
        <div className="admin-settings-toggles">
          <label className="admin-toggle-row">
            <input
              type="checkbox"
              checked={form.nicknameAllowSpaces}
              onChange={(event) =>
                update('nicknameAllowSpaces', event.target.checked)
              }
              disabled={!canWrite}
            />
            <span>
              <strong>Allow Spaces</strong>
              <small>Dark Knight dan Sky Runner diperbolehkan.</small>
            </span>
          </label>
          <label className="admin-toggle-row">
            <input
              type="checkbox"
              checked={form.nicknameAllowNumbers}
              onChange={(event) =>
                update('nicknameAllowNumbers', event.target.checked)
              }
              disabled={!canWrite}
            />
            <span>
              <strong>Allow Numbers</strong>
              <small>Runner 007 diperbolehkan.</small>
            </span>
          </label>
        </div>
        <div className="admin-nickname-preview">
          <h4>NICKNAME PREVIEW</h4>
          <div className="admin-nickname-preview-list">
            {exampleNames.map((name) => {
              const normalized = name.replace(/\s+/g, ' ').trim().toUpperCase();
              const validLength =
                normalized.length >= Number(form.nicknameMinLength) &&
                normalized.length <= Number(form.nicknameMaxLength);
              const validSpaces =
                form.nicknameAllowSpaces || !normalized.includes(' ');
              const validNumbers =
                form.nicknameAllowNumbers || !/[0-9]/.test(normalized);
              const valid = validLength && validSpaces && validNumbers;
              return (
                <span className={valid ? 'valid' : 'invalid'} key={name}>
                  {normalized} · {valid ? 'VALID' : 'BLOCKED'}
                </span>
              );
            })}
          </div>
          <p>
            Spasi awal, akhir, dan spasi berulang dinormalisasi. Emoji dan
            simbol khusus selalu ditolak. Nickname existing tidak divalidasi
            ulang secara retroaktif.
          </p>
        </div>
      </section>

      {feedback && (
        <div
          className={`admin-settings-feedback ${feedback.kind}`}
          role="status"
          aria-live="polite"
        >
          {feedback.message}
        </div>
      )}
      <div className="admin-settings-actions">
        <span>
          Save Settings hanya menyimpan aturan baru. Jalankan Preview lalu Recalculate untuk
          menerapkannya ke activity yang sudah ada.
        </span>
        <button
          className="admin-button"
          type="submit"
          disabled={!canWrite || saving}
        >
          {saving ? 'SAVING...' : 'SAVE CHANGES'}
        </button>
      </div>
      {showRecalculationConfirmation && recalculationPreview && (
        <PixelDialog
          title="CONFIRM GAMEPLAY RECALCULATION"
          onClose={() => setShowRecalculationConfirmation(false)}
        >
          <p>
            This will update activity gameplay contributions using the previewed cut-off date.
            Activity History and non-activity rewards will be preserved.
          </p>
          <div className="admin-dialog-actions">
            <button
              className="admin-button secondary"
              type="button"
              disabled={recalculationBusy}
              onClick={() => setShowRecalculationConfirmation(false)}
            >
              CANCEL
            </button>
            <button
              className="admin-button danger"
              type="button"
              disabled={recalculationBusy}
              onClick={() => void recalculateGameplay()}
            >
              {recalculationBusy ? 'RECALCULATING...' : 'CONFIRM RECALCULATE'}
            </button>
          </div>
        </PixelDialog>
      )}
    </form>
  );
}
