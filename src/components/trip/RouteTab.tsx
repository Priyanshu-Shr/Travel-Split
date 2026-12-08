'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  GripVertical,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeTripAnalysis,
  formatMoney,
  TRAVEL_MODES,
  type TravelMode,
} from '@/lib/finance';
import { MODE_LABELS, ModeIcon } from '@/components/ui/ModeIcon';
import { useToast } from '@/components/ui/ToastProvider';
import { RouteMap } from './RouteMap';
import type { StopWithMeta, TripBundle } from './types';

interface AiSuggestion {
  bestTimeToVisit: string;
  mustSeePlaces: string[];
  localFood: string[];
  approxTravelTime: string;
  source: string;
  notice?: string;
}

export function RouteTab({
  bundle,
  onRefresh,
}: {
  bundle: TripBundle;
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { trip, stops, expenses, members } = bundle;
  const isClosed = trip.status === 'closed';

  const [showMap, setShowMap] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [modePickerStopId, setModePickerStopId] = useState<string | null>(null);

  // Add Stop modal state
  const [addAfterStop, setAddAfterStop] = useState<StopWithMeta | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStopName, setNewStopName] = useState('');
  const [newStopNotes, setNewStopNotes] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);

  // Stop Detail drawer state
  const [editingStop, setEditingStop] = useState<StopWithMeta | null>(null);
  const [editName, setEditName] = useState('');
  const [editArrival, setEditArrival] = useState('');
  const [editDeparture, setEditDeparture] = useState('');
  const [editStay, setEditStay] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [conflictMsg, setConflictMsg] = useState('');

  // X6 AI suggestions state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSuggestion | null>(null);

  // X16 Spend by stop
  const analysis = computeTripAnalysis({
    members,
    expenses,
    stops,
    startDate: trip.startDate,
    endDate: trip.endDate,
  });
  const spendByStopMap = new Map(analysis.spendByStop.map((s) => [s.stopId, s.amount]));

  const openAddAfter = (stop: StopWithMeta | null) => {
    setAddAfterStop(stop);
    setNewStopName('');
    setNewStopNotes('');
    setShowAddModal(true);
  };

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStopName.trim()) return;
    setSavingAdd(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          afterStopId: addAfterStop?.id ?? null,
          name: newStopName.trim(),
          notes: newStopNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add stop');
      toast(`Added stop "${newStopName.trim()}"`, 'success');
      setShowAddModal(false);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add stop', 'error');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleChangeMode = async (stop: StopWithMeta, mode: TravelMode) => {
    setModePickerStopId(null);
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/${stop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: stop.version,
          modeToNext: mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update leg mode');
      toast(`Leg changed to ${MODE_LABELS[mode]}`, 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to change mode', 'error');
      await onRefresh();
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= stops.length) return;
    const nextOrder = [...stops];
    const [item] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, item);
    await submitReorder(nextOrder.map((s) => s.id));
  };

  const submitReorder = async (orderedIds: string[]) => {
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reorder stops');
      toast('Route order updated for everyone', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reorder', 'error');
    }
  };

  const openStopDetail = (stop: StopWithMeta) => {
    setEditingStop(stop);
    setEditName(stop.name);
    setEditArrival(stop.arrivalAt ? stop.arrivalAt.slice(0, 16) : '');
    setEditDeparture(stop.departureAt ? stop.departureAt.slice(0, 16) : '');
    setEditStay(stop.stayMinutes ? String(stop.stayMinutes) : '');
    setEditNotes(stop.notes ?? '');
    setConflictMsg('');
    setAiSuggestion(null);
  };

  const handleSaveStopDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStop) return;
    setSavingEdit(true);
    setConflictMsg('');
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/${editingStop.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: editingStop.version,
          name: editName.trim(),
          arrivalAt: editArrival ? new Date(editArrival).toISOString() : null,
          departureAt: editDeparture ? new Date(editDeparture).toISOString() : null,
          stayMinutes: editStay.trim() ? Number(editStay) : null,
          notes: editNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setConflictMsg(data.error || 'Someone just changed this – review and retry');
        await onRefresh();
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to save stop');
      toast('Stop details saved', 'success');
      setEditingStop(null);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update stop', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteStop = async (stop: StopWithMeta) => {
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/${stop.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete stop');
      toast(`Removed stop "${stop.name}"`, 'success');
      setEditingStop(null);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete stop', 'error');
    }
  };

  const fetchAiSuggestions = async (stop: StopWithMeta, prevStop?: StopWithMeta) => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/stop-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stopName: stop.name,
          previousStop: prevStop?.name,
          travelMode: prevStop?.modeToNext ?? undefined,
        }),
      });
      const data = await res.json();
      setAiSuggestion(data);
    } catch {
      setAiSuggestion({
        bestTimeToVisit: 'Daytime hours',
        mustSeePlaces: ['City center'],
        localFood: ['Local cuisine'],
        approxTravelTime: 'Check transit schedule',
        source: 'fallback',
        notice: 'AI suggestions unavailable — core route planner unaffected.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Multi-Stop Route</h2>
          <p className="text-xs text-muted-foreground">
            Tap any leg connector to change travel mode, or insert stops anywhere.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold min-h-[38px] cursor-pointer ${
              showMap
                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                : 'bg-card border-border hover:bg-muted'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            {showMap ? 'Hide Map' : 'Route Map'}
          </button>

          {!isClosed && stops.length > 1 && (
            <button
              type="button"
              onClick={() => setReorderMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold min-h-[38px] cursor-pointer ${
                reorderMode
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-card border-border hover:bg-muted'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
              {reorderMode ? 'Done Reordering' : 'Reorder'}
            </button>
          )}

          {!isClosed && (
            <button
              type="button"
              onClick={() => openAddAfter(stops.length >= 2 ? stops[stops.length - 2] : stops[0] ?? null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add stop
            </button>
          )}
        </div>
      </div>

      {showMap && <RouteMap stops={stops} />}

      {stops.length === 0 ? (
        <div className="rounded-2xl bg-card border border-dashed border-border p-10 text-center space-y-3">
          <MapPin className="w-8 h-8 text-[var(--accent)] mx-auto" />
          <p className="text-base font-bold">No stops yet</p>
          {!isClosed && (
            <button
              type="button"
              onClick={() => openAddAfter(null)}
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
            >
              Add stop
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          {stops.map((stop, idx) => {
            const isOrigin = idx === 0;
            const isDest = idx === stops.length - 1;
            const stopSpend = spendByStopMap.get(stop.id) ?? 0;

            return (
              <div
                key={stop.id}
                draggable={reorderMode && !isClosed}
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => {
                  if (reorderMode) e.preventDefault();
                }}
                onDrop={async () => {
                  if (!reorderMode || dragIdx === null || dragIdx === idx) return;
                  const nextOrder = [...stops];
                  const [moved] = nextOrder.splice(dragIdx, 1);
                  nextOrder.splice(idx, 0, moved);
                  setDragIdx(null);
                  await submitReorder(nextOrder.map((s) => s.id));
                }}
                className="space-y-1"
              >
                {/* Stop Card */}
                <div className="rounded-2xl bg-card border border-border p-4 shadow-xs flex items-start justify-between gap-3 hover:border-[var(--primary)]/30 transition-colors">
                  <div
                    onClick={() => openStopDetail(stop)}
                    className="flex items-start gap-3 flex-1 cursor-pointer min-w-0"
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
                        isOrigin
                          ? 'bg-[var(--primary)] text-white'
                          : isDest
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-muted text-foreground'
                      }`}
                    >
                      {idx + 1}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base truncate">{stop.name}</h3>
                        {isOrigin && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-[var(--primary)] dark:text-indigo-300">
                            Origin
                          </span>
                        )}
                        {isDest && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950 text-[var(--accent)]">
                            Destination
                          </span>
                        )}
                        {stopSpend > 0 && (
                          <span className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[var(--success)]">
                            {formatMoney(stopSpend, trip.currency)} spent
                          </span>
                        )}
                      </div>

                      {(stop.arrivalAt || stop.stayMinutes) && (
                        <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                          {stop.arrivalAt && (
                            <span>
                              Arr:{' '}
                              {new Date(stop.arrivalAt).toLocaleString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                          {stop.stayMinutes ? (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {stop.stayMinutes >= 60
                                ? `${Math.round(stop.stayMinutes / 60)}h stay`
                                : `${stop.stayMinutes}m stay`}
                            </span>
                          ) : null}
                        </p>
                      )}

                      {stop.notes && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{stop.notes}</p>
                      )}
                    </div>
                  </div>

                  {reorderMode ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`Move ${stop.name} up`}
                        className="p-2 rounded-xl border border-border hover:bg-muted disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === stops.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`Move ${stop.name} down`}
                        className="p-2 rounded-xl border border-border hover:bg-muted disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openStopDetail(stop)}
                      className="text-xs font-semibold text-muted-foreground hover:text-[var(--primary)] px-2 py-1 cursor-pointer shrink-0"
                    >
                      Details
                    </button>
                  )}
                </div>

                {/* Leg Connector between consecutive stops */}
                {!isDest && (
                  <div className="pl-7 py-1 flex flex-col gap-1.5">
                    <div className="flex items-center gap-3">
                      <div className="w-0.5 h-8 bg-border ml-1" />
                      <button
                        type="button"
                        disabled={isClosed}
                        onClick={() =>
                          setModePickerStopId((cur) => (cur === stop.id ? null : stop.id))
                        }
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border shadow-2xs text-xs font-bold hover:border-[var(--accent)] transition-colors cursor-pointer disabled:cursor-default"
                      >
                        <ModeIcon
                          mode={stop.modeToNext ?? 'car'}
                          className="w-3.5 h-3.5 text-[var(--accent)]"
                        />
                        <span>{MODE_LABELS[stop.modeToNext ?? 'car']}</span>
                      </button>

                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => openAddAfter(stop)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-border text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:border-foreground/40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add stop here
                        </button>
                      )}
                    </div>

                    {modePickerStopId === stop.id && !isClosed && (
                      <div className="ml-6 flex flex-wrap gap-1.5 p-2 rounded-2xl bg-card border border-border shadow-md max-w-md">
                        {TRAVEL_MODES.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleChangeMode(stop, m)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer min-h-[34px] ${
                              (stop.modeToNext ?? 'car') === m
                                ? 'bg-[var(--primary)] text-white'
                                : 'bg-muted hover:bg-muted/80'
                            }`}
                          >
                            <ModeIcon mode={m} className="w-3.5 h-3.5" />
                            {MODE_LABELS[m]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Stop Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleAddStop}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-card border border-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {addAfterStop ? `Insert stop after ${addAfterStop.name}` : 'Add stop'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-xl hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addAfterStop && (
              <p className="text-xs text-muted-foreground">
                This stop will inherit the outgoing travel mode (
                <strong>{MODE_LABELS[addAfterStop.modeToNext ?? 'car']}</strong>), which you can
                change anytime.
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="new-stop-name" className="text-sm font-semibold block">
                Stop Name
              </label>
              <input
                id="new-stop-name"
                type="text"
                value={newStopName}
                onChange={(e) => setNewStopName(e.target.value)}
                placeholder="e.g. Ajmer"
                required
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-stop-notes" className="text-sm font-semibold block">
                Notes <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>
              <textarea
                id="new-stop-notes"
                value={newStopNotes}
                onChange={(e) => setNewStopNotes(e.target.value)}
                rows={2}
                placeholder="Planned activities, station info..."
                className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingAdd}
              className="w-full py-3 rounded-2xl bg-[var(--primary)] text-white font-bold min-h-[46px] cursor-pointer disabled:opacity-60"
            >
              {savingAdd ? 'Adding...' : 'Save Stop'}
            </button>
          </form>
        </div>
      )}

      {/* Stop Detail Sheet */}
      {editingStop && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{editingStop.name}</h3>
              <button
                type="button"
                onClick={() => setEditingStop(null)}
                className="p-2 rounded-xl hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {conflictMsg && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 text-xs font-semibold text-amber-800 dark:text-amber-300">
                {conflictMsg}
              </div>
            )}

            <form onSubmit={handleSaveStopDetail} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">
                  Stop Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  disabled={isClosed}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Planned Arrival
                  </label>
                  <input
                    type="datetime-local"
                    value={editArrival}
                    onChange={(e) => setEditArrival(e.target.value)}
                    disabled={isClosed}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs min-h-[42px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Planned Departure
                  </label>
                  <input
                    type="datetime-local"
                    value={editDeparture}
                    onChange={(e) => setEditDeparture(e.target.value)}
                    disabled={isClosed}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs min-h-[42px]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">
                  Stay Duration (minutes — auto-computed if arrival &amp; departure set)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editStay}
                  onChange={(e) => setEditStay(e.target.value)}
                  disabled={isClosed}
                  placeholder="e.g. 240"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm min-h-[42px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">Notes</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  disabled={isClosed}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm"
                />
              </div>

              {!isClosed && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="flex-1 py-2.5 rounded-2xl bg-[var(--primary)] text-white text-sm font-bold min-h-[44px] cursor-pointer"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                  {editingStop.position > 1 && editingStop.position < stops.length && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStop(editingStop)}
                      className="px-4 py-2.5 rounded-2xl border border-red-200 text-[var(--danger)] text-sm font-bold hover:bg-red-50 min-h-[44px] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </form>

            {/* X6 AI Stop Suggestions */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  AI Travel Suggestions (No money math)
                </span>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => {
                    const idx = stops.findIndex((s) => s.id === editingStop.id);
                    fetchAiSuggestions(editingStop, idx > 0 ? stops[idx - 1] : undefined);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[var(--accent)] text-xs font-bold cursor-pointer"
                >
                  {aiLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Suggest Places &amp; Food
                </button>
              </div>

              {aiSuggestion && (
                <div className="rounded-2xl bg-muted/60 p-4 space-y-2 text-xs">
                  {aiSuggestion.notice && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                      {aiSuggestion.notice}
                    </p>
                  )}
                  <p>
                    <strong>Best time:</strong> {aiSuggestion.bestTimeToVisit}
                  </p>
                  <p>
                    <strong>Approx travel time:</strong> {aiSuggestion.approxTravelTime}
                  </p>
                  <div>
                    <strong>Must-see:</strong>{' '}
                    {aiSuggestion.mustSeePlaces.join(' · ')}
                  </div>
                  <div>
                    <strong>Local food:</strong> {aiSuggestion.localFood.join(' · ')}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
