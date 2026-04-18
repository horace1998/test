import React, { useMemo, useState } from "react";
import { useSYNK, GoalType, Goal } from "../Store";
import { motion, AnimatePresence } from "motion/react";
import {
  Plus, Target, Layout,
  ChevronRight, ChevronLeft, ChevronDown,
  MoreVertical, Trash2, CalendarDays, Upload, Video, X
} from "lucide-react";
import { cn } from "../utils";

type Priority = "low" | "medium" | "high";
type Proof = {
  kind: "image" | "video";
  name: string;
  url: string;
};
type DirectiveEvidence = {
  id: string;
  mediaType: "image" | "video";
  url: string;
  caption: string;
  timestamp: string;
  privacy: "private" | "public";
};
type ScheduleMap = Record<string, string>;
type DateMap = Record<string, string>;
type RecurrenceType = "none" | "weekly" | "monthly";
type RecurrenceMap = Record<string, { type: RecurrenceType; days: number[] }>;

function useLocalStorageState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  React.useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}

export default function GoalVault() {
  const { goals, addGoal, completeGoal, deleteGoal } = useSYNK();
  const [priorityById, setPriorityById] = useLocalStorageState<Record<string, Priority>>("synkify.priorityById", {});
  const [proofById, setProofById] = useLocalStorageState<Record<string, Proof>>("synkify.proofById", {});
  const [scheduleById, setScheduleById] = useLocalStorageState<ScheduleMap>("synkify.scheduleById", {});
  const [dateById, setDateById] = useLocalStorageState<DateMap>("synkify.dateById", {});
  const [recurrenceById, setRecurrenceById] = useLocalStorageState<RecurrenceMap>("synkify.recurrenceById", {});
  const [evidenceByDirective] = useLocalStorageState<Record<string, DirectiveEvidence[]>>("synkify.directiveEvidenceById", {});
  const [urgencyFilter, setUrgencyFilter] = useState<Priority | "all">("all");
  const [proofTargetId, setProofTargetId] = useState<string | null>(null);
  const [expandedEvidenceGoalId, setExpandedEvidenceGoalId] = useState<string | null>(null);
  const [draggingGoalId, setDraggingGoalId] = useState<string | null>(null);
  const [calendarCollapsed, setCalendarCollapsed] = useState(false);
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<number>(new Date().getDate());
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [draftTaskTitle, setDraftTaskTitle] = useState("");
  const [draftTaskType, setDraftTaskType] = useState<GoalType>("pulse");
  const [draftTaskPriority, setDraftTaskPriority] = useState<Priority>("medium");
  const [draftTaskDate, setDraftTaskDate] = useState<string>(todayISODate());
  const [draftTaskTime, setDraftTaskTime] = useState("09:00:00");
  const [draftRecurrenceType, setDraftRecurrenceType] = useState<RecurrenceType>("none");
  const [draftRecurrenceDays, setDraftRecurrenceDays] = useState<number[]>([]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTaskTitle.trim()) return;
    addGoal(draftTaskTitle, draftTaskType);
    const queued = draftTaskTitle.trim();
    setTimeout(() => {
      const latest = [...goals].find((g) => g.title === queued);
      if (!latest) return;
      setPriorityById((prev) => ({ ...prev, [latest.id]: draftTaskPriority }));
      setDateById((prev) => ({ ...prev, [latest.id]: draftTaskDate }));
      setScheduleById((prev) => ({ ...prev, [latest.id]: draftTaskTime }));
      setRecurrenceById((prev) => ({
        ...prev,
        [latest.id]: { type: draftRecurrenceType, days: draftRecurrenceDays },
      }));
    }, 50);
    setDraftTaskTitle("");
    setDraftTaskType("pulse");
    setDraftTaskPriority("medium");
    setDraftTaskDate(todayISODate());
    setDraftTaskTime("09:00:00");
    setDraftRecurrenceType("none");
    setDraftRecurrenceDays([]);
    setShowTaskModal(false);
  };

  const filteredGoals = useMemo(() => {
    if (urgencyFilter === "all") return goals;
    return goals.filter((goal) => (priorityById[goal.id] || "medium") === urgencyFilter);
  }, [goals, urgencyFilter, priorityById]);

  const requestCompleteGoal = (id: string) => setProofTargetId(id);

  const completeWithProof = (id: string, proof?: Proof) => {
    if (proof) {
      setProofById((prev) => ({ ...prev, [id]: proof }));
    }
    completeGoal(id);
  };

  const calendarDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + calendarMonthOffset, 1);
  }, [calendarMonthOffset]);

  const calendarDays = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = 42;
    const cells: Array<{ day: number | null; hasTask: boolean; storyPreview: string | null }> = [];

    for (let i = 0; i < totalCells; i += 1) {
      const dayNumber = i - firstWeekday + 1;
      if (dayNumber < 1 || dayNumber > daysInMonth) {
        cells.push({ day: null, hasTask: false, storyPreview: null });
        continue;
      }
      const cellDate = new Date(year, month, dayNumber);
      const hasTask = goals.some((goal) => occursOnDate(goal.id, cellDate, dateById, recurrenceById));
      const dayISO = cellDate.toISOString().slice(0, 10);
      const storyPreview =
        Object.values(evidenceByDirective)
          .flat()
          .find((item) => item.timestamp.slice(0, 10) === dayISO)?.url || null;
      cells.push({ day: dayNumber, hasTask, storyPreview });
    }
    return cells;
  }, [calendarDate, goals, dateById, recurrenceById, evidenceByDirective]);

  const agendaForSelectedDay = useMemo(() => {
    const daysInMonth = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate();
    const safeDay = Math.min(selectedCalendarDay, daysInMonth);
    const selectedDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), safeDay);
    const dayGoals = filteredGoals
      .filter((goal) => occursOnDate(goal.id, selectedDate, dateById, recurrenceById))
      .sort((a, b) =>
        normalizeScheduleTime(scheduleById[a.id]).localeCompare(normalizeScheduleTime(scheduleById[b.id])),
      );
    return dayGoals;
  }, [calendarDate, selectedCalendarDay, filteredGoals, dateById, recurrenceById, scheduleById]);

  return (
    <div className="w-full h-full flex flex-col p-6 md:p-14 pb-32 overflow-y-auto custom-scrollbar overflow-x-hidden">
      <div className="max-w-7xl mx-auto w-full flex flex-col gap-10">
        
        {/* Notion-style Header */}
        <header className="flex flex-col gap-6">
          <div className="flex items-center gap-3 text-white/40">
            <Layout className="w-4 h-4" />
            <span className="text-[10px] uppercase tracking-[0.3em] font-mono">Workspace / Personal / Directives</span>
          </div>
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8">
            <div className="flex flex-col gap-2">
              <h1 className="text-4xl md:text-6xl font-serif italic text-white tracking-tight">Directives Dashboard</h1>
              <p className="text-sm text-white/30 font-serif italic">The central intelligence hub for your neural growth and atmospheric calibration.</p>
            </div>
            
            <div className="flex items-center gap-4">
               <button className="flex items-center justify-center w-10 h-10 border border-white/10 hover:bg-white/5 text-white/40">
                 <MoreVertical className="w-4 h-4" />
               </button>
            </div>
          </div>

        </header>

        <div className="flex flex-col gap-12">
          <section className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4 text-white/60">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4" />
                <p className="text-[10px] uppercase tracking-[0.3em]">Deadline Calendar</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCalendarMonthOffset((prev) => prev - 1)}
                  className="w-8 h-8 border border-white/10 flex items-center justify-center hover:bg-white/5 transition-colors"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <p className="text-[10px] uppercase tracking-[0.3em] min-w-[130px] text-center">
                  {calendarDate.toLocaleString(undefined, { month: "long", year: "numeric" })}
                </p>
                <button
                  onClick={() => setCalendarMonthOffset((prev) => prev + 1)}
                  className="w-8 h-8 border border-white/10 flex items-center justify-center hover:bg-white/5 transition-colors"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCalendarCollapsed((prev) => !prev)}
                  className="ml-2 px-3 h-8 border border-white/10 flex items-center gap-2 text-[9px] uppercase tracking-[0.2em] hover:bg-white/5 transition-colors"
                >
                  <ChevronDown className={cn("w-3 h-3 transition-transform", calendarCollapsed && "-rotate-90")} />
                  {calendarCollapsed ? "Expand" : "Collapse"}
                </button>
              </div>
            </div>
            {!calendarCollapsed && (
              <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-4">
                <div className="bg-white/[0.02] border border-white/10 rounded-3xl p-4">
                  <div className="grid grid-cols-7 gap-2 mb-2">
                    {["S", "M", "T", "W", "T", "F", "S"].map((day) => (
                      <div key={day} className="text-[10px] uppercase tracking-widest text-white/30 text-center py-1">{day}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {calendarDays.map((cell, idx) => (
                      <button
                        key={idx}
                        disabled={!cell.day}
                        onClick={() => cell.day && setSelectedCalendarDay(cell.day)}
                        className={cn(
                          "h-10 rounded-xl text-xs border transition-all",
                          !cell.day && "opacity-0 pointer-events-none",
                          cell.day && "border-white/8 text-white/70 hover:border-white/30",
                          cell.hasTask && "bg-synk-lavender/10 border-synk-lavender/30",
                          cell.day === selectedCalendarDay && "bg-white text-black border-white"
                        )}
                      >
                        <div className="relative w-full h-full flex items-center justify-center">
                          <span>{cell.day ?? ""}</span>
                          {cell.storyPreview && (
                            <span className="absolute -bottom-1 right-0 w-4 h-4 rounded-full border border-white/70 overflow-hidden">
                              <img src={cell.storyPreview} className="w-full h-full object-cover" />
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white/[0.02] border border-white/10 rounded-3xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[11px] uppercase tracking-[0.25em] text-white/50">
                      Agenda for {calendarDate.toLocaleString(undefined, { month: "short" })} {selectedCalendarDay}
                    </p>
                    <p className="text-[10px] text-white/30">{agendaForSelectedDay.length} tasks</p>
                  </div>
                  <div className="space-y-2">
                    {agendaForSelectedDay.length === 0 && (
                      <div className="text-xs text-white/35 border border-dashed border-white/10 rounded-xl p-3">
                        No tasks on this day yet. Assign day/hour from task cards or timeline.
                      </div>
                    )}
                    {agendaForSelectedDay.map((goal) => (
                      <div key={goal.id} className="grid grid-cols-[70px_1fr] gap-3 border border-white/8 rounded-xl p-3">
                        <div className="text-[10px] text-white/40 font-mono pt-0.5">
                          {formatTime(normalizeScheduleTime(scheduleById[goal.id]))}
                        </div>
                        <button
                          onClick={() =>
                            goal.completed
                              ? setExpandedEvidenceGoalId((prev) => (prev === goal.id ? null : goal.id))
                              : requestCompleteGoal(goal.id)
                          }
                          className="text-xs text-white/85 text-left"
                        >
                          {goal.title}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-6">
            <div className="flex items-center gap-2 text-white/60">
              <Target className="w-4 h-4" />
              <p className="text-[10px] uppercase tracking-[0.3em]">Directives Tracker</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-blue-300/20 bg-blue-400/10 p-4">
                <p className="text-[10px] uppercase tracking-widest text-white/50">Tasks</p>
                <p className="text-3xl font-semibold mt-1">{goals.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-4">
                <p className="text-[10px] uppercase tracking-widest text-white/50">Completed</p>
                <p className="text-3xl font-semibold mt-1">{goals.filter((g) => g.completed).length}</p>
              </div>
              <div className="rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4">
                <p className="text-[10px] uppercase tracking-widest text-white/50">Pending</p>
                <p className="text-3xl font-semibold mt-1">{goals.filter((g) => !g.completed).length}</p>
              </div>
              <div className="rounded-2xl border border-violet-300/20 bg-violet-400/10 p-4">
                <p className="text-[10px] uppercase tracking-widest text-white/50">Completion</p>
                <p className="text-3xl font-semibold mt-1">
                  {goals.length ? Math.round((goals.filter((g) => g.completed).length / goals.length) * 100) : 0}%
                </p>
              </div>
            </div>

            <div className="grid xl:grid-cols-[1.45fr_1fr] gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex flex-wrap gap-2 justify-between mb-4">
                  <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">Project Timeline</p>
                  <div className="flex gap-1">
                    {(["all", "high", "medium", "low"] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setUrgencyFilter(filter)}
                        className={cn(
                          "px-2 py-1 text-[9px] uppercase tracking-widest rounded-full border",
                          urgencyFilter === filter ? "border-white/40 text-white" : "border-white/10 text-white/40",
                        )}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>
                </div>
                {Array.from({ length: 14 }).map((_, idx) => {
                  const hour = idx + 8;
                  const timelineDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), selectedCalendarDay);
                  const tasks = filteredGoals.filter((goal) => {
                    const taskTime = normalizeScheduleTime(scheduleById[goal.id]);
                    return occursOnDate(goal.id, timelineDate, dateById, recurrenceById) && taskTime.startsWith(`${String(hour).padStart(2, "0")}:`);
                  });
                  return (
                    <div
                      key={hour}
                      className="grid grid-cols-[76px_1fr] gap-3 border-t border-white/5 py-2"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (!draggingGoalId) return;
                        setScheduleById((prev) => ({ ...prev, [draggingGoalId]: `${String(hour).padStart(2, "0")}:00:00` }));
                        setDateById((prev) => ({
                          ...prev,
                          [draggingGoalId]: isoForDisplayedDate(calendarDate, selectedCalendarDay),
                        }));
                        setRecurrenceById((prev) => ({
                          ...prev,
                          [draggingGoalId]: { type: "none", days: [] },
                        }));
                        setDraggingGoalId(null);
                      }}
                    >
                      <div className="text-[10px] text-white/35 font-mono">{formatHour(hour)}</div>
                      <div className="flex flex-wrap gap-2">
                        {tasks.map((goal) => (
                          <button
                            key={goal.id}
                            draggable
                            onDragStart={() => setDraggingGoalId(goal.id)}
                            onClick={() => requestCompleteGoal(goal.id)}
                            className={cn(
                              "px-2 py-1 text-[10px] rounded-lg border text-left",
                              goal.completed
                                ? "border-emerald-300/40 bg-emerald-400/10 text-emerald-200"
                                : "border-white/15 bg-white/5 text-white/80"
                            )}
                          >
                            {goal.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">Task Manager</p>
                  <button
                    onClick={() => setShowTaskModal(true)}
                    className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center"
                    aria-label="Add new task"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-[430px] overflow-y-auto space-y-2 pr-1">
                  {filteredGoals.map((goal) => (
                    <DirectiveCard
                      key={goal.id}
                      goal={goal}
                      priority={priorityById[goal.id] || "medium"}
                      scheduledDate={normalizeTaskDate(dateById[goal.id])}
                      scheduledTime={normalizeScheduleTime(scheduleById[goal.id])}
                      recurrence={recurrenceById[goal.id] ?? { type: "none", days: [] }}
                      onSetPriority={(p) => setPriorityById((prev) => ({ ...prev, [goal.id]: p }))}
                      onSetScheduledDate={(date) => setDateById((prev) => ({ ...prev, [goal.id]: normalizeTaskDate(date) }))}
                      onSetScheduledTime={(time) => setScheduleById((prev) => ({ ...prev, [goal.id]: time }))}
                      onSetRecurrence={(value) => setRecurrenceById((prev) => ({ ...prev, [goal.id]: value }))}
                      onComplete={() => requestCompleteGoal(goal.id)}
                      evidence={evidenceByDirective[goal.id] || []}
                      isEvidenceOpen={expandedEvidenceGoalId === goal.id}
                      onToggleEvidence={() => setExpandedEvidenceGoalId((prev) => (prev === goal.id ? null : goal.id))}
                      onDelete={() => deleteGoal(goal.id)}
                    />
                  ))}
                  {goals.length === 0 && <EmptyVault />}
                </div>
              </div>
            </div>
          </section>

        </div>
      </div>

      <AnimatePresence>
        {showTaskModal && (
          <TaskCreateModal
            draftTaskTitle={draftTaskTitle}
            setDraftTaskTitle={setDraftTaskTitle}
            draftTaskType={draftTaskType}
            setDraftTaskType={setDraftTaskType}
            draftTaskPriority={draftTaskPriority}
            setDraftTaskPriority={setDraftTaskPriority}
            draftTaskDate={draftTaskDate}
            setDraftTaskDate={setDraftTaskDate}
            draftTaskTime={draftTaskTime}
            setDraftTaskTime={setDraftTaskTime}
            draftRecurrenceType={draftRecurrenceType}
            setDraftRecurrenceType={setDraftRecurrenceType}
            draftRecurrenceDays={draftRecurrenceDays}
            setDraftRecurrenceDays={setDraftRecurrenceDays}
            onCancel={() => setShowTaskModal(false)}
            onSubmit={handleAdd}
          />
        )}
        {proofTargetId && (
          <ProofModal
            onClose={() => setProofTargetId(null)}
            onSubmit={(proof) => {
              completeWithProof(proofTargetId, proof);
              setProofTargetId(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function DirectiveCard({
  goal,
  priority,
  scheduledDate,
  scheduledTime,
  recurrence,
  onSetPriority,
  onSetScheduledDate,
  onSetScheduledTime,
  onSetRecurrence,
  onComplete,
  evidence,
  isEvidenceOpen,
  onToggleEvidence,
  onDelete
}: {
  goal: Goal,
  priority: Priority,
  scheduledDate: string,
  scheduledTime: string,
  recurrence: { type: RecurrenceType; days: number[] },
  onSetPriority: (p: Priority) => void,
  onSetScheduledDate: (date: string) => void,
  onSetScheduledTime: (time: string) => void,
  onSetRecurrence: (value: { type: RecurrenceType; days: number[] }) => void,
  onComplete: () => void,
  evidence: DirectiveEvidence[],
  isEvidenceOpen: boolean,
  onToggleEvidence: () => void,
  onDelete: () => void
}) {
  return (
    <div className={cn(
      "group relative flex flex-col gap-3 p-4 bg-white/[0.02] border border-white/5 hover:border-white/20 transition-all duration-500 rounded-xl overflow-hidden",
      goal.completed && "opacity-40"
    )}>
       <div className="flex justify-between items-start">
          <div className={cn(
             "px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest rounded-sm",
             goal.type === 'pulse' ? "bg-synk-pink/10 text-synk-pink" : 
             goal.type === 'orbit' ? "bg-synk-blue/10 text-synk-blue" : 
             "bg-synk-lavender/10 text-synk-lavender"
          )}>
            PHASE {goal.type.toUpperCase()}
          </div>
          <select
            value={priority}
            onChange={(e) => onSetPriority(e.target.value as Priority)}
            className="bg-black/40 border border-white/10 text-[9px] uppercase tracking-widest text-white/70 px-2 py-1"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button onClick={onDelete} className="text-white/5 group-hover:text-synk-pink transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
       </div>
       
      <h3 className={cn("text-sm font-serif italic text-white/90 leading-tight", goal.completed && "line-through")}>
          {goal.title}
       </h3>

       <div className="grid grid-cols-2 gap-2 text-[10px]">
          <input
            type="date"
            value={scheduledDate}
            onChange={(e) => onSetScheduledDate(e.target.value)}
            className="bg-black/40 border border-white/10 text-white/70 px-2 py-1.5"
          />
          <input
            type="time"
            step={1}
            value={scheduledTime}
            onChange={(e) => onSetScheduledTime(e.target.value.length === 5 ? `${e.target.value}:00` : e.target.value)}
            className="bg-black/40 border border-white/10 text-white/70 px-2 py-1.5"
          />
       </div>
       <div className="grid grid-cols-[110px_1fr] gap-2 text-[10px]">
         <select
           value={recurrence.type}
           onChange={(e) => onSetRecurrence({ type: e.target.value as RecurrenceType, days: [] })}
           className="bg-black/40 border border-white/10 text-white/70 px-2 py-1.5"
         >
           <option value="none">once</option>
           <option value="weekly">weekly</option>
           <option value="monthly">monthly</option>
         </select>
         {recurrence.type !== "none" && (
           <input
             type="text"
             value={recurrence.days.join(",")}
             onChange={(e) =>
               onSetRecurrence({
                 ...recurrence,
                 days: e.target.value
                   .split(",")
                   .map((v) => Number(v.trim()))
                   .filter((v) => Number.isFinite(v) && v >= 0 && v <= (recurrence.type === "weekly" ? 6 : 31)),
               })
             }
             placeholder={recurrence.type === "weekly" ? "Weekdays 0-6 (e.g. 1,3,5)" : "Month days 1-31 (e.g. 1,15)"}
             className="bg-black/40 border border-white/10 text-white/70 px-2 py-1.5"
           />
         )}
       </div>

       <div className="mt-auto pt-3 border-t border-white/5 flex justify-between items-center text-[9px] font-mono tracking-tighter text-white/30">
          <span>{formatTime(scheduledTime)}</span>
          <div className="flex items-center gap-2">
            {goal.completed && evidence.length > 0 && (
              <button
                onClick={onToggleEvidence}
                className="px-3 py-1 border border-white/15 text-white/70 hover:border-white text-[9px]"
              >
                {isEvidenceOpen ? "HIDE STORY" : "VIEW STORY"}
              </button>
            )}
            <button 
              onClick={onComplete}
              className={cn(
                "flex items-center gap-2 px-3 py-1 border transition-all",
                goal.completed ? "bg-white text-black border-white" : "border-white/10 hover:border-white text-white/60"
              )}
            >
              {goal.completed ? "COMPLETED" : "MARK DONE"}
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
       </div>
       {goal.completed && isEvidenceOpen && (
         <div className="mt-3 border-t border-white/10 pt-3">
           {evidence.length === 0 ? (
             <p className="text-[10px] text-white/40">No media linked yet.</p>
           ) : (
             <div className="flex gap-2 overflow-x-auto pb-1">
               {evidence.map((item) => (
                 <div key={item.id} className="min-w-[140px] max-w-[140px] rounded-xl border border-white/10 bg-black/30 overflow-hidden">
                   {item.mediaType === "image" ? (
                     <img src={item.url} className="w-full h-20 object-cover" />
                   ) : (
                     <video src={item.url} controls className="w-full h-20 object-cover" />
                   )}
                   <div className="p-2">
                     <p className="text-[10px] text-white/75 line-clamp-2">{item.caption || "Proof of growth"}</p>
                     <p className="text-[9px] text-white/40 mt-1">{new Date(item.timestamp).toLocaleString()}</p>
                   </div>
                 </div>
               ))}
             </div>
           )}
         </div>
       )}
       
       {/* Background accent */}
       <div className={cn(
         "absolute -bottom-8 -right-8 w-24 h-24 blur-3xl rounded-full opacity-0 group-hover:opacity-20 transition-opacity duration-700",
         goal.type === 'pulse' ? 'bg-synk-pink' : goal.type === 'orbit' ? 'bg-synk-blue' : 'bg-synk-lavender'
       )} />
    </div>
  );
}

function TaskCreateModal({
  draftTaskTitle,
  setDraftTaskTitle,
  draftTaskType,
  setDraftTaskType,
  draftTaskPriority,
  setDraftTaskPriority,
  draftTaskDate,
  setDraftTaskDate,
  draftTaskTime,
  setDraftTaskTime,
  draftRecurrenceType,
  setDraftRecurrenceType,
  draftRecurrenceDays,
  setDraftRecurrenceDays,
  onCancel,
  onSubmit,
}: {
  draftTaskTitle: string;
  setDraftTaskTitle: (v: string) => void;
  draftTaskType: GoalType;
  setDraftTaskType: (v: GoalType) => void;
  draftTaskPriority: Priority;
  setDraftTaskPriority: (v: Priority) => void;
  draftTaskDate: string;
  setDraftTaskDate: (v: string) => void;
  draftTaskTime: string;
  setDraftTaskTime: (v: string) => void;
  draftRecurrenceType: RecurrenceType;
  setDraftRecurrenceType: (v: RecurrenceType) => void;
  draftRecurrenceDays: number[];
  setDraftRecurrenceDays: (v: number[]) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <form onSubmit={onSubmit} className="w-full max-w-lg bg-black border border-white/20 p-6 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-serif italic text-white">New Task</h3>
          <button type="button" onClick={onCancel} className="text-white/50 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <input
          value={draftTaskTitle}
          onChange={(e) => setDraftTaskTitle(e.target.value)}
          placeholder="Task title"
          className="w-full bg-black/40 border border-white/10 px-3 py-2 text-sm text-white rounded-lg"
        />
        <div className="grid grid-cols-2 gap-2">
          <select value={draftTaskType} onChange={(e) => setDraftTaskType(e.target.value as GoalType)} className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg">
            <option value="pulse">pulse</option>
            <option value="orbit">orbit</option>
            <option value="galaxy">galaxy</option>
          </select>
          <select value={draftTaskPriority} onChange={(e) => setDraftTaskPriority(e.target.value as Priority)} className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg">
            <option value="high">high</option>
            <option value="medium">medium</option>
            <option value="low">low</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={draftTaskDate}
            onChange={(e) => setDraftTaskDate(e.target.value)}
            className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg"
          />
          <input
            type="time"
            step={1}
            value={draftTaskTime}
            onChange={(e) => setDraftTaskTime(e.target.value.length === 5 ? `${e.target.value}:00` : e.target.value)}
            className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg"
          />
        </div>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <select
            value={draftRecurrenceType}
            onChange={(e) => setDraftRecurrenceType(e.target.value as RecurrenceType)}
            className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg"
          >
            <option value="none">once</option>
            <option value="weekly">weekly</option>
            <option value="monthly">monthly</option>
          </select>
          {draftRecurrenceType !== "none" && (
            <input
              type="text"
              value={draftRecurrenceDays.join(",")}
              onChange={(e) =>
                setDraftRecurrenceDays(
                  e.target.value
                    .split(",")
                    .map((v) => Number(v.trim()))
                    .filter((v) => Number.isFinite(v) && v >= 0 && v <= (draftRecurrenceType === "weekly" ? 6 : 31)),
                )
              }
              placeholder={draftRecurrenceType === "weekly" ? "Weekdays 0-6 (e.g. 1,3,5)" : "Month days 1-31 (e.g. 1,15)"}
              className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white rounded-lg"
            />
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} className="px-4 py-2 border border-white/20 text-xs uppercase tracking-widest text-white/70 rounded-lg">Cancel</button>
          <button type="submit" className="px-4 py-2 bg-white text-black text-xs uppercase tracking-widest font-bold rounded-lg">Create</button>
        </div>
      </form>
    </motion.div>
  );
}

function EmptyVault() {
  return (
    <div className="col-span-full py-20 flex flex-col items-center gap-4 border border-dashed border-white/5 text-center">
       <Target className="w-10 h-10 text-white/5 mb-2" />
       <p className="text-[10px] uppercase tracking-[0.5em] text-white/20 font-serif italic">The vault is silent... initialize your first protocol.</p>
    </div>
  );
}

function ProofModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (proof?: Proof) => void }) {
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [kind, setKind] = useState<"image" | "video">("image");

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 10, opacity: 0 }}
        className="w-full max-w-xl bg-black border border-white/20 p-6"
      >
        <div className="flex justify-between items-start mb-4">
          <div>
            <p className="text-[9px] uppercase tracking-[0.3em] text-white/50">Proof of Work</p>
            <h3 className="text-xl font-serif italic text-white">Attach media evidence</h3>
          </div>
          <button onClick={onClose} className="text-white/50 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block border border-dashed border-white/30 p-4 cursor-pointer hover:border-white/60 transition-colors">
          <input
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const url = URL.createObjectURL(file);
              setPreview(url);
              setFileName(file.name);
              setKind(file.type.startsWith("video") ? "video" : "image");
            }}
          />
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Upload className="w-4 h-4" />
            Upload photo/video
          </div>
        </label>

        {preview && (
          <div className="mt-4 border border-white/10 overflow-hidden">
            {kind === "image" ? (
              <img src={preview} alt="proof preview" className="w-full max-h-64 object-cover" />
            ) : (
              <video src={preview} controls className="w-full max-h-64 object-cover" />
            )}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border border-white/20 text-xs uppercase tracking-widest text-white/70">
            Cancel
          </button>
          <button
            onClick={() => onSubmit(preview ? { kind, name: fileName, url: preview } : undefined)}
            className="px-4 py-2 bg-white text-black text-xs uppercase tracking-widest font-bold disabled:opacity-40"
          >
            Save & Complete
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function formatHour(hour24: number) {
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = ((hour24 + 11) % 12) + 1;
  return `${hour12}:00 ${suffix}`;
}

function formatTime(value: string) {
  if (!value) return "--:--:--";
  return value;
}

function normalizeScheduleTime(value: unknown) {
  if (typeof value === "string" && /^\d{2}:\d{2}:\d{2}$/.test(value)) return value;
  if (typeof value === "string" && /^\d{2}:\d{2}$/.test(value)) return `${value}:00`;
  if (typeof value === "number" && Number.isFinite(value)) {
    const hour = Math.min(23, Math.max(0, Math.floor(value)));
    return `${String(hour).padStart(2, "0")}:00:00`;
  }
  return "09:00:00";
}

function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTaskDate(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return todayISODate();
}

function isoForDisplayedDate(baseMonthDate: Date, day: number) {
  const d = new Date(baseMonthDate.getFullYear(), baseMonthDate.getMonth(), day);
  return d.toISOString().slice(0, 10);
}

function occursOnDate(
  goalId: string,
  date: Date,
  dateById: Record<string, string>,
  recurrenceById: Record<string, { type: RecurrenceType; days: number[] }>,
) {
  const base = normalizeTaskDate(dateById[goalId]);
  const recurrence = recurrenceById[goalId] ?? { type: "none", days: [] };
  const dateISO = date.toISOString().slice(0, 10);
  if (recurrence.type === "none") {
    return base === dateISO;
  }
  if (recurrence.type === "weekly") {
    const weekDays = recurrence.days.length ? recurrence.days : [new Date(base).getDay()];
    return weekDays.includes(date.getDay());
  }
  const monthDays = recurrence.days.length ? recurrence.days : [new Date(base).getDate()];
  return monthDays.includes(date.getDate());
}
