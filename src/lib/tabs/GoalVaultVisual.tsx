import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, ImagePlus, Sparkles, Target, Trash2 } from "lucide-react";
import { Goal, GoalType, useSYNK } from "../Store";
import { uploadUserMedia } from "../mediaStorage";
import { cn } from "../utils";

type Priority = "low" | "medium" | "high";
type RecurrenceType = "none" | "weekly" | "monthly";
type RecurrenceMap = Record<string, { type: RecurrenceType; days: number[] }>;

type DirectiveEvidence = {
  id: string;
  mediaType: "image" | "video";
  url: string;
  caption: string;
  timestamp: string;
  privacy: "private" | "public";
  linkedDirectiveID: string;
};

type GoalCoverMap = Record<string, string>;

function useLocalStorageState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}

export default function GoalVaultVisual() {
  const { goals, deleteGoal, completeGoal, user } = useSYNK();
  const [priorityById] = useLocalStorageState<Record<string, Priority>>("synkify.priorityById", {});
  const [dateById] = useLocalStorageState<Record<string, string>>("synkify.dateById", {});
  const [scheduleById] = useLocalStorageState<Record<string, string>>("synkify.scheduleById", {});
  const [recurrenceById] = useLocalStorageState<RecurrenceMap>("synkify.recurrenceById", {});
  const [evidenceByDirective] = useLocalStorageState<Record<string, DirectiveEvidence[]>>("synkify.directiveEvidenceById", {});
  const [coverImageById, setCoverImageById] = useLocalStorageState<GoalCoverMap>("synkify.goalCoverById", {});
  const [uploadingGoalId, setUploadingGoalId] = useState<string | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const groupedStats = useMemo(() => {
    const byType: Record<GoalType, { total: number; done: number }> = {
      pulse: { total: 0, done: 0 },
      orbit: { total: 0, done: 0 },
      galaxy: { total: 0, done: 0 },
    };
    goals.forEach((goal) => {
      byType[goal.type].total += 1;
      if (goal.completed) byType[goal.type].done += 1;
    });
    return byType;
  }, [goals]);

  const visualGoals = useMemo(() => goals.filter((g) => g.type !== "pulse"), [goals]);
  const pulseGoals = useMemo(() => goals.filter((g) => g.type === "pulse"), [goals]);

  const handleCoverUpload = async (goalId: string, file?: File) => {
    if (!file || !user) return;
    setUploadingGoalId(goalId);
    try {
      const result = await uploadUserMedia({
        file,
        uid: user.uid,
        domain: "goal-cover",
        linkedDirectiveId: goalId,
      });
      setCoverImageById((prev) => ({ ...prev, [goalId]: result.downloadURL }));
    } catch (error) {
      console.error("Cover upload failed", error);
    } finally {
      setUploadingGoalId(null);
    }
  };

  return (
    <div className="w-full h-full flex flex-col p-6 md:p-14 pb-32 overflow-y-auto custom-scrollbar overflow-x-hidden">
      <div className="max-w-7xl mx-auto w-full flex flex-col gap-10">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-8">
          <div>
            <p className="text-[10px] uppercase tracking-[0.4em] text-white/40">Visual Collection</p>
            <h1 className="vogue-title-page">DIRECTIVES</h1>
          </div>
          <div className="flex gap-3">
            <KpiCard label="Galaxy Done" value={`${groupedStats.galaxy.done}/${Math.max(groupedStats.galaxy.total, 1)}`} />
            <KpiCard label="Orbit Done" value={`${groupedStats.orbit.done}/${Math.max(groupedStats.orbit.total, 1)}`} />
          </div>
        </header>

        <section className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visualGoals.map((goal) => {
            const evidence = evidenceByDirective[goal.id] || [];
            const cover = coverImageById[goal.id];
            const typeStats = groupedStats[goal.type];
            const progressPct = typeStats.total ? Math.round((typeStats.done / typeStats.total) * 100) : 0;
            return (
              <motion.article
                key={goal.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-white/10 bg-black/40 overflow-hidden"
              >
                <div className="relative aspect-[4/5]">
                  {cover ? (
                    <img src={cover} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-white/5 to-white/[0.02] flex items-center justify-center">
                      <Sparkles className="w-10 h-10 text-white/20" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                  <div className="absolute top-3 left-3 px-2 py-1 text-[9px] uppercase tracking-widest border border-white/25 bg-black/40">
                    {goal.type}
                  </div>
                  <div className="absolute top-3 right-3 px-2 py-1 text-[9px] uppercase tracking-widest border border-white/25 bg-black/40">
                    {priorityById[goal.id] || "medium"}
                  </div>
                  <div className="absolute bottom-4 left-4 right-4">
                    <h3 className={cn("text-lg font-serif italic", goal.completed && "line-through text-white/60")}>{goal.title}</h3>
                    <p className="text-[10px] text-white/60 mt-1">
                      {normalizeTaskDate(dateById[goal.id])} / {normalizeScheduleTime(scheduleById[goal.id])}
                    </p>
                  </div>
                </div>

                <div className="p-4 border-t border-white/10 space-y-3">
                  <div>
                    <div className="flex justify-between text-[10px] uppercase tracking-wider text-white/50 mb-1">
                      <span>Visual Progress</span>
                      <span>{typeStats.done}/{typeStats.total || 1} Directives Done</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-white" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => fileInputs.current[goal.id]?.click()}
                      className="flex-1 px-3 py-2 border border-white/20 rounded-xl text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-2"
                    >
                      <ImagePlus className="w-3 h-3" />
                      {uploadingGoalId === goal.id ? "Uploading..." : "Cover"}
                    </button>
                    <input
                      ref={(node) => {
                        fileInputs.current[goal.id] = node;
                      }}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleCoverUpload(goal.id, e.target.files?.[0])}
                    />
                    <button
                      onClick={() => completeGoal(goal.id)}
                      className={cn(
                        "px-3 py-2 border rounded-xl text-[10px] uppercase tracking-[0.2em]",
                        goal.completed ? "bg-white text-black border-white" : "border-white/20"
                      )}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button onClick={() => deleteGoal(goal.id)} className="px-3 py-2 border border-white/20 rounded-xl text-[10px] uppercase tracking-[0.2em]">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    onClick={() => setExpandedGoalId((prev) => (prev === goal.id ? null : goal.id))}
                    className="w-full px-3 py-2 text-[10px] uppercase tracking-[0.2em] border border-white/15 rounded-xl"
                  >
                    {expandedGoalId === goal.id ? "Hide Proof" : `Proof (${evidence.length})`}
                  </button>

                  {expandedGoalId === goal.id && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {evidence.length === 0 && (
                        <p className="text-[10px] text-white/40">No linked snap yet.</p>
                      )}
                      {evidence.map((item) => (
                        <div key={item.id} className="min-w-[150px] max-w-[150px] rounded-xl overflow-hidden border border-white/10">
                          <div className="relative">
                            {item.mediaType === "image" ? (
                              <img src={item.url} className="w-full h-24 object-cover" />
                            ) : (
                              <video src={item.url} controls className="w-full h-24 object-cover" />
                            )}
                            <div className="absolute top-1 left-1 px-1.5 py-0.5 text-[8px] uppercase tracking-wider bg-black/70 border border-white/30 rounded">
                              {goal.title}
                            </div>
                          </div>
                          <div className="p-2">
                            <p className="text-[10px] text-white/80 line-clamp-2">{item.caption || "Proof of growth"}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </section>

        <section className="rounded-3xl border border-white/10 p-4 bg-white/[0.02]">
          <p className="text-[10px] uppercase tracking-[0.35em] text-white/40 mb-3">Pulse Queue</p>
          <div className="grid md:grid-cols-2 gap-2">
            {pulseGoals.map((goal) => (
              <button
                key={goal.id}
                onClick={() => {
                  localStorage.setItem("synkify.oracle.activeDirectiveId", goal.id);
                  completeGoal(goal.id);
                }}
                className={cn(
                  "text-left p-3 border rounded-xl border-white/15 hover:border-white/35 transition-colors",
                  goal.completed && "opacity-40"
                )}
              >
                <div className="flex justify-between items-center gap-2">
                  <span className="text-sm">{goal.title}</span>
                  <span className="text-[9px] uppercase tracking-wider text-white/50">{goal.completed ? "done" : "mark + snap"}</span>
                </div>
                <p className="text-[10px] text-white/50 mt-1">
                  {normalizeTaskDate(dateById[goal.id])} / {normalizeScheduleTime(scheduleById[goal.id])} / {recurrenceById[goal.id]?.type || "none"}
                </p>
              </button>
            ))}
            {pulseGoals.length === 0 && (
              <div className="border border-dashed border-white/10 rounded-xl p-4 text-xs text-white/40">
                No pulse directives right now.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-[9px] uppercase tracking-widest text-white/50">{label}</p>
      <p className="text-lg">{value}</p>
    </div>
  );
}

function normalizeScheduleTime(value: unknown) {
  if (typeof value === "string" && /^\d{2}:\d{2}:\d{2}$/.test(value)) return value;
  if (typeof value === "string" && /^\d{2}:\d{2}$/.test(value)) return `${value}:00`;
  return "09:00:00";
}

function normalizeTaskDate(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date().toISOString().slice(0, 10);
}
