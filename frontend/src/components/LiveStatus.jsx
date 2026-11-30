import React from 'react';
import {
  Activity,
  AlertOctagon,
  Battery,
  CheckCircle2,
  Radio,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Wifi,
  WifiOff,
} from 'lucide-react';

function EventBadge({ type }) {
  switch (type) {
    case 'MALE_ENTRY':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
          <UserX className="w-3.5 h-3.5" />
          MALE ENTRY
        </span>
      );
    case 'FEMALE_ENTRY':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <UserCheck className="w-3.5 h-3.5" />
          FEMALE ENTRY
        </span>
      );
    case 'TAMPER':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
          <ShieldAlert className="w-3.5 h-3.5" />
          TAMPER
        </span>
      );
    case 'DEVICE_OFFLINE':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          <WifiOff className="w-3.5 h-3.5" />
          OFFLINE
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <Activity className="w-3.5 h-3.5" />
          {type.replace('_', ' ')}
        </span>
      );
  }
}

export default function LiveStatus({
  devices = [],
  stats,
  liveEvents = [],
  activeAlert,
  onOpenAlert,
  loading,
}) {
  const primaryDevice = devices[0];
  const isDanger = Boolean(activeAlert);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-36 rounded-3xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-20 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Big Status Card */}
      <section
        aria-live="assertive"
        onClick={() => isDanger && onOpenAlert?.(activeAlert)}
        className={`rounded-3xl p-5 sm:p-7 border-2 shadow-lg transition ${
          isDanger
            ? 'bg-red-600 text-white border-red-300 animate-pulse cursor-pointer'
            : 'bg-emerald-600 text-white border-emerald-400/50'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-white/15 shrink-0">
              {isDanger ? (
                <AlertOctagon className="w-9 h-9" />
              ) : (
                <ShieldCheck className="w-9 h-9" />
              )}
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest opacity-90">
                {isDanger ? 'IMMEDIATE ACTION REQUIRED' : 'ENTRANCE MONITOR STATUS'}
              </div>
              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                {isDanger
                  ? activeAlert.event_type === 'TAMPER'
                    ? 'ALERT: DEVICE TAMPER DETECTED'
                    : 'ALERT: UNAUTHORIZED MALE ENTRY'
                  : 'ALL CLEAR'}
              </h1>
              <p className="text-sm opacity-90 mt-1">
                {isDanger
                  ? `${activeAlert.location_name} · ${new Date(
                      activeAlert.timestamp
                    ).toLocaleTimeString()} · Confidence ${Math.round(
                      (activeAlert.confidence ?? 1) * 100
                    )}%`
                  : `${primaryDevice?.location_name || 'Main Entrance'} · No unauthorized entries`}
              </p>
            </div>
          </div>

          {isDanger && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenAlert?.(activeAlert);
              }}
              className="px-5 py-3 rounded-2xl bg-white text-red-700 font-bold text-sm shadow-md hover:bg-red-50 transition shrink-0"
            >
              Respond Now
            </button>
          )}
        </div>
      </section>

      {/* 2. Device Health Strip */}
      {primaryDevice ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  primaryDevice.status === 'online' ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span>{primaryDevice.location_name}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 uppercase font-bold">
                {primaryDevice.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Battery className="w-4 h-4 text-emerald-500" />
                {primaryDevice.battery_pct}%
              </span>
              <span className="inline-flex items-center gap-1 uppercase font-medium">
                {primaryDevice.network === 'wifi' ? (
                  <Wifi className="w-4 h-4 text-sky-500" />
                ) : (
                  <Radio className="w-4 h-4 text-amber-500" />
                )}
                {primaryDevice.network}
              </span>
              <span>
                PIR: <strong>{primaryDevice.pir_active ? 'Triggered' : 'Idle'}</strong>
              </span>
              <span>
                Vibration: <strong>{primaryDevice.vibration_active ? 'Triggered' : 'Normal'}</strong>
              </span>
              <span className="text-slate-400">
                Heartbeat:{' '}
                {primaryDevice.last_heartbeat
                  ? new Date(primaryDevice.last_heartbeat).toLocaleTimeString()
                  : 'Never'}
              </span>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-400">
          No monitoring devices registered yet. Add one in Settings.
        </div>
      )}

      {/* 3. Today's Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: "Today's Entries",
            val: stats?.today?.total_entries ?? 0,
            color: 'text-slate-900 dark:text-white',
          },
          {
            label: 'Male Alerts',
            val: stats?.today?.male_alerts ?? 0,
            color: 'text-red-600 dark:text-red-400',
          },
          {
            label: 'Female Entries',
            val: stats?.today?.female_entries ?? 0,
            color: 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Tamper Alerts',
            val: stats?.today?.tamper_alerts ?? 0,
            color: 'text-orange-600 dark:text-orange-400',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {card.label}
            </div>
            <div className={`text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums ${card.color}`}>
              {card.val}
            </div>
          </div>
        ))}
      </section>

      {/* 4. Live Activity Feed */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">Live Activity Feed</h2>
          <span className="text-xs text-slate-400">Real-time updates</span>
        </div>

        {liveEvents.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Waiting for entrance events...
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {liveEvents.map((ev) => {
              const border =
                ev.event_type === 'MALE_ENTRY'
                  ? 'border-l-4 border-l-red-500'
                  : ev.event_type === 'FEMALE_ENTRY'
                  ? 'border-l-4 border-l-emerald-500'
                  : ev.event_type === 'TAMPER'
                  ? 'border-l-4 border-l-orange-500'
                  : 'border-l-4 border-l-slate-400';

              return (
                <div
                  key={ev.id}
                  onClick={() => !ev.acknowledged && onOpenAlert?.(ev)}
                  className={`animate-slide-in rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 flex flex-wrap items-center justify-between gap-2 ${border} ${
                    !ev.acknowledged ? 'cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <EventBadge type={ev.event_type} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold truncate">
                        {ev.location_name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(ev.timestamp).toLocaleString()}
                        {ev.confidence != null && ev.event_type !== 'MOTION'
                          ? ` · ${Math.round(ev.confidence * 100)}% confidence`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    {ev.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ev.false_alarm ? 'False Alarm' : 'Seen'}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-red-600 text-white font-bold text-[11px] animate-pulse">
                        Unacknowledged
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
