
"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";

type Message = {
  role: "user" | "assistant";
  text: string;
};

type Source = {
  id: string;
  name: string;
  url: string;
};

const DEFAULT_BOOKS = [
  "القانون المدني",
  "القانون الجنائي",
  "الإدارة الرقمية",
  "المعاملات الرقمية",
  "الأمن السيبراني",
];

const TOOLS = [
  ["📄", "تلخيص المراجع", "لخّص المرجع الدراسي التالي مع احترام عناوينه وأفكاره الأساسية."],
  ["❓", "إنشاء أسئلة QCM", "حضّر أسئلة QCM حول موضوع الدفتر، مع الأجوبة والتفسير."],
  ["🧠", "استخراج الأفكار الأساسية", "استخرج الأفكار والمفاهيم الأساسية من موضوع الدراسة."],
  ["⚖️", "تحليل النص القانوني", "ساعدني على تحليل النص القانوني: القاعدة، الشروط، الآثار، والاستثناءات."],
  ["📝", "إنشاء ملخص دراسي", "حضّر ملخصاً دراسياً منظماً بعناوين واضحة ونقاط مركزة."],
];

export default function Home() {
  const [books, setBooks] = useState<string[]>(DEFAULT_BOOKS);
  const [active, setActive] = useState("القانون المدني");
  const [view, setView] = useState("الرئيسية");
  const [prompt, setPrompt] = useState("");
  const [messagesByBook, setMessagesByBook] = useState<Record<string, Message[]>>({});
  const [sourcesByBook, setSourcesByBook] = useState<Record<string, Source[]>>({});
  const [newBookName, setNewBookName] = useState("");
  const [showNewBook, setShowNewBook] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<Source | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"navigation" | "sources" | null>(null);

  const audioRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const messages = messagesByBook[active] || [
    {
      role: "assistant" as const,
      text: `مرحبا بك في دفتر ${active}. اختار مرجعاً أو اكتب سؤالاً للبدء.`,
    },
  ];

  const sources = sourcesByBook[active] || [];

  useEffect(() => {
    try {
      const savedBooks = localStorage.getItem("legal-mind-books");
      const savedMessages = localStorage.getItem("legal-mind-messages");

      if (savedBooks) {
        const parsed = JSON.parse(savedBooks);
        if (Array.isArray(parsed) && parsed.length) {
          setBooks(parsed);
          setActive(parsed[0]);
        }
      }

      if (savedMessages) {
        setMessagesByBook(JSON.parse(savedMessages));
      }
    } catch {
      console.error("تعذر تحميل البيانات المحفوظة");
    }

    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;

    localStorage.setItem("legal-mind-books", JSON.stringify(books));
    localStorage.setItem("legal-mind-messages", JSON.stringify(messagesByBook));
  }, [books, messagesByBook, loaded]);

  function playClickSound() {
    try {
      if (!audioRef.current) {
        audioRef.current = new AudioContext();
      }

      const context = audioRef.current;
      if (context.state === "suspended") void context.resume();

      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(950, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(650, context.currentTime + 0.045);

      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.055);

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.06);
    } catch {}
  }

  function handlePageClick(event: React.MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    const clickable = target.closest("button, a, input, textarea, select");

    if (clickable && !(clickable as HTMLButtonElement).disabled) {
      playClickSound();
    }
  }

  function addBook() {
    const name = newBookName.trim();

    if (!name) {
      setNotice("دخل اسم الدفتر أولاً.");
      return;
    }

    if (books.includes(name)) {
      setNotice("هاد الدفتر موجود من قبل.");
      return;
    }

    setBooks((old) => [...old, name]);
    setActive(name);
    setView("الرئيسية");
    setNewBookName("");
    setShowNewBook(false);
    setNotice("تم إنشاء الدفتر بنجاح.");
    setMobilePanel(null);
  }

  function openBook(book: string) {
    setActive(book);
    setView("الرئيسية");
    setPrompt("");
    setMobilePanel(null);
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    const pdfs = files.filter((file) => file.type === "application/pdf");

    if (!pdfs.length) {
      setNotice("اختار ملف PDF صالحاً.");
      event.target.value = "";
      return;
    }

    const newSources = pdfs.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
    }));

    setSourcesByBook((old) => ({
      ...old,
      [active]: [...(old[active] || []), ...newSources],
    }));

    setNotice(`تمت إضافة ${pdfs.length} ملف PDF إلى دفتر ${active}.`);
    event.target.value = "";
  }

  function deleteSource(id: string) {
    const source = sources.find((item) => item.id === id);
    if (source) URL.revokeObjectURL(source.url);

    setSourcesByBook((old) => ({
      ...old,
      [active]: (old[active] || []).filter((item) => item.id !== id),
    }));

    if (pdfPreview?.id === id) setPdfPreview(null);
    setNotice("تم حذف المرجع من الدفتر.");
  }

  function prepareTool(instruction: string) {
    setPrompt(`${instruction}\n\nالمادة: ${active}\n\nالمرجع أو الموضوع: `);
    setView("الرئيسية");
    setNotice("تم تحضير الطلب في خانة الكتابة. أضف الموضوع ثم أرسله.");
    setMobilePanel(null);
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = prompt.trim();
    if (!text) return;

    const answer =
      "توصلت بطلبك. واجهة المحادثة تعمل حالياً، ولكن الأستاذ الذكي لم يتم ربطه بعد بمحرك ذكاء اصطناعي حقيقي. خاصنا نربطو API باش نقدر نحلل المراجع ونجيبك بأجوبة فعلية.";

    setMessagesByBook((old) => ({
      ...old,
      [active]: [
        ...(old[active] || [
          {
            role: "assistant" as const,
            text: `مرحبا بك في دفتر ${active}. اختار مرجعاً أو اكتب سؤالاً للبدء.`,
          },
        ]),
        { role: "user", text },
        { role: "assistant", text: answer },
      ],
    }));

    setPrompt("");
  }

  function clearConversation() {
    setMessagesByBook((old) => ({
      ...old,
      [active]: [],
    }));
    setNotice("تم مسح محادثة الدفتر الحالي.");
    setView("الرئيسية");
  }

  return (
    <main
      dir="rtl"
      onClickCapture={handlePageClick}
      className="flex h-screen overflow-hidden bg-[#080d18] text-white"
    >
      {/* SIDEBAR */}
      <aside className="hidden w-[260px] shrink-0 flex-col border-l border-white/[0.07] bg-[#0c1322] p-5 lg:flex">
        <div className="mb-9">
          <h1 className="text-xl font-black tracking-tight text-blue-400">
            LEGAL MIND <span className="text-white">AI</span>
          </h1>
          <p className="mt-2 text-[10px] tracking-[3px] text-slate-500">
            BY OUSSAMA ELAKKAD
          </p>
        </div>

        <button
          onClick={() => setShowNewBook(true)}
          className="mb-7 flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold shadow-lg transition hover:bg-blue-500"
        >
          <span className="text-lg">＋</span>
          دفتر جديد
        </button>

        <p className="mb-3 text-[11px] font-bold text-slate-500">مساحة العمل</p>

        <div className="space-y-1">
          {[
            ["⌂", "الرئيسية"],
            ["✦", "الأستاذ الذكي"],
            ["▤", "جميع الدفاتر"],
            ["◷", "المحادثات السابقة"],
          ].map(([icon, label]) => (
            <button
              key={label}
              onClick={() => setView(label)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-right text-sm transition ${
                view === label
                  ? "bg-blue-500/10 text-blue-300"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <span>{icon}</span>
              {label}
            </button>
          ))}
        </div>

        <div className="mb-3 mt-9 flex items-center justify-between">
          <p className="text-[11px] font-bold text-slate-500">دفاتري القانونية</p>
          <button onClick={() => setShowNewBook(true)} className="text-slate-400 hover:text-white">＋</button>
        </div>

        <div className="space-y-1 overflow-y-auto">
          {books.map((book) => (
            <button
              key={book}
              onClick={() => openBook(book)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-right text-sm transition ${
                active === book
                  ? "border border-blue-500/20 bg-blue-500/10 text-blue-300"
                  : "text-slate-400 hover:bg-white/[0.04]"
              }`}
            >
              <span>📁</span>
              {book}
            </button>
          ))}
        </div>

        <div className="mt-auto rounded-xl border border-white/[0.07] bg-[#111d30] p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="text-blue-400">✦</span>
            LEGAL MIND AI
          </div>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            فضاؤك الخاص للفهم والتعلم والتفوق القانوني.
          </p>
        </div>
      </aside>

      {/* MAIN */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-white/[0.07] px-5 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobilePanel("navigation")}
              aria-label="فتح القائمة الرئيسية"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-xl text-blue-300 transition hover:bg-blue-500/10 lg:hidden"
            >
              ☰
            </button>

            <div className="min-w-0">
              <p className="hidden text-xs text-slate-500 sm:block">مساحة العمل / {active}</p>
              <h2 className="truncate text-sm font-bold text-slate-200">
                {view === "الرئيسية" || view === "الأستاذ الذكي" ? active : view}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobilePanel("sources")}
              aria-label="فتح المصادر وأدوات الدفتر"
              className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-blue-300 transition hover:bg-blue-500/10 xl:hidden"
            >
              <span>📚</span>
              <span className="hidden min-[380px]:inline">المراجع والأدوات</span>
            </button>

            <span className="hidden text-xs text-slate-500 sm:block">فضاء الطالب</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 font-bold text-blue-300">
              O
            </div>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {/* HOME / CHAT */}
          {(view === "الرئيسية" || view === "الأستاذ الذكي") && (
            <>
              <div className="flex flex-1 flex-col items-center px-4 py-8 md:px-10">
                <div className="mb-8 w-full max-w-3xl">
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-400/20 bg-blue-500/10 text-2xl">
                      ⚖️
                    </div>

                    <div>
                      <h3 className="font-bold">الأستاذ القانوني الذكي</h3>
                      <p className="mt-1 text-xs text-amber-400">● نسخة تجريبية — AI غير مربوط بعد</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-[#101a2b] p-5 md:p-7">
                    <p className="text-xs font-bold text-blue-400">دفتر الدراسة الحالي</p>
                    <h1 className="mt-3 text-2xl font-black md:text-3xl">{active}</h1>
                    <p className="mt-3 text-sm leading-7 text-slate-400">
                      اجمع مراجعك، اطرح أسئلتك، ونظم دراستك القانونية داخل فضاء واحد.
                    </p>
                    <p className="mt-3 text-xs text-slate-500">
                      {sources.length} مرجع مضاف في هذا الدفتر
                    </p>
                  </div>
                </div>

                <div className="w-full max-w-3xl space-y-6">
                  {messages.map((message, index) => (
                    <div
                      key={index}
                      className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}
                    >
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        message.role === "user"
                          ? "bg-slate-700"
                          : "border border-blue-400/20 bg-blue-500/10 text-blue-300"
                      }`}>
                        {message.role === "user" ? "O" : "✦"}
                      </div>

                      <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-5 py-4 text-sm leading-8 ${
                        message.role === "user"
                          ? "bg-blue-600 text-white"
                          : "border border-white/[0.07] bg-[#111b2c] text-slate-300"
                      }`}>
                        {message.text}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="shrink-0 px-4 pb-5 pt-3 md:px-10">
                <form
                  onSubmit={sendMessage}
                  className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#111b2b] p-3 shadow-2xl transition focus-within:border-blue-500/50"
                >
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    placeholder="طرح سؤال أو كتابة طلب..."
                    rows={2}
                    className="w-full resize-none bg-transparent px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600"
                  />

                  <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
                    <span className="text-[11px] text-slate-500">
                      Enter للإرسال · Shift + Enter لسطر جديد
                    </span>

                    <button
                      type="submit"
                      disabled={!prompt.trim()}
                      className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      إرسال ↑
                    </button>
                  </div>
                </form>

                <p className="mt-3 text-center text-[10px] text-slate-600">
                  LEGAL MIND AI — راجع دائماً النصوص القانونية الرسمية.
                </p>
              </div>
            </>
          )}

          {/* ALL NOTEBOOKS */}
          {view === "جميع الدفاتر" && (
            <div className="p-6 md:p-10">
              <div className="mb-7 flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-black">جميع الدفاتر</h1>
                  <p className="mt-2 text-sm text-slate-400">اختار الدفتر اللي بغيتي تفتح.</p>
                </div>

                <button
                  onClick={() => setShowNewBook(true)}
                  className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold"
                >
                  ＋ دفتر جديد
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {books.map((book) => (
                  <button
                    key={book}
                    onClick={() => openBook(book)}
                    className="rounded-2xl border border-white/10 bg-[#101a2b] p-6 text-right transition hover:border-blue-400/40 hover:bg-blue-500/[0.06]"
                  >
                    <span className="text-3xl">📁</span>
                    <h3 className="mt-4 font-bold">{book}</h3>
                    <p className="mt-2 text-xs text-slate-500">
                      {(sourcesByBook[book] || []).length} مراجع
                    </p>
                    <p className="mt-4 text-xs text-blue-400">فتح الدفتر ←</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* PREVIOUS CONVERSATIONS */}
          {view === "المحادثات السابقة" && (
            <div className="p-6 md:p-10">
              <h1 className="text-2xl font-black">المحادثات السابقة</h1>
              <p className="mb-7 mt-2 text-sm text-slate-400">المحادثات المحفوظة داخل كل دفتر.</p>

              <div className="space-y-4">
                {books.map((book) => {
                  const history = messagesByBook[book] || [];

                  return (
                    <div key={book} className="rounded-xl border border-white/10 bg-[#101a2b] p-5">
                      <button onClick={() => openBook(book)} className="font-bold text-blue-300">
                        📁 {book}
                      </button>

                      {history.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-500">لا توجد محادثات محفوظة.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {history.slice(-4).map((message, index) => (
                            <p key={index} className="truncate text-sm text-slate-400">
                              {message.role === "user" ? "أنت: " : "الأستاذ: "}
                              {message.text}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MOBILE DRAWERS */}
      {mobilePanel && (
        <div className="fixed inset-0 z-[70] xl:hidden">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setMobilePanel(null)}
            className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
          />

          {mobilePanel === "navigation" ? (
            <aside className="absolute right-0 top-0 flex h-full w-[88vw] max-w-[340px] flex-col overflow-y-auto border-l border-white/10 bg-[#0c1322] p-5 shadow-2xl">
              <div className="mb-8 flex items-start justify-between">
                <div>
                  <h1 className="text-xl font-black tracking-tight text-blue-400">
                    LEGAL MIND <span className="text-white">AI</span>
                  </h1>
                  <p className="mt-2 text-[10px] tracking-[3px] text-slate-500">BY OUSSAMA ELAKKAD</p>
                </div>

                <button
                  type="button"
                  onClick={() => setMobilePanel(null)}
                  className="rounded-lg px-3 py-1 text-2xl text-slate-400"
                >
                  ×
                </button>
              </div>

              <button
                onClick={() => { setShowNewBook(true); setMobilePanel(null); }}
                className="mb-7 flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold"
              >
                <span className="text-lg">＋</span> دفتر جديد
              </button>

              <p className="mb-3 text-[11px] font-bold text-slate-500">مساحة العمل</p>

              <div className="space-y-1">
                {[
                  ["⌂", "الرئيسية"],
                  ["✦", "الأستاذ الذكي"],
                  ["▤", "جميع الدفاتر"],
                  ["◷", "المحادثات السابقة"],
                ].map(([icon, label]) => (
                  <button
                    key={label}
                    onClick={() => { setView(label); setMobilePanel(null); }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-right text-sm transition ${
                      view === label
                        ? "bg-blue-500/10 text-blue-300"
                        : "text-slate-400 hover:bg-white/[0.05]"
                    }`}
                  >
                    <span>{icon}</span>{label}
                  </button>
                ))}
              </div>

              <div className="mb-3 mt-8 flex items-center justify-between">
                <p className="text-[11px] font-bold text-slate-500">دفاتري القانونية</p>
                <button
                  onClick={() => { setShowNewBook(true); setMobilePanel(null); }}
                  className="text-slate-400"
                >
                  ＋
                </button>
              </div>

              <div className="space-y-1">
                {books.map((book) => (
                  <button
                    key={book}
                    onClick={() => openBook(book)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-right text-sm ${
                      active === book
                        ? "border border-blue-500/20 bg-blue-500/10 text-blue-300"
                        : "text-slate-400 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span>📁</span>{book}
                  </button>
                ))}
              </div>

              <div className="mt-auto rounded-xl border border-white/[0.07] bg-[#111d30] p-4">
                <div className="text-sm font-bold">
                  <span className="text-blue-400">✦</span> LEGAL MIND AI
                </div>
                <p className="mt-2 text-xs leading-6 text-slate-500">
                  فضاؤك الخاص للفهم والتعلم والتفوق القانوني.
                </p>
              </div>
            </aside>
          ) : (
            <aside className="absolute left-0 top-0 flex h-full w-[88vw] max-w-[340px] flex-col overflow-y-auto border-r border-white/10 bg-[#0b1220] p-5 shadow-2xl">
              <div className="mb-7 flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold">مصادر الدفتر</h3>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">{sources.length} مصدر</span>
                  <button
                    type="button"
                    onClick={() => setMobilePanel(null)}
                    className="rounded-lg px-2 py-1 text-2xl text-slate-400"
                  >
                    ×
                  </button>
                </div>
              </div>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400/30 bg-blue-500/[0.06] py-4 text-sm text-blue-300"
              >
                <span className="text-lg">＋</span> إضافة مرجع أو PDF
              </button>

              <div className="mt-5 space-y-2">
                {sources.map((source) => (
                  <div key={source.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <button
                      onClick={() => { setPdfPreview(source); setMobilePanel(null); }}
                      className="flex w-full items-center gap-2 text-right text-xs text-slate-300"
                    >
                      <span>📕</span>
                      <span className="min-w-0 flex-1 truncate">{source.name}</span>
                    </button>

                    <button
                      onClick={() => deleteSource(source.id)}
                      className="mt-2 text-[10px] text-red-400"
                    >
                      حذف المرجع
                    </button>
                  </div>
                ))}

                {sources.length === 0 && (
                  <p className="text-center text-xs leading-6 text-slate-600">
                    مازال ما ضفتي حتى مرجع لهذا الدفتر.
                  </p>
                )}
              </div>

              <div className="mb-4 mt-9">
                <p className="mb-4 text-xs font-bold text-slate-500">أدوات الدفتر</p>

                {TOOLS.map(([icon, label, instruction]) => (
                  <button
                    key={label}
                    onClick={() => prepareTool(instruction)}
                    className="mb-2 flex w-full items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-right text-xs text-slate-300"
                  >
                    <span>{icon}</span>{label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => { clearConversation(); setMobilePanel(null); }}
                className="mt-auto rounded-xl border border-red-500/20 p-3 text-xs text-red-400"
              >
                مسح محادثة الدفتر الحالي
              </button>
            </aside>
          )}
        </div>
      )}

      {/* SOURCES PANEL */}
      <aside className="hidden w-[285px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0b1220] p-5 xl:flex">
        <div className="mb-7 flex items-center justify-between">
          <h3 className="text-sm font-bold">مصادر الدفتر</h3>
          <span className="text-xs text-slate-500">{sources.length} مصدر</span>
        </div>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400/30 bg-blue-500/[0.06] py-4 text-sm text-blue-300 transition hover:bg-blue-500/10"
        >
          <span className="text-lg">＋</span>
          إضافة مرجع أو PDF
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={addFiles}
          className="hidden"
        />

        <div className="mt-5 max-h-[35%] space-y-2 overflow-y-auto">
          {sources.map((source) => (
            <div key={source.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <button
                onClick={() => setPdfPreview(source)}
                className="flex w-full items-center gap-2 text-right text-xs text-slate-300 hover:text-blue-300"
              >
                <span>📕</span>
                <span className="min-w-0 flex-1 truncate">{source.name}</span>
              </button>

              <button
                onClick={() => deleteSource(source.id)}
                className="mt-2 text-[10px] text-red-400 hover:text-red-300"
              >
                حذف المرجع
              </button>
            </div>
          ))}

          {sources.length === 0 && (
            <p className="text-center text-xs leading-6 text-slate-600">
              مازال ما ضفتي حتى مرجع لهذا الدفتر.
            </p>
          )}
        </div>

        <div className="mb-4 mt-9">
          <p className="mb-4 text-xs font-bold text-slate-500">أدوات الدفتر</p>

          {TOOLS.map(([icon, label, instruction]) => (
            <button
              key={label}
              onClick={() => prepareTool(instruction)}
              className="mb-2 flex w-full items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-right text-xs text-slate-400 transition hover:border-blue-400/20 hover:bg-blue-500/[0.05] hover:text-white"
            >
              <span>{icon}</span>
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={clearConversation}
          className="mt-auto rounded-xl border border-red-500/20 p-3 text-xs text-red-400 hover:bg-red-500/10"
        >
          مسح محادثة الدفتر الحالي
        </button>
      </aside>

      {/* NEW NOTEBOOK MODAL */}
      {showNewBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111b2c] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-black">إنشاء دفتر جديد</h2>
              <button
                onClick={() => setShowNewBook(false)}
                className="text-xl text-slate-400"
              >
                ×
              </button>
            </div>

            <input
              autoFocus
              value={newBookName}
              onChange={(e) => setNewBookName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addBook();
              }}
              placeholder="مثلاً: قانون الالتزامات والعقود"
              className="w-full rounded-xl border border-white/10 bg-[#080d18] p-4 text-sm outline-none focus:border-blue-500"
            />

            <div className="mt-5 flex gap-3">
              <button
                onClick={addBook}
                className="flex-1 rounded-xl bg-blue-600 p-3 text-sm font-bold hover:bg-blue-500"
              >
                إنشاء الدفتر
              </button>

              <button
                onClick={() => setShowNewBook(false)}
                className="rounded-xl border border-white/10 px-4 text-sm text-slate-400"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF PREVIEW */}
      {pdfPreview && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-[#080d18]">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
            <p className="max-w-[70%] truncate text-sm font-bold">{pdfPreview.name}</p>

            <button
              onClick={() => setPdfPreview(null)}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/10"
            >
              إغلاق ×
            </button>
          </div>

          <iframe
            src={pdfPreview.url}
            title={pdfPreview.name}
            className="h-full w-full flex-1 bg-white"
          />
        </div>
      )}

      {/* NOTIFICATION */}
      {notice && (
        <div className="fixed bottom-5 left-5 z-[80] max-w-sm rounded-xl border border-blue-400/20 bg-[#14233b] px-5 py-3 text-sm text-blue-200 shadow-xl">
          <div className="flex items-center gap-4">
            <span>{notice}</span>
            <button
              onClick={() => setNotice("")}
              className="text-lg text-slate-400"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
