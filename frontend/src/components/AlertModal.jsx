import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Phone,
  ShieldAlert,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';

export default function AlertModal({
  alertEvent,
  contacts = [],
  muted,
  onToggleMute,
  onAcknowledge,
}) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!alertEvent) return null;

  const isTamper = alertEvent.event_type === 'TAMPER';
  const wardenContact =
    contacts.find((c) => c.role.toLowerCase() === 'warden') ||
    contacts.find((c) => c.role.toLowerCase() === 'security') ||
    contacts[0];

  const handleAction = async (falseAlarm) => {
    setSubmitting(true);
    try {
      await onAcknowledge(alertEvent.id, note, falseAlarm);
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="suraksha-alert-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-alert-flash text-white overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-3xl bg-slate-950/90 border-2 border-red-300/60 shadow-2xl p-5 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-red-600 animate-pulse">
              {isTamper ? (
                <ShieldAlert className="w-8 h-8 text-white" />
              ) : (
                <AlertOctagon className="w-8 h-8 text-white" />
              )}
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-red-300">
                CRITICAL SECURITY ALERT
              </span>
              <h2 id="suraksha-alert-title" className="text-xl sm:text-2xl font-extrabold leading-tight">
                {isTamper ? 'DEVICE TAMPER DETECTED' : 'UNAUTHORIZED MALE ENTRY'}
              </h2>
            </div>
          </div>

          <button
            onClick={onToggleMute}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 transition shrink-0"
            aria-label={muted ? 'Unmute siren' : 'Mute siren'}
            title={muted ? 'Unmute siren' : 'Mute siren'}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>

        {/* Metadata */}
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-4 text-sm">
          <div>
            <div className="text-xs text-red-200 uppercase">Location</div>
            <div className="font-semibold">{alertEvent.location_name}</div>
          </div>
          <div>
            <div className="text-xs text-red-200 uppercase">Time</div>
            <div className="font-semibold">
              {new Date(alertEvent.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
          </div>
          <div>
            <div className="text-xs text-red-200 uppercase">Confidence</div>
            <div className="font-semibold">
              {alertEvent.confidence != null
                ? `${Math.round(alertEvent.confidence * 100)}%`
                : 'N/A'}
            </div>
          </div>
          <div>
            <div className="text-xs text-red-200 uppercase">Sensors</div>
            <div className="font-semibold">
              PIR: {alertEvent.sensor?.pir ? 'YES' : 'NO'} · Vib:{' '}
              {alertEvent.sensor?.vibration ? 'YES' : 'NO'}
            </div>
          </div>
        </div>

        {/* Snapshot if available */}
        {alertEvent.snapshot_b64 && (
          <div className="rounded-2xl overflow-hidden border border-white/20 bg-black">
            <img
              src={alertEvent.snapshot_b64}
              alt="Low-resolution entrance snapshot"
              className="w-full max-h-48 object-contain"
            />
          </div>
        )}

        {/* Quick Call Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {wardenContact && (
            <a
              href={`tel:${wardenContact.phone}`}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
            >
              <Phone className="w-4 h-4" />
              Call {wardenContact.role} ({wardenContact.name})
            </a>
          )}
          <a
            href="tel:100"
            className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-red-600 hover:bg-red-500 border border-red-300/40 text-white font-bold text-sm transition"
          >
            <Phone className="w-4 h-4" />
            Call Police (100)
          </a>
        </div>

        {/* Optional Note + Acknowledge */}
        <div className="space-y-3 pt-1">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (e.g., delivery person turned away)..."
            className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder-red-200/70 focus:outline-none focus:ring-2 focus:ring-white"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => handleAction(false)}
              disabled={submitting}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-5 h-5" />
              Acknowledge Alert
            </button>
            <button
              onClick={() => handleAction(true)}
              disabled={submitting}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition disabled:opacity-50"
            >
              <XCircle className="w-5 h-5" />
              Mark as False Alarm
            </button>
          </div>
        </div>

        <p className="text-center text-[11px] text-red-200/80">
          Alert repeats every 60 seconds until acknowledged.
        </p>
      </div>
    </div>
  );
}
