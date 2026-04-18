import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Circle, Download, RefreshCw, Sparkles, Square, Upload, WandSparkles } from "lucide-react";
import { motion } from "motion/react";
import { exportAsImage } from "../utils";

interface OracleQuote {
  track: string;
  category: "DEBT_MANAGEMENT" | "ACADEMIC_PRESSURE" | "SOCIAL_ANXIETY" | "CAREER_AMBITION";
  status: "GREAT_LUCK" | "STABLE" | "CAUTION";
  kr: string;
  tc: string;
  en: string;
  keyword: string;
  advice: string;
}

type LifePost = {
  id: string;
  mediaType: "image" | "video";
  mediaUrl: string;
  note: string;
  filter: FilterName;
  createdAt: string;
};

type FilterName = "none" | "mono" | "warm" | "neon";

const ORACLE_DB: OracleQuote[] = [
  {
    track: "Supernova",
    category: "CAREER_AMBITION",
    status: "GREAT_LUCK",
    kr: "나는 내 모든 걸 걸고 너에게로 가고 있어",
    tc: "我正賭上我的一切。向著你奔馳而去。",
    en: "I am staking everything I have, sprinting towards you.",
    keyword: "VELOCITY",
    advice: "當你決定賭上一切時，對手就已經輸了。保持你的瞬發力。",
  },
  {
    track: "Drama",
    category: "SOCIAL_ANXIETY",
    status: "GREAT_LUCK",
    kr: "I'm the Drama",
    tc: "我就是 Drama 本身。",
    en: "I'm the total Drama.",
    keyword: "PROTAGONIST",
    advice: "你必須是讓收視率飆升的主角。盡情綻放。",
  },
  {
    track: "Lucid Dream",
    category: "ACADEMIC_PRESSURE",
    status: "STABLE",
    kr: "마치 꿈을 꾸는 것 같아",
    tc: "就如同進入了一場夢境。",
    en: "It feels just like traversing a dream.",
    keyword: "LUCIDITY",
    advice: "清晰的頭腦只屬於那些睡得夠好的人。",
  },
  {
    track: "Armageddon",
    category: "DEBT_MANAGEMENT",
    status: "CAUTION",
    kr: "끝이 아닌 새로운 시작",
    tc: "這不是終結，而是嶄新的起始。",
    en: "Not an ending, but a new genesis.",
    keyword: "GENESIS",
    advice: "清理舊帳，你的末日正是新紀元的黎明。",
  },
];

const FILTER_STYLE: Record<FilterName, string> = {
  none: "none",
  mono: "grayscale(1) contrast(1.05)",
  warm: "sepia(0.4) saturate(1.2) contrast(1.05)",
  neon: "saturate(1.5) hue-rotate(15deg) contrast(1.2)",
};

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

export default function SynkOracle() {
  const [result, setResult] = useState<OracleQuote | null>(null);
  const [filter, setFilter] = useState<FilterName>("none");
  const [note, setNote] = useState("");
  const [streamReady, setStreamReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [posts, setPosts] = useLocalStorageState<LifePost[]>("synkify.life.posts", []);
  const [journal, setJournal] = useLocalStorageState<Array<{ id: string; date: string; win: string; setback: string }>>(
    "synkify.oracle.journal",
    [],
  );
  const [journalWin, setJournalWin] = useState("");
  const [journalSetback, setJournalSetback] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);

  useEffect(() => {
    let mounted = true;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (!mounted || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        setStreamReady(true);
      })
      .catch(() => {
        setStreamReady(false);
      });
    return () => {
      mounted = false;
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const dailyStats = useMemo(() => {
    const completed = posts.length;
    const today = new Date().toDateString();
    const todayCount = posts.filter((p) => new Date(p.createdAt).toDateString() === today).length;
    return { completed, todayCount };
  }, [posts]);

  const drawCard = () => {
    const randomIndex = Math.floor(Math.random() * ORACLE_DB.length);
    setResult(ORACLE_DB[randomIndex]);
  };

  const appendDirectiveLog = (message: string) => {
    const raw = localStorage.getItem("synkify.directive.activity");
    const prev = raw ? (JSON.parse(raw) as Array<{ id: string; message: string; at: string }>) : [];
    const next = [{ id: crypto.randomUUID(), message, at: new Date().toISOString() }, ...prev];
    localStorage.setItem("synkify.directive.activity", JSON.stringify(next));
  };

  const captureImage = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 1280;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.filter = FILTER_STYLE[filter];
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const newPost: LifePost = {
      id: crypto.randomUUID(),
      mediaType: "image",
      mediaUrl: dataUrl,
      note,
      filter,
      createdAt: new Date().toISOString(),
    };
    setPosts((prev) => [newPost, ...prev]);
    appendDirectiveLog("Oracle live post captured (image)");
    setNote("");
  };

  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const stream = videoRef.current?.srcObject as MediaStream | null;
    if (!stream) return;
    recordedChunks.current = [];
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordedChunks.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunks.current, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const newPost: LifePost = {
        id: crypto.randomUUID(),
        mediaType: "video",
        mediaUrl: url,
        note,
        filter,
        createdAt: new Date().toISOString(),
      };
      setPosts((prev) => [newPost, ...prev]);
      appendDirectiveLog("Oracle live post captured (video)");
      setNote("");
    };
    recorder.start();
    setIsRecording(true);
  };

  return (
    <div className="w-full h-full flex flex-col p-6 md:p-14 pb-32 overflow-y-auto no-scrollbar overflow-x-hidden">
      <div className="max-w-7xl mx-auto w-full flex flex-col gap-8">
        <header className="flex flex-col md:flex-row justify-between gap-6 border-b border-white/10 pb-8">
          <div>
            <p className="text-[10px] uppercase tracking-[0.4em] text-synk-lavender mb-2">Oracle Live Channel</p>
            <h1 className="vogue-title-page">ORACLE</h1>
          </div>
          <div className="grid grid-cols-2 gap-3 self-start md:self-end">
            <div className="px-4 py-3 border border-white/10 bg-white/[0.02] rounded-xl">
              <p className="text-[9px] text-white/40 uppercase tracking-widest">Live Posts</p>
              <p className="text-xl">{dailyStats.completed}</p>
            </div>
            <div className="px-4 py-3 border border-white/10 bg-white/[0.02] rounded-xl">
              <p className="text-[9px] text-white/40 uppercase tracking-widest">Today</p>
              <p className="text-xl">{dailyStats.todayCount}</p>
            </div>
          </div>
        </header>

        <section className="grid xl:grid-cols-[1.15fr_1fr] gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] uppercase tracking-[0.35em] text-white/50">Snap & Record</p>
              <div className="flex gap-1">
                {(["none", "mono", "warm", "neon"] as FilterName[]).map((name) => (
                  <button
                    key={name}
                    onClick={() => setFilter(name)}
                    className={`px-2 py-1 rounded-full text-[9px] uppercase tracking-wider border ${
                      filter === name ? "border-white/40 text-white" : "border-white/10 text-white/40"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative rounded-xl overflow-hidden border border-white/10 bg-black/60">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-[360px] object-cover" style={{ filter: FILTER_STYLE[filter] }} />
              {!streamReady && (
                <div className="absolute inset-0 flex items-center justify-center text-white/50 text-sm">
                  Camera access is required for live capture.
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
            <div className="mt-3 flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share your moment..."
                className="flex-1 bg-black/40 border border-white/10 px-3 py-2 text-sm text-white rounded-lg"
              />
              <button onClick={captureImage} className="px-3 py-2 rounded-lg border border-white/20 text-white/80 hover:bg-white/5">
                <Camera className="w-4 h-4" />
              </button>
              <button
                onClick={toggleRecording}
                className={`px-3 py-2 rounded-lg border ${isRecording ? "border-red-300/50 text-red-300" : "border-white/20 text-white/80"} hover:bg-white/5`}
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] uppercase tracking-[0.35em] text-white/50">Daily Win / Setback</p>
              <WandSparkles className="w-4 h-4 text-synk-lavender" />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <input
                value={journalWin}
                onChange={(e) => setJournalWin(e.target.value)}
                className="bg-black/40 border border-white/10 px-3 py-2 text-xs text-white rounded-lg"
                placeholder="Today's win"
              />
              <input
                value={journalSetback}
                onChange={(e) => setJournalSetback(e.target.value)}
                className="bg-black/40 border border-white/10 px-3 py-2 text-xs text-white rounded-lg"
                placeholder="Today's setback"
              />
              <button
                onClick={() => {
                  if (!journalWin.trim() && !journalSetback.trim()) return;
                  setJournal((prev) => [
                    { id: crypto.randomUUID(), date: new Date().toISOString(), win: journalWin, setback: journalSetback },
                    ...prev,
                  ]);
                  appendDirectiveLog("Oracle journal entry added");
                  setJournalWin("");
                  setJournalSetback("");
                }}
                className="px-4 py-2 bg-white text-black text-xs uppercase tracking-widest rounded-lg font-bold"
              >
                Save
              </button>
            </div>
            <div className="mt-3 space-y-2 max-h-[250px] overflow-y-auto">
              {journal.map((entry) => (
                <div key={entry.id} className="border border-white/10 rounded-xl p-3 bg-black/30">
                  <p className="text-[10px] text-white/40">{new Date(entry.date).toLocaleString()}</p>
                  <p className="text-xs text-emerald-300 mt-1">Win: {entry.win || "n/a"}</p>
                  <p className="text-xs text-amber-300 mt-1">Setback: {entry.setback || "n/a"}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] uppercase tracking-[0.35em] text-white/50">Live Feed</p>
            <Sparkles className="w-4 h-4 text-synk-pink" />
          </div>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {posts.map((post) => (
              <div key={post.id} className="border border-white/10 rounded-xl overflow-hidden bg-black/40">
                {post.mediaType === "image" ? (
                  <img src={post.mediaUrl} className="w-full h-44 object-cover" style={{ filter: FILTER_STYLE[post.filter] }} />
                ) : (
                  <video src={post.mediaUrl} controls className="w-full h-44 object-cover" style={{ filter: FILTER_STYLE[post.filter] }} />
                )}
                <div className="p-3">
                  <p className="text-xs text-white/80">{post.note || "Untitled moment"}</p>
                  <p className="text-[10px] text-white/40 mt-1">{new Date(post.createdAt).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[10px] uppercase tracking-[0.35em] text-white/50">Oracle Draw Card</p>
            <button onClick={drawCard} className="px-4 py-2 text-xs uppercase tracking-widest border border-white/20 rounded-lg">
              Draw
            </button>
          </div>
          {result ? (
            <motion.div id="oracle-photocard" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="border border-white/10 rounded-2xl p-5 bg-black/30">
              <p className="text-[10px] text-synk-lavender uppercase tracking-widest mb-2">{result.track}</p>
              <h3 className="text-2xl font-serif italic mb-2">{result.kr}</h3>
              <p className="text-sm text-white/50 italic mb-3">"{result.en}"</p>
              <p className="text-sm text-white/80">{result.advice}</p>
              <div className="mt-4 flex gap-2">
                <button onClick={drawCard} className="px-3 py-2 border border-white/20 rounded-lg text-xs uppercase tracking-widest flex items-center gap-2">
                  <RefreshCw className="w-3 h-3" />
                  Re-draw
                </button>
                <button onClick={() => exportAsImage("oracle-photocard", "oracle-card.png")} className="px-3 py-2 border border-white/20 rounded-lg text-xs uppercase tracking-widest flex items-center gap-2">
                  <Download className="w-3 h-3" />
                  Save
                </button>
              </div>
            </motion.div>
          ) : (
            <div className="text-sm text-white/40 border border-dashed border-white/10 rounded-xl p-4">
              Draw a card whenever you need guidance.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
