"use client";

import { useSettingsStore } from "@/store/useSettingsStore";
import { useEffectsMode } from "@/components/layout/EffectsController";
import { Select } from "@/components/ui/Select";
import { InfoTip } from "@/components/ui/InfoTip";
import { formatClock } from "@/lib/calc";
import { isNativeApp } from "@/lib/native/files";
import { BackupSection } from "./BackupSection";
import { DataPortabilityCard } from "./DataPortabilityCard";
import { StorageSection } from "./StorageSection";
import { DeleteDataSection } from "./DeleteDataSection";
import { SyncSection } from "./SyncSection";
import { WorkoutReminderSettings } from "./WorkoutReminderSettings";
import { LocationsSection } from "./LocationsSection";
import { LiveStatusSetting } from "./LiveStatusSetting";
import { NotificationAccess } from "./NotificationAccess";
import { RestAlertSetting } from "./RestAlertSetting";
import { AppPermissionsSection } from "./AppPermissions";
import { Choice, Toggle } from "./controls";
import { AppearanceSettings } from "./AppearanceSettings";
import { useT } from "@/i18n";
import { LANGUAGE_LABEL, THEME_LABEL } from "./labels";
import { playSetComplete } from "@/lib/sound-effects";
import { hapticLock } from "@/lib/haptics";

const REST_OPTIONS = [30, 45, 60, 90, 120, 150, 180, 240, 300];

export { LANGUAGE_LABEL, THEME_LABEL };

/** Language, theme, units, and where the week begins. */
export function GeneralSection() {
  const s = useSettingsStore();
  const t = useT();
  const effects = useEffectsMode();
  return (
    <div className="flex flex-col gap-5">
      <Choice
        name="language"
        label={t("Language")}
        info={t("Follows your phone's language.")}
        value={s.language}
        options={(["auto", "en", "id"] as const).map((v) => ({ value: v, label: v === "auto" ? t(LANGUAGE_LABEL[v]) : LANGUAGE_LABEL[v] }))}
        onChange={(language) => s.update({ language })}
      />
      <Choice
        name="theme"
        label={t("Theme")}
        info={t("System follows your phone's light or dark mode.")}
        value={s.theme}
        options={(["system", "dark", "light"] as const).map((v) => ({ value: v, label: t(THEME_LABEL[v]) }))}
        onChange={(theme) => s.update({ theme })}
      />
      <AppearanceSettings />
      <Toggle id="reduce-motion" label={t("Reduce motion")} info={t("Limit movement without changing your theme.")}
        checked={s.reduceMotion} onChange={v => s.update({ reduceMotion: v })} />
      <Toggle id="recent-workouts" label={t("Recent workouts")} info={t("Show recent workouts on Home.")}
        checked={s.showRecent} onChange={v => s.update({ showRecent: v })} />
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="weekly-goal" className="text-sm font-semibold">{t("Weekly challenge")}</label>
        <Select id="weekly-goal" value={s.weeklyGoal} onChange={weeklyGoal => s.update({ weeklyGoal })}
          options={[0,1,2,3,4,5,6,7].map(value => ({ value, label: value ? t.n(value, "{n} training day", "{n} training days") : t("Off") }))} />
      </div>
      <Choice
        name="effects"
        label={t("Visual effects")}
        info={t(
          "Lite saves battery: no glass, no decorative motion. Auto picks it on slower phones.",
        )}
        value={s.visualEffects}
        options={(["auto", "full", "lite"] as const).map((v) => ({
          value: v,
          label: v === "auto" ? t("Auto ({mode})", { mode: effects === "full" ? t("Full") : t("Lite") }) : v === "full" ? t("Full") : t("Lite"),
        }))}
        onChange={(visualEffects) => s.update({ visualEffects })}
      />
      <Choice
        name="unit"
        label={t("Weight unit")}
        info={t("Stored in kg; this only changes what you see and type.")}
        value={s.weightUnit}
        options={(["kg", "lbs"] as const).map((u) => ({ value: u, label: u }))}
        onChange={(weightUnit) => s.update({ weightUnit })}
      />
      <div className="flex items-center justify-between gap-3">
        <InfoTip
          title={
            <label htmlFor="first-day" className="text-sm font-semibold">
              {t("Week starts on")}
            </label>
          }
          name={t("week start")}
        >
          {t("Where weekly charts, streaks and this week's figures begin.")}
        </InfoTip>
        <Select
          id="first-day"
          value={s.firstDayOfWeek}
          onChange={(firstDayOfWeek: 0 | 1) => s.update({ firstDayOfWeek })}
          options={[
            { value: 1, label: t("Monday") },
            { value: 0, label: t("Sunday") },
          ]}
          className="!text-base"
        />
      </div>
    </div>
  );
}

/** Rest, the logger's columns, and sounds. */
export function WorkoutSection() {
  const s = useSettingsStore();
  const t = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <InfoTip
          title={
            <label htmlFor="default-rest" className="text-sm font-semibold">
              {t("Default rest")}
            </label>
          }
          name={t("default rest")}
        >
          {t("Default rest for new exercises.")}
        </InfoTip>
        <Select
          id="default-rest"
          value={s.defaultRestSeconds}
          onChange={(defaultRestSeconds) => s.update({ defaultRestSeconds })}
          options={REST_OPTIONS.map((r) => ({ value: r, label: formatClock(r) }))}
          className="!text-base"
        />
      </div>
      <Toggle
        id="show-rpe"
        label={t("RPE column")}
        info={t("How hard each set felt, 1 to 10.")}
        checked={s.showRpe}
        onChange={(v) => s.update({ showRpe: v })}
      />
      <Toggle
        id="tap-feedback"
        label={t("Sounds & vibration")}
        info={t("Soft clicks and vibration as you log. Your music keeps playing.")}
        checked={s.tapFeedback}
        onChange={(v) => {
          s.update({ tapFeedback: v });
          // Let the lifter hear what was switched on.
          if (v) {
            playSetComplete();
            if (s.tapVibration) hapticLock();
          }
        }}
      />
      {s.tapFeedback && <Toggle id="tap-vibration" label={t("Workout vibration")}
        info={t("Turn off vibration for taps and sets. Rest alerts stay separate.")}
        checked={s.tapVibration} onChange={v => s.update({ tapVibration: v })} />}
    </div>
  );
}

/** Each gym's name, bar and plates, and where it is; its own page since the list grows. */
export function GymsSection() {
  return <LocationsSection />;
}

/**
 * Everything that rings or shows outside the app: access asked for once on top, then the end of
 * a rest, the live status, and the weekly reminders.
 */
export function NotificationsSection() {
  return (
    <div className="flex flex-col gap-5">
      <NotificationAccess />
      <RestAlertSetting />
      <LiveStatusSetting />
      <div id="schedule" className="scroll-mt-16">
        <WorkoutReminderSettings />
      </div>
      {isNativeApp() && (
        <div className="border-t border-line pt-5">
          <AppPermissionsSection kinds={["camera", "location"]} />
        </div>
      )}
    </div>
  );
}

/** Cloud backup, the backup file, importing from other apps, what the phone keeps, and deleting it. */
export function DataSection() {
  return (
    <div className="flex flex-col gap-5">
      <div id="sync" className="scroll-mt-16">
        <SyncSection />
      </div>
      <div className="border-t border-line pt-5">
        <BackupSection />
      </div>
      <div className="border-t border-line pt-5">
        <DataPortabilityCard />
      </div>
      <div className="border-t border-line pt-5">
        <StorageSection />
      </div>
      <div className="border-t border-line pt-5">
        <DeleteDataSection />
      </div>
    </div>
  );
}
