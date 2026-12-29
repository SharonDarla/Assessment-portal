import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { setExamMediaStream, stopExamMedia } from "../mediaSession";
import { ArrowLeft, ArrowRight, Clock3, ListChecks, ShieldAlert, Save, Wifi, MonitorOff, Camera, Mic } from "lucide-react";
import "./exam_instructions.css";

/* ------------------------------------------------------------------
   SAMPLE DATA  (replace with API responses later)
------------------------------------------------------------------ */
const SECTIONS = [
  { key: "A", name: "Technical", type: "MCQ", minutes: 15, questions: 15 },
  { key: "B", name: "Logical", type: "MCQ", minutes: 25, questions: 25 },
  { key: "C", name: "Verbal", type: "MCQ", minutes: 10, questions: 10 },
  { key: "D", name: "Coding", type: "Programming", minutes: 10, questions: 3 },
];


const RULES = [
  { icon: Clock3, title: "Each section is timed", text: "When a section's timer ends, it locks automatically and the next section opens. You cannot return to a locked section." },
  
  { icon: Save, title: "Answers save automatically", text: "Every answer is saved as you select it. You do not need to submit each question." },
  { icon: Wifi, title: "Keep a stable connection", text: "Use a reliable internet connection. Do not refresh or close the browser during the exam." },
  { icon: MonitorOff, title: "Stay in full screen", text: "The exam starts in full-screen mode. Leaving the tab, losing focus, or exiting full screen is recorded and can lead to automatic submission after three violations." },
  { icon: ShieldAlert, title: "No malpractice", text: "Copying, sharing answers or using unfair means will lead to disqualification." },
];
export default function ExamInstructions() {
  const navigate = useNavigate();
  const location = useLocation();
  const { registrationId, setName } = location.state || {};
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPrivacyPrompt, setShowPrivacyPrompt] = useState(false);
  const [mediaStream, setMediaStream] = useState(null);
  const [videoStream, setVideoStream] = useState(null);
  const [audioStream, setAudioStream] = useState(null);
  const totalMinutes = SECTIONS.reduce((sum, s) => sum + s.minutes, 0);
  const totalQuestions = SECTIONS.reduce((sum, s) => sum + s.questions, 0);
const handleStartExam = async () => {
    setError("");
    setShowPrivacyPrompt(true);
  };

  const enableVideo = async () => {
    try {
      setError("");
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires a supported browser on HTTPS or localhost.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setVideoStream(stream);
      const combined = new MediaStream([...stream.getVideoTracks(), ...(audioStream?.getAudioTracks() || [])]);
      setMediaStream(combined);
      setExamMediaStream(combined);
    } catch (err) {
      setError(err.name === "NotAllowedError" ? "Camera permission was not granted. Allow camera access in your browser settings and try again." : err.message || "Could not access the camera.");
    }
  };

  const enableAudio = async () => {
    try {
      setError("");
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access requires a supported browser on HTTPS or localhost.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
      setAudioStream(stream);
      const combined = new MediaStream([...(videoStream?.getVideoTracks() || []), ...stream.getAudioTracks()]);
      setMediaStream(combined);
      setExamMediaStream(combined);
    } catch (err) {
      setError(err.name === "NotAllowedError" ? "Microphone permission was not granted. Allow microphone access in your browser settings and try again." : err.message || "Could not access the microphone.");
    }
  };

  const disableVideo = () => { videoStream?.getTracks().forEach((track) => track.stop()); setVideoStream(null); const rest = audioStream ? new MediaStream(audioStream.getAudioTracks()) : null; setMediaStream(rest); setExamMediaStream(rest); };
  const disableAudio = () => { audioStream?.getTracks().forEach((track) => track.stop()); setAudioStream(null); const rest = videoStream ? new MediaStream(videoStream.getVideoTracks()) : null; setMediaStream(rest); setExamMediaStream(rest); };

  const confirmStartExam = async () => {
    if (!registrationId) {
      setError("Registration not found. Please register again.");
      return;
    }
    if (!setName) {
      setError("Question set not found. Please register again.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // Ask for fullscreen directly from the user gesture. Browsers reject
      // fullscreen requests that are not initiated by a user action.
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (!document.fullscreenElement) throw new Error("Please allow full-screen mode to start the exam.");
      sessionStorage.removeItem("exam_state");
      sessionStorage.removeItem("exam_violations");
      sessionStorage.removeItem("exam_auto_submitted");
      sessionStorage.setItem("exam_active", "true");
      // Media is held live in this page only; the app has no recording or upload endpoint.
      navigate("/examLobby", { state: { registrationId, setName } });
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="ins-page">
      {/* Header */}
      <header className="ins-topbar">
        <div className="ins-breadcrumb">
          <span>Assessment portal</span>
          <b>/ Exam instructions</b>
        </div>
        <div className="ins-account">
          <div className="ins-avatar">KS</div>
      <div>
            <strong>Kosmos Portal</strong>
            <span>Recruitment assessment</span>
          </div>
        </div>
      </header>

      <main className="ins-content">
        {/* Heading */}
        <div className="ins-heading">
          <div>
            <div className="ins-eyebrow">STUDENT PORTAL&nbsp; · &nbsp;STEP 2 OF 3</div>
            <h1>Exam instructions</h1>
            <p>Read everything carefully before you begin the assessment.</p>
          </div>
          <span className="ins-pill">
            <i />
            Ready to start
          </span>
        </div>

        {/* Summary stats */}
        <div className="ins-stats">
          <div className="ins-stat">
            <span>Total duration</span>
            <strong>{totalMinutes} min</strong>
          </div>
          <div className="ins-stat">
            <span>Sections</span>
            <strong>{SECTIONS.length}</strong>
          </div>
          <div className="ins-stat">
            <span>Total questions</span>
            <strong>{totalQuestions}</strong>
          </div>
        </div>

       <div className="ins-grid">
  {/* Sections table */}
  <section className="ins-card">
    <h2>Assessment structure</h2>
    <p className="ins-sub">Sections open one after another in this order.</p>

    <div className="ins-table-wrap">
      <table className="ins-table">
        <thead>
          <tr>
            <th>Section</th>
            <th>Type</th>
            <th>Questions</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {SECTIONS.map((s) => (
            <tr key={s.key}>
              <td>
                <span className="ins-key">{s.key}</span>
                {s.name}
              </td>
              <td>{s.type}</td>
              <td>{s.questions}</td>
              <td>{s.minutes} min</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>

  {/* Rules */}
  <section className="ins-card">
    <h2>Rules and guidelines</h2>
    <p className="ins-sub">Please follow these during the assessment.</p>

    <div className="ins-rules">
      {RULES.map(({ icon: Icon, title, text }) => (
        <div className="ins-rule" key={title}>
          <div className="ins-rule-icon">
            <Icon size={20} />
          </div>
          <div>
            <strong>{title}</strong>
            <p>{text}</p>
          </div>
        </div>
      ))}
    </div>
  </section>

  {/* Before you start (now under Rules) */}
  <section className="ins-card ins-side">
    <h2>Before you start</h2>
    <p className="ins-sub">Confirm you are ready.</p>

    <label className="ins-check">
      <input
        type="checkbox"
        checked={agreed}
        onChange={(e) => setAgreed(e.target.checked)}
      />
      <span>I have read and understood the instructions and agree to follow the exam rules.</span>
    </label>

    <div className="ins-warning">
      <strong>Timer starts immediately</strong>
      <span>The first section begins as soon as you click Start exam.</span>
    </div>
      <p className="ins-sub">Leaving the exam screen uses one of three allowed attempts. The first two exits show a warning; the third automatically submits the exam. Browser monitoring cannot block operating-system shortcuts, other devices, screenshots, or developer tools.</p>

  <div>
 {error && <div className="ins-error">{error}</div>}

<button
  type="button"
  className="ins-start"
  disabled={!agreed || loading}
  onClick={handleStartExam}
>
  {loading ? "Starting..." : "Start exam"}
  {!loading && <ArrowRight size={17} strokeWidth={2.2} />}
</button>
  </div>
  </section>
</div>
      </main>
      {showPrivacyPrompt && (
        <div role="presentation" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(16,24,40,.6)", display: "grid", placeItems: "center", padding: 20 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="exam-privacy-title" style={{ background: "#fff", borderRadius: 14, padding: 28, maxWidth: 520, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,.25)" }}>
            <h2 id="exam-privacy-title">Enable devices</h2>
            <div className="ins-device-toggles">
              <div className="ins-device-row">
                <span className="ins-device-label"><Camera size={20} /> Camera</span>
                <button type="button" role="switch" aria-checked={Boolean(videoStream)} aria-label="Camera" className={`ins-device-switch ${videoStream ? "is-on" : ""}`} onClick={videoStream ? disableVideo : enableVideo}><span className="ins-device-knob"><Camera size={14} /></span></button>
              </div>
              <div className="ins-device-row">
                <span className="ins-device-label"><Mic size={20} /> Microphone</span>
                <button type="button" role="switch" aria-checked={Boolean(audioStream)} aria-label="Microphone" className={`ins-device-switch ${audioStream ? "is-on" : ""}`} onClick={audioStream ? disableAudio : enableAudio}><span className="ins-device-knob"><Mic size={14} /></span></button>
              </div>
            </div>
            {videoStream && <video autoPlay muted playsInline ref={(element) => { if (element && element.srcObject !== videoStream) element.srcObject = videoStream; }} style={{ width: "100%", maxHeight: 200, objectFit: "cover", borderRadius: 8, background: "#111" }} />}
            {audioStream && <p role="status">Microphone enabled</p>}
            {error && <div className="ins-error" role="alert">{error}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 20 }}>
              <button type="button" className="ins-start" style={{ background: "#eef2f7", color: "#183153" }} disabled={loading} onClick={() => { disableVideo(); disableAudio(); stopExamMedia(); setShowPrivacyPrompt(false); setError(""); }}>Cancel</button>
              <button type="button" className="ins-start" disabled={loading || !videoStream || !audioStream} onClick={confirmStartExam}>{loading ? "Starting..." : videoStream && audioStream ? "Continue to exam" : "Turn on camera and microphone"}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
