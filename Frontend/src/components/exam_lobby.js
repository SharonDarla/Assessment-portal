import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { submitAnswer, autoSubmitExam } from "../api";
import { stopExamMedia } from "../mediaSession";
import "./exam_lobby.css";

const STATE_KEY = "exam_state"; // remove this key on the instructions page when a new exam starts
const INITIAL_SECTION_INDEX = 0;

function renderQuestionText(text) {
  const normalizedText = String(text || "")
    .replace(/\\+r\\+n/g, "\n")
    .replace(/\\+n/g, "\n")
    .replace(/\r\n?/g, "\n");
  const lines = normalizedText.split("\n");
  const numberedPrompt = /^\s*\d{1,3}(?:\\?\.|[)])\s*/;
  const questionWord = /^\s*(?:which|what|why|how|who|where|when|do|does|did|is|are|can|could|should|would)\b/i;
  let promptIndex = lines.findIndex((line) => numberedPrompt.test(line));

  if (promptIndex < 0) {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const line = lines[index].trim();
      if (/[?]\s*$/.test(line) || questionWord.test(line)) {
        promptIndex = index;
        break;
      }
    }
  }

  return lines.map((line, index) => {
    let content = line;
    if (index === promptIndex) {
      const prefixMatch = line.match(numberedPrompt);
      const label = prefixMatch ? prefixMatch[0] : line.slice(0, line.length - line.trimStart().length);
      const remaining = line.slice(label.length);
      const optionIndex = remaining.search(/\s+[A-D][.)]\s+/);
      const prompt = optionIndex < 0 ? remaining : remaining.slice(0, optionIndex);
      const options = optionIndex < 0 ? "" : remaining.slice(optionIndex);
      content = <>{label}<strong className="question-prompt">Q. {prompt}</strong>{options}</>;
    }
    return (
      <React.Fragment key={index}>
        {content}
        {index < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

// Section meta only (questions come from the API)
const SECTIONS = [
  {
    key: "A",
    name: "Technical",
    title: "Technical MCQs",
    minutes: 15,
    count: 15,
  },
  {
    key: "B",
    name: "Logical",
    title: "Logical Reasoning",
    minutes: 25,
    count: 25,
  },
  {
    key: "C",
    name: "Verbal",
    title: "Verbal Ability",
    minutes: 10,
    count: 10,
  },
  {
    key: "D",
    name: "Coding",
    title: "Coding Challenge",
    minutes: 10,
    count: 3,
  },
];

const pad = (n) => String(n).padStart(2, "0");
const formatTime = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const initialAnswer = (item) => item && item.question_type !== "MCQ"
  ? ""
  : null;

const loadSaved = () => {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && (s.question || s.finished || s.autoSubmitted) ? s : null;
  } catch {
    return null;
  }
};

export default function ExamLobby() {
  const location = useLocation();
  const routeIdentity = location.state || {};
  const examIdentityRef = useRef({
    registration_id: routeIdentity.registrationId,
    set_name: routeIdentity.setName,
  });
  // read saved state once, on first render
  const saved = useRef(loadSaved()).current;

  const deadlineRef = useRef(
    saved && saved.deadline
      ? saved.deadline
      : Date.now() + SECTIONS[INITIAL_SECTION_INDEX].minutes * 60 * 1000,
  );
  const remaining = () =>
    Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));

  const [sectionIndex, setSectionIndex] = useState(
    saved ? saved.sectionIndex : INITIAL_SECTION_INDEX,
  );
  const [question, setQuestion] = useState(saved ? saved.question : null);
  const [selected, setSelected] = useState(saved ? saved.selected : null); // option_id (MCQ) or code string
  const [secondsLeft, setSecondsLeft] = useState(
    saved ? remaining() : SECTIONS[INITIAL_SECTION_INDEX].minutes * 60,
  );
  const [finished, setFinished] = useState(saved ? !!(saved.finished || saved.autoSubmitted) : false);
  const [breakInfo, setBreakInfo] = useState(
    saved ? saved.breakInfo || null : null,
  );
  const [answered, setAnswered] = useState(saved ? saved.answered || 0 : 0);
  const [loading, setLoading] = useState(!saved);
  const [error, setError] = useState("");
  const [failCount, setFailCount] = useState(0);
  const MAX_VIOLATIONS = 3;
  const [violations, setViolations] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("exam_violations") || "[]"); } catch { return []; }
  });
  const [warning, setWarning] = useState(null);
  const [autoSubmitted, setAutoSubmitted] = useState(() => sessionStorage.getItem("exam_auto_submitted") === "true");
  const violationLock = useRef(0);
  const violationsRef = useRef(violations);
  const submitRef = useRef(null);

  const startedRef = useRef(false);
  const failRef = useRef(0);

  const section = SECTIONS[sectionIndex];
  const totalSeconds = section.minutes * 60;
  const qNumber = question ? question.question_number : 1;
  const isCode = question && question.question_type !== "MCQ";

  const setFails = (n) => {
    failRef.current = n;
    setFailCount(n);
  };

  useEffect(() => {
    if (!finished && !autoSubmitted) return;
    stopExamMedia();
    if (document.fullscreenElement) {
      const exitRequest = document.exitFullscreen?.();
      exitRequest?.catch((error) => {
        console.warn("Could not exit full-screen mode after the exam ended:", error);
      });
    }
  }, [finished, autoSubmitted]);

  const recordViolation = (activity) => {
    if (finished || !question || Date.now() - violationLock.current < 1500) return;
    violationLock.current = Date.now();
    const record = { activity, timestamp: new Date().toISOString() };
    const next = [...violationsRef.current, record];
    violationsRef.current = next;
    setViolations(next);
    try { sessionStorage.setItem("exam_violations", JSON.stringify(next)); } catch {}
    if (next.length >= MAX_VIOLATIONS) {
      setAutoSubmitted(true);
      setFinished(true);
      setWarning(null);
      sessionStorage.setItem("exam_auto_submitted", "true");
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ question, selected, sectionIndex, deadline: deadlineRef.current, breakInfo, answered, finished: true, autoSubmitted: true }));
      sessionStorage.removeItem("exam_active");
      autoSubmitExam({
        registration_id: Number(examIdentityRef.current.registration_id),
        reason: "violation_limit",
      }).catch((err) => console.error("Could not persist violation auto-submit:", err));
    } else setWarning({ activity, final: false });
  };

  useEffect(() => {
    if (finished || !question) return undefined;
    const onVisibility = () => { if (document.visibilityState === "hidden") recordViolation("Switched tabs or minimized the browser"); };
    const onFullscreen = () => { if (!document.fullscreenElement) recordViolation("Exited full-screen mode"); };
    const onBlur = () => recordViolation("Exam window lost focus");
    const onBeforeUnload = (event) => { event.preventDefault(); event.returnValue = "The exam is in progress."; };
    const onPopState = () => { recordViolation("Attempted browser back navigation"); window.history.pushState({ exam: true }, "", window.location.href); };
    window.history.pushState({ exam: true }, "", window.location.href);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("blur", onBlur);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
    };
  }, [finished, question]);

  useEffect(() => {
    if (violations.length >= MAX_VIOLATIONS && !finished) {
      setAutoSubmitted(true);
      setFinished(true);
      sessionStorage.setItem("exam_auto_submitted", "true");
      sessionStorage.removeItem("exam_active");
    }
  }, [violations, finished]);

  /* ---------- persist state on every change ---------- */
  useEffect(() => {
    if (!question && !finished && !breakInfo) return;
    try {
      sessionStorage.setItem(
        STATE_KEY,
        JSON.stringify({
          question,
          sectionIndex,
          selected,
          finished,
          deadline: deadlineRef.current,
          breakInfo,
          answered,
        }),
      );
    } catch (e) {
      console.warn("Could not save exam state:", e);
    }
  }, [question, sectionIndex, selected, finished, breakInfo, answered]);

  /* ---------- API call ---------- */
  const callApi = async (extra = {}) => {
    const body = {
      registration_id: Number(examIdentityRef.current.registration_id),
      set_name: examIdentityRef.current.set_name,
      ...extra,
    };
    if (!body.registration_id || !body.set_name) {
      throw new Error("Exam session details are missing. Please register and start the exam again.");
    }
    try {
      const data = await submitAnswer(body);
      if (data.registration_id) examIdentityRef.current.registration_id = data.registration_id;
      if (data.set_name) examIdentityRef.current.set_name = data.set_name;
      return data;
    } catch (requestError) {
      const err = requestError.body || {};
      const detail = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail || err);
      console.error(`Request failed (${requestError.status})`, detail);
      const e = new Error("We couldn't save your answer. Please try again.");
      e.status = requestError.status;
      throw e;
    }
  };

  const requestSectionFirstQuestion = async (targetIndex) => {
    const targetSection = SECTIONS[targetIndex];
    const data = await callApi({ section_name: targetSection.name });
    const firstQuestion = data?.next_question;
    if (!firstQuestion) {
      setFinished(true);
      return;
    }
    deadlineRef.current = Date.now() + targetSection.minutes * 60 * 1000;
    setSectionIndex(targetIndex);
    setSecondsLeft(targetSection.minutes * 60);
    setQuestion(firstQuestion);
    setSelected(initialAnswer(firstQuestion));
    setAnswered(0);
    setBreakInfo(null);
  };

  /* ---------- handle the API response ---------- */
  const applyResponse = (data, wasAnswered = false, auto = false) => {
    const next = data && data.next_question;
    if (!next) {
      if (question && sectionIndex < SECTIONS.length - 1) {
        const startMs = deadlineRef.current - section.minutes * 60 * 1000;
        const used = Math.round((Math.min(Date.now(), deadlineRef.current) - startMs) / 1000);
        setBreakInfo({
          toIndex: sectionIndex + 1,
          pending: null,
          answered: answered + (wasAnswered ? 1 : 0),
          used,
        });
        return;
      }
      setFinished(true);
      return;
    }

    const norm = (v) =>
      String(v || "")
        .toLowerCase()
        .trim();
    const nextName = norm(next.section_name);

    let idx = SECTIONS.findIndex(
      (s) =>
        norm(s.name) === nextName ||
        norm(s.title) === nextName ||
        norm(s.key) === nextName ||
        nextName.startsWith(norm(s.name)),
    );

    // fallback: the last question of this section was just answered
    // and the next question starts again at number 1
    if (
      idx === -1 &&
      question &&
      question.question_number === section.count &&
      next.question_number === 1 &&
      sectionIndex < SECTIONS.length - 1
    ) {
      idx = sectionIndex + 1;
    }

    const target = idx !== -1 ? idx : sectionIndex;
    const sectionChanged = target !== sectionIndex;
    const answeredNow = answered + (wasAnswered ? 1 : 0);

    const startSection = () => {
      deadlineRef.current = Date.now() + SECTIONS[target].minutes * 60 * 1000;
      setSecondsLeft(SECTIONS[target].minutes * 60);
      setSectionIndex(target);
      setAnswered(0);
      setQuestion(next);
      setSelected(initialAnswer(next));
    };

    // very first question of the exam
    if (!question) {
      startSection();
      return;
    }

    if (sectionChanged) {
      if (auto) {
        // timer ran out: go straight to the next section
        startSection();
      } else {
        // student finished early: show the break screen, timer starts on click
        const startMs = deadlineRef.current - section.minutes * 60 * 1000;
        const used = Math.round(
          (Math.min(Date.now(), deadlineRef.current) - startMs) / 1000,
        );
        setBreakInfo({
          toIndex: target,
          pending: next,
          answered: answeredNow,
          used,
        });
      }
      return;
    }

    setAnswered(answeredNow);
    setQuestion(next);
    setSelected(initialAnswer(next));
  };

  /* ---------- first question (only when nothing was saved) ---------- */
  const loadFirst = () => {
    setLoading(true);
    setError("");
    callApi({ section_name: section.name })
      .then((data) => applyResponse(data))
      .catch((e) =>
        setError(
          e instanceof TypeError
            ? "Connection problem. Check your internet and try again."
            : e.message,
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (startedRef.current || saved) return;
    startedRef.current = true;
    loadFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- submit answer -> get next question ---------- */
  const submitAndNext = async (auto = false) => {
    if (!question || loading || (!auto && !hasResponse)) return;
    setLoading(true);
    setError("");
    try {
      const extra = { section_name: section.name, question_id: question.question_id };
      if (isCode && selected && selected.trim()) {
        // Preserve the student's code for storage; the backend compares it
        // against the expected code while ignoring whitespace differences.
        extra.submitted_code = selected
          .replace(/\r\n?/g, "\n")
          .split("\n")
          .slice(0, 2)
          .map((line) => line.trim())
          .join("\n")
          .trim();
      }
      else if (!isCode && selected !== null) extra.option_id = selected;
      else {
        if (!auto) return;
        extra.skipped = true;
        extra.time_expired = true;
      }

      const wasAnswered = isCode
        ? Boolean(selected && selected.trim())
        : selected !== null;

      applyResponse(await callApi(extra), wasAnswered, auto);
      setFails(0);
    } catch (e) {
      // 4xx will not succeed on retry, so go straight to the "Try again" state
      setFails(failRef.current + (e.status && e.status < 500 ? 3 : 1));
      console.error(e);
      setError(
        e instanceof TypeError
          ? "Connection problem. Check your internet and try again."
          : e.message,
      );
    } finally {
      setLoading(false);
    }
  };

  /* ---------- start the next section from the break screen ---------- */
  const startNextSection = async () => {
    const { toIndex } = breakInfo;
    setLoading(true);
    setError("");
    try {
      await requestSectionFirstQuestion(toIndex);
    } catch (e) {
      setError(e.message || "Could not load the next section.");
    } finally {
      setLoading(false);
    }
  };

  /* ---------- section timer (clock based, survives refresh) ---------- */
  useEffect(() => {
    if (finished) return undefined;
    setSecondsLeft(remaining());
    const id = setInterval(() => setSecondsLeft(remaining()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, sectionIndex]);

  /* ---------- auto-submit when the timer is over ---------- */
  // Persist every unanswered question as skipped before transitioning.
  useEffect(() => {
    if (secondsLeft !== 0 || finished || breakInfo || !question || loading)
      return undefined;
    if (failCount >= 3) return undefined; // stop and show the "Try again" button

    const t = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        let current = question;
        let timedOutAnswered = 0;
        while (current) {
          const timedOutPayload = {
            section_name: section.name,
            question_id: current.question_id,
          };
          if (current.question_id === question.question_id && hasResponse) {
            if (isCode) {
              timedOutPayload.submitted_code = selected
                .replace(/\r\n?/g, "\n")
                .split("\n")
                .slice(0, 2)
                .map((line) => line.trim())
                .join("\n")
                .trim();
            } else {
              timedOutPayload.option_id = selected;
            }
            timedOutAnswered = 1;
          } else {
            timedOutPayload.skipped = true;
            timedOutPayload.time_expired = true;
          }
          const result = await callApi(timedOutPayload);
          current = result?.next_question || null;
        }
        if (sectionIndex >= SECTIONS.length - 1) {
          await autoSubmitExam({
            registration_id: Number(examIdentityRef.current.registration_id),
            reason: "time_expired",
          });
          setAutoSubmitted(true);
          setFinished(true);
          sessionStorage.setItem("exam_auto_submitted", "true");
          return;
        }
        setBreakInfo({
          toIndex: sectionIndex + 1,
          pending: null,
          answered: answered + timedOutAnswered,
          used: totalSeconds,
          timedOut: true,
        });
      } catch (e) {
        setError(e.message || "Could not save the section timeout.");
      } finally {
        setLoading(false);
      }
    }, failCount === 0 ? 0 : 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, question, loading, breakInfo, finished, failCount]);

  const progressPct = useMemo(
    () => ((totalSeconds - secondsLeft) / totalSeconds) * 100,
    [totalSeconds, secondsLeft],
  );

  const isLastQuestion = qNumber === section.count;
  const hasResponse = isCode
    ? Boolean(selected && selected.trim())
    : selected !== null;

  const handleNext = () => submitAndNext();
  submitRef.current = () => {
    if (question && !loading) submitAndNext(false);
  };

  const timeUp = secondsLeft === 0 && !finished && failCount < 3 && question;
  const showError = error && (secondsLeft > 0 || failCount >= 3 || !question);

  return (
    <div className="app">
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <span className="crumb-muted">Assessment portal</span>
            <span className="crumb-slash"> /</span>
            <span className="crumb-current">Exam in progress</span>
          </div>
          <div className="user">
            <div className="avatar">KS</div>
            <div>
              <div className="user-name">Kosmos Portal</div>
              <div className="user-sub">Recruitment assessment</div>
            </div>
          </div>
        </header>

        {finished ? (
          /* ================= ASSESSMENT SUBMITTED ================= */
          <div className="content">
            <div className="done-card">
              <h1 className="page-title">{autoSubmitted ? "Your exam has been auto-submitted" : "Assessment submitted"}</h1>
              <p className="page-sub">
                {autoSubmitted ? "Your exam session ended automatically and has been submitted. Your answers and skipped questions have been saved." : "Your answers have been saved. Results will be shared by the admin team."}
              </p>
            </div>
          </div>
        ) : breakInfo ? (
          /* ================= SECTION BREAK ================= */
          <div className="content">
            <div className="heading-row">
              <div>
                <div className="eyebrow">
                  ASSESSMENT IN PROGRESS <span className="dot">·</span>{" "}
                  {examIdentityRef.current.set_name}
                </div>
                <h1 className="page-title">Section break</h1>
              </div>
              <div className="section-pill">
                Section {sectionIndex + 1} of {SECTIONS.length} completed
              </div>
            </div>
            <div className="tabs">
              {SECTIONS.map((s, i) => {
                const state =
                  i < sectionIndex
                    ? "tab-done"
                    : i === sectionIndex
                      ? "tab-active"
                      : "";
                return (
                  <div key={s.key} className={`tab ${state}`}>
                    <div className="tab-name">
                      {i < sectionIndex && <span className="tab-check">✓</span>}
                      {s.key} <span className="dot">·</span> {s.name}
                    </div>
                    <div className="tab-min">
                      {i < sectionIndex ? "Completed" : `${s.minutes} min`}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="break-card">
              <div className="break-icon">✓</div>
                <h2>Section {section.name} completed</h2>
              <p className="break-sub">
                {breakInfo.timedOut ? "Time expired. " : ""}Your answers and skipped questions for {section.title} are saved. You are moving to {SECTIONS[breakInfo.toIndex].name}. You can't return to this section.
              </p>

              <div className="break-stats">
                <div>
                  <b>
                    {breakInfo.answered} / {section.count}
                  </b>
                  <small>Answered | {Math.max(0, section.count - breakInfo.answered)} skipped</small>
                </div>
                <div>
                  <b>{formatTime(breakInfo.used)}</b>
                  <small>Time used</small>
                </div>
                <div>
                  <b>
                    {formatTime(Math.max(0, totalSeconds - breakInfo.used))}
                  </b>
                  <small>Time saved</small>
                </div>
              </div>

              <div className="break-next">
                <div className="break-next-icon">
                  {SECTIONS[breakInfo.toIndex].key}
                </div>
                <div>
                  <strong>Up next: {SECTIONS[breakInfo.toIndex].title}</strong>
                  <span>
                    {SECTIONS[breakInfo.toIndex].count} questions ·{" "}
                    {SECTIONS[breakInfo.toIndex].minutes} minutes ·{" "}
                  </span>
                </div>
              </div>

              <div className="break-warn">
                The {SECTIONS[breakInfo.toIndex].name} timer starts when you
                click the button below.
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={startNextSection}
              >
                Start Section {SECTIONS[breakInfo.toIndex].key} →
              </button>
              <p className="break-hint">
                The next section won't start by itself.
              </p>
            </div>
          </div>
        ) : (
          /* ================= EXAM ================= */
          <div className="content">
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
              <span role="status" style={{ color: violations.length >= 2 ? "#b42318" : "#475467", fontWeight: 600 }}>
                Lockdown violations: {violations.length} / {MAX_VIOLATIONS}
              </span>
            </div>
            <div className="heading-row">
              <div>
                <div className="eyebrow">
                  ASSESSMENT IN PROGRESS <span className="dot">·</span>{" "}
                  {examIdentityRef.current.set_name}
                </div>
                <h1 className="page-title">{section.title}</h1>
                <div className="page-sub">
                  Section {section.key} <span className="dot">·</span>{" "}
                  {section.count} questions <span className="dot">·</span>{" "}
                </div>
              </div>
              <div className="section-pill">
                Section {sectionIndex + 1} of {SECTIONS.length}
              </div>
            </div>

            <div className="tabs">
              {SECTIONS.map((s, i) => (
                <div
                  key={s.key}
                  className={`tab ${i === sectionIndex ? "tab-active" : ""} ${
                    i < sectionIndex ? "tab-done" : ""
                  }`}
                >
                  <div className="tab-name">
                    {s.key} <span className="dot">·</span> {s.name}
                  </div>
                  <div className="tab-min">{s.minutes} min</div>
                </div>
              ))}
            </div>

            <div className="grid">
              <section className="card question-card">
                <div className="q-top">
                  <div className="q-count">
                    QUESTION {qNumber} OF {section.count}
                  </div>
                  <div className="timer-pill">
                    <span className="timer-dot">●</span> SECTION TIMER
                  </div>
                </div>

                <div className="timer">{formatTime(secondsLeft)}</div>
                <div className="progress">
                  <div
                    className="progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                {question && (
                  <>
                    {section.key === "C" && !String(question.question_text || "").toLowerCase().includes("read the passage") && (
                      <div className="verbal-passage-instruction">Read the passage and answer Questions</div>
                    )}
                    {section.key === "C" ? (
                      <div className="q-code-lines verbal-question-text" aria-label="Question text">{renderQuestionText(question.question_text)}</div>
                    ) : String(question.question_text || "").includes("\n") ? (
                      <div className="q-code-lines" aria-label="Question text">{question.question_text}</div>
                    ) : (
                      <div className="q-text">{question.question_text}</div>
                    )}

                    {isCode ? (
                      <div className="coding-answer">
                        {question.starter_code && (
                          <div className="code-wrap">
                            <div className="code-lang">Complete the code in the blank lines</div>
                            <pre className="code-template">
                              {(() => {
                                const lines = question.starter_code
                                  .replace(/\\+r\\+n/g, "\n")
                                  .replace(/\\+n/g, "\n")
                                  .replace(/\r\n?/g, "\n")
                                  .split("\n");
                                // A single boundary newline is a line break, not an answer slot.
                                // Additional boundary newlines represent blank lines and get inputs.
                                if (lines[0] === "") lines.shift();
                                if (lines[lines.length - 1] === "") lines.pop();
                                const answers = (selected || "").split("\n");
                                let slot = 0;
                                return lines.map((line, lineIndex) => {
                                  if (!line.trim()) {
                                    const slotIndex = slot++;
                                    return (
                                      <span className="code-template-line" key={`input-${lineIndex}`}>
                                        <input
                                          type="text"
                                          aria-label={`Code line ${slotIndex + 1}`}
                                          placeholder={`Write code line ${slotIndex + 1}`}
                                          spellCheck="false"
                                          autoComplete="off"
                                          value={answers[slotIndex] || ""}
                                          onChange={(event) => {
                                            const updated = [...answers];
                                            updated[slotIndex] = event.target.value.replace(/[\r\n]/g, "");
                                            setSelected(updated.join("\n"));
                                          }}
                                        />
                                      </span>
                                    );
                                  }
                                  return <span className="code-template-line" key={`code-${lineIndex}`}>{line}</span>;
                                });
                              })()}
                            </pre>
                          </div>
                        )}
                        {!question.starter_code && (
                          <div className="code-wrap">
                            <div className="code-lang">Write your code here</div>
                            <textarea className="code-editor" spellCheck="false" placeholder="Write the required two lines of code" value={selected || ""} onChange={(event) => setSelected(event.target.value)} />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="options">
                        {question.options.map((opt) => {
                          const isSel = selected === opt.option_id;
                          return (
                            <button
                              key={opt.option_id}
                              type="button"
                              className={`option ${isSel ? "option-selected" : ""}`}
                              onClick={() => {
                                setSelected(opt.option_id);
                                setError("");
                              }}
                            >
                              <span className="radio">
                                {isSel && <span className="radio-dot" />}
                              </span>
                              {opt.option_text}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {loading && !question && (
                  <div className="q-text">Loading question…</div>
                )}

                {timeUp && (
                  <div className="q-error q-info">
                    {sectionIndex === SECTIONS.length - 1
                      ? "Time's up. Submitting your assessment…"
                      : "Time's up. Moving to the next section…"}
                  </div>
                )}

                {showError && (
                  <div className="q-error" role="alert">
                    <span>{error}</span>
                    {!question ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={loadFirst}
                      >
                        Try again
                      </button>
                    ) : (
                      secondsLeft === 0 && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            setFails(0);
                            submitAndNext(true);
                          }}
                        >
                          Try again
                        </button>
                      )
                    )}
                  </div>
                )}

                <div className="q-footer">
                  <div className="autosave">
                    {hasResponse
                      ? "Answer saved when you go to the next question"
                      : "Answer this question to continue"}
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={
                      loading ||
                      !question ||
                      !hasResponse ||
                      secondsLeft === 0
                    }
                    onClick={handleNext}
                  >
                    {isLastQuestion ? "Finish section" : "Next question"}
                  </button>
                </div>
              </section>

              <aside className="card nav-card">
                <h3 className="nav-title">Question navigator</h3>
                <p className="nav-sub">Questions are answered in order.</p>

                <div className="nav-grid">
                  {Array.from({ length: section.count }, (_, i) => {
                    const cls =
                      i + 1 === qNumber
                        ? "nav-btn nav-current"
                        : i + 1 < qNumber
                          ? "nav-btn nav-answered"
                          : "nav-btn";
                    return (
                      <button key={i} type="button" className={cls} disabled>
                        {i + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="legend">
                  <span>
                    <i className="lg lg-answered" /> Answered
                  </span>
                  <span>
                    <i className="lg lg-current" /> Current
                  </span>
                  <span>
                    <i className="lg lg-un" /> Unanswered
                  </span>
                </div>

                <div className="notice">
                  <div className="notice-title">
                    After {section.minutes} minutes, Section {section.key} locks
                  </div>
                  <div className="notice-text">
                    {sectionIndex < SECTIONS.length - 1
                      ? `and Section ${SECTIONS[sectionIndex + 1].key} opens.`
                      : "and the assessment is submitted."}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
      {warning && !finished && !warning.final && (
        <div role="presentation" style={{ position: "fixed", inset: 0, background: "rgba(16,24,40,.55)", display: "grid", placeItems: "center", zIndex: 1000, padding: 20 }}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="lockdown-title" style={{ background: "white", borderRadius: 12, padding: 24, maxWidth: 440, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,.25)" }}>
            <h2 id="lockdown-title">{violations.length === 1 ? "First attempt warning" : "Final warning"}</h2>
            <p>{warning.activity}. This is attempt {violations.length} of {MAX_VIOLATIONS}. {violations.length === MAX_VIOLATIONS - 1 ? "One more exit will automatically submit your exam." : "Return to the exam and remain in full-screen mode."}</p>
            <button className="btn btn-primary" onClick={() => { setWarning(null); document.documentElement.requestFullscreen?.().catch(() => {}); }}>Return to exam</button>
          </section>
        </div>
      )}
    </div>
  );
}
