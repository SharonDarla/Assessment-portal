import { useState, useMemo, useEffect } from "react";
import './register.css'
import {
  Clock3,
  ListChecks,
  LockKeyhole,
  ArrowRight,
  Search,
  ChevronDown
} from "lucide-react";
import companyLogo from "./assests/company-logo.png";
import { useNavigate } from "react-router-dom";
import { getStudents, getStudentsByCollege, createRegistration } from "../api";

/* Styles for the searchable dropdowns. Embedded here so they always apply,
   with selectors specific enough to override the existing ".form-field input" rule. */
const SEARCH_SELECT_CSS = `
.form-field .ss { position: relative; width: 100%; display: block; }

.form-field .ss .ss-input {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  padding: 0 14px;
  box-sizing: border-box;
  border: 1px solid #d5dbe8;
  border-radius: 10px;
  background: #fff;
  font: inherit;
  font-size: 14px;
  color: #1c2a4a;
  transition: border-color .15s, box-shadow .15s;
}
.form-field .ss .ss-input.with-icon { padding-left: 42px; }
.form-field .ss .ss-input.with-chevron { padding-right: 42px; }
.form-field .ss .ss-input::placeholder { color: #8d97ad; }
.form-field .ss .ss-input:focus {
  outline: none;
  border-color: #1f4ba0;
  box-shadow: 0 0 0 3px rgba(31, 75, 160, .14);
}
.form-field .ss .ss-input:disabled { background: #f4f6fb; cursor: not-allowed; }
.form-field .ss.has-error .ss-input { border-color: #d64545; }

.form-field .ss .ss-icon,
.form-field .ss .ss-chevron {
  position: absolute;
  top: 24px;
  transform: translateY(-50%);
  color: #7c88a3;
  pointer-events: none;
}
.form-field .ss .ss-icon { left: 14px; }
.form-field .ss .ss-chevron { right: 14px; transition: transform .15s; }
.form-field .ss .ss-chevron.open { transform: translateY(-50%) rotate(180deg); }
.form-field .ss:focus-within .ss-icon { color: #1f4ba0; }
.form-field .ss.is-disabled .ss-icon,
.form-field .ss.is-disabled .ss-chevron { opacity: .5; }

.form-field .ss .ss-list {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 30;
  margin: 0;
  padding: 6px;
  list-style: none;
  max-height: 240px;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #d5dbe8;
  border-radius: 12px;
  box-shadow: 0 12px 28px rgba(20, 40, 90, .14);
}
.form-field .ss .ss-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding: 10px 12px;
  list-style: none;
  border-radius: 8px;
  font-size: 14px;
  color: #1c2a4a;
  cursor: pointer;
}
.form-field .ss .ss-list li.active { background: #eaf0fb; }
.form-field .ss .ss-label { font-weight: 600; }
.form-field .ss .ss-sub { font-size: 13px; color: #6b7691; white-space: nowrap; }
.form-field .ss .ss-list mark {
  background: #dbe6fa;
  color: #1f4ba0;
  border-radius: 3px;
  padding: 0 1px;
}
.form-field .ss .ss-list li.ss-empty {
  justify-content: center;
  color: #6b7691;
  cursor: default;
}

.form-field input[readonly] {
  background: #f4f6fb;
  color: #3b4660;
  cursor: default;
}
`;

const initialForm = {
  collegeName: "",
  rollNumber: "",
  fullName: "",
  email: "",
  branch: ""
};

const autoFields = { fullName: "", email: "", branch: "" };

export default function Register({ onRegister }) {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [collegeText, setCollegeText] = useState("");
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [matched, setMatched] = useState(false);
  const [colleges, setColleges] = useState([]);
  const [students, setStudents] = useState([]);
  const [completed, setCompleted] = useState(false);
  const navigate = useNavigate();

  /* ---------- Load colleges once (unique college_name from /students/) ---------- */
useEffect(() => {
  getStudents()
    .then((data) =>
      setColleges([...new Set(data.map((s) => s.college_name))].sort())
    )
    .catch((err) => {
      console.error("Colleges load failed:", err);
      setNotice("Could not load colleges. Please try again.");
    });
}, []);

  /* ---------- College ---------- */
  const collegeSelected = Boolean(form.collegeName) && collegeText === form.collegeName;

  const collegeOptions = useMemo(() => {
    const q = collegeSelected ? "" : collegeText.trim().toLowerCase();
    return colleges
      .filter((c) => c.toLowerCase().includes(q))
      .map((c) => ({ key: c, label: c }));
  }, [colleges, collegeText, collegeSelected]);

  const handleCollegeText = (value) => {
    setCollegeText(value);
    setForm(initialForm); // typing again clears the selection and auto-filled data
    setStudents([]);
    setMatched(false);
    setErrors({});
    setNotice("");
  };

  const handleCollegeSelect = async (option) => {
    setCollegeText(option.label);
    setForm({ ...initialForm, collegeName: option.label });
    setStudents([]);
    setMatched(false);
    setErrors({});
    setNotice("");

    try {
      setStudents(await getStudentsByCollege(option.label));
    } catch {
      setStudents([]);
      setNotice("Could not load roll numbers. Please try again.");
    }
  };

  /* ---------- Roll number ---------- */
  const rollOptions = useMemo(() => {
    if (!form.collegeName) return [];
    const q = matched ? "" : form.rollNumber.trim().toLowerCase();
    return students
      .filter((s) => s.roll_number.toLowerCase().includes(q))
      .slice(0, 6)
      .map((s) => ({
        key: s.roll_number,
        label: s.roll_number,
        sub: s.student_name
      }));
  }, [students, form.collegeName, form.rollNumber, matched]);

  const fillFromStudent = (student) => {
    setForm((current) => ({
      ...current,
      rollNumber: student.roll_number,
      fullName: student.student_name,
      email: student.email,
      branch: student.branch
    }));
    setMatched(true);
    setErrors({});
    setNotice("");
  };

  const handleRollText = (value) => {
    const exact = students.find(
      (s) => s.roll_number.toLowerCase() === value.trim().toLowerCase()
    );

    if (exact) {
      fillFromStudent(exact);
      return;
    }

    setForm((current) => ({ ...current, rollNumber: value, ...autoFields }));
    setMatched(false);
    setErrors((current) => ({ ...current, rollNumber: "" }));
    setNotice("");
  };

  const handleRollSelect = (option) => {
    const student = students.find((s) => s.roll_number === option.key);
    if (student) fillFromStudent(student);
  };

  /* ---------- Submit ---------- */
 const handleContinue = async (event) => {
  event.preventDefault();
  if (loading) return;

  const nextErrors = {};

  if (!form.collegeName) {
    nextErrors.collegeName = "Select your college from the list";
  }

  if (!form.rollNumber.trim()) {
    nextErrors.rollNumber = "This field is required";
  } else if (!matched) {
    nextErrors.rollNumber = "That roll number is not listed for the selected college. Please check both details and try again.";
  }

  setErrors(nextErrors);
  if (Object.keys(nextErrors).length > 0) return;

  setLoading(true);
  setNotice("");

  try {
    let data;
    try {
      data = await createRegistration({
        college_name: form.collegeName,
        roll_number: form.rollNumber,
      });
    } catch (requestError) {
  const err = requestError.body || {};
  console.log("Status:", requestError.status);
  console.log("Backend validation error:", err);

  const apiError = err?.error;
  const message =
    apiError?.message ||
    (typeof err?.detail === "string" ? err.detail : null) ||
    "Registration failed. Please try again.";

  const customError = new Error(message);
  customError.code = apiError?.code;
  customError.field = apiError?.field;
  throw customError;
}

    // adjust the key to match your API response
    const registrationId = data.registration_id ?? data.id;
    if (!registrationId) throw new Error("Registration ID missing in response");
    const setName = data.set_name;
    if (!setName) throw new Error("Question set missing in registration response");
    if (data.submitted_at || ["submitted", "auto_submitted", "completed"].includes(String(data.exam_status || "").toLowerCase())) {
      setCompleted(true);
      setLoading(false);
      return;
    }
    // Remove legacy identity values; exam identity now travels in router state.
    sessionStorage.removeItem("registration_id");
    sessionStorage.removeItem("set_name");

    if (onRegister) await onRegister({ ...form });

    navigate("/examInstructions", { state: { registrationId, setName } });
 } catch (error) {
  console.error("Registration failed:", error);
  setLoading(false);

  if (error.field === "roll_number") {
    setErrors((prev) => ({ ...prev, rollNumber: error.message }));
  } else {
    setNotice(error.message || "Registration failed. Please try again.");
  }
}
 }

  return (
    <div className="app-shell">
      <style>{SEARCH_SELECT_CSS}</style>
      <div className="main-column">

        {/* Header */}
        <header className="topbar">

          <div className="breadcrumb">
            <span>Assessment portal</span>
            <b>/ Student registration</b>
          </div>

          <div className="account">
            <div className="avatar">KS</div>

            <div>
              <strong>Kosmos Portal</strong>
              <span>Recruitment assessment</span>
            </div>
          </div>

        </header>

        {/* Page content */}
        <main className="page-content">

          <div className="page-heading">

            <div>
              <div className="eyebrow">
                STUDENT PORTAL&nbsp; · &nbsp;STEP 1 OF 3
              </div>

              <h1>Register for your assessment</h1>

              <p>
                Enter your college details to reserve your exam access.
              </p>
            </div>

            <span className="status-pill">
              <i />
              {completed ? "Exam completed" : "Registration open"}
            </span>

          </div>

          <div className="content-grid">

            {/* Registration form */}
            {completed ? (
              <section className="registration-card completed-card" role="status" aria-live="polite">
                <div className="card-heading">
                  <h2>You have already completed the exam</h2>
                  <p>Your exam submission is recorded. You do not need to register or start again. Contact the exam administrator if you need help.</p>
                </div>
              </section>
            ) : <section className="registration-card">

              <div className="card-heading">
                <h2>Student details</h2>

                <p>
                  Select your college and roll number. Remaining details fill automatically.
                </p>
              </div>

              <form onSubmit={handleContinue} noValidate>

                <div className="form-grid">

                  {/* 1. College – searchable dropdown */}
                  <SearchSelect
                    id="collegeName"
                    label="College name"
                    placeholder="Search or select your college"
                    text={collegeText}
                    onTextChange={handleCollegeText}
                    options={collegeOptions}
                    onSelect={handleCollegeSelect}
                    emptyText="No college found"
                    error={errors.collegeName}
                    showChevron
                  />

                  {/* 2. Roll number – searchable */}
              <SearchSelect
  id="rollNumber"
  label="Roll number"
  placeholder={
    form.collegeName
      ? "Search your roll number"
      : "Select a college first"
  }
  text={form.rollNumber}
  onTextChange={handleRollText}
  options={rollOptions}
  onSelect={handleRollSelect}
  emptyText="No matching roll number"
  disabled={!form.collegeName}
  locked={matched}
  error={errors.rollNumber}
  showSearchIcon
/>

                  {/* Auto-filled, read-only */}
                  <ReadOnlyField
                    label="Full name"
                    value={form.fullName}
                  />

                  <ReadOnlyField
                    label="Email address"
                    value={form.email}
                  />

                  <ReadOnlyField
                    label="Branch / department"
                    value={form.branch}
                  />

                </div>

                {notice && (
                  <div className="notice" role="status">
                    {notice}
                  </div>
                )}

                <div className="form-actions">
<button
  type="submit"
  className="continue-button"
  disabled={!form.rollNumber || loading}
>
  {loading ? (
    <>
      <span className="btn-spinner" /> Please wait...
    </>
  ) : (
    <>
      Continue to instructions <ArrowRight size={17} strokeWidth={2.2} />
    </>
  )}
</button>
                  {/* <button
                    className="continue-button"
                    type="submit"
                  >

                    Continue to instructions

                    <ArrowRight
                      size={17}
                      strokeWidth={2.2}
                    />
                  </button> */}

                </div>

              </form>

            </section>}

            {/* Information panel */}
            <aside className="info-card">

              <div className="company-panel">

                <img
                  src={companyLogo}
                  alt="Kosmos Software and Data Tech logo"
                />

                <strong>
                  KOSMOS SOFTWARE AND DATA TECH
                </strong>

                <span>
                  Campus Recruitment Assessment
                </span>

              </div>

              <Feature
                icon={Clock3}
                title="Timed assessment"
                description="Four sections with individual timers."
              />

              <Feature
                icon={ListChecks}
                title="Automatic question set"
                description="Your assigned set stays fixed."
              />

              <Feature
                icon={LockKeyhole}
                title="Private results"
                description="Only authorized admins can view results."
              />

            </aside>

          </div>

        </main>

      </div>
    </div>
  );
}

/* Searchable dropdown (used for college and roll number) */
function SearchSelect({
  id,
  label,
  text,
  onTextChange,
  options,
  onSelect,
  placeholder,
  disabled = false,
  locked = false,
  error,
  emptyText = "No results",
  highlightQuery = "",
  showSearchIcon = false,
  showChevron = false
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const pick = (option) => {
    onSelect(option);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open && options[active]) {
      event.preventDefault();
      pick(options[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="form-field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>

      <div className={`ss ${disabled ? "is-disabled" : ""} ${error ? "has-error" : ""}`}>

        {showSearchIcon && <Search className="ss-icon" size={18} />}

        <input
          id={id}
          className={`ss-input ${showSearchIcon ? "with-icon" : ""} ${showChevron ? "with-chevron" : ""}`}
          type="text"
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            onTextChange(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />

        {showChevron && (
          <ChevronDown className={`ss-chevron ${open ? "open" : ""}`} size={18} />
        )}

      {open && !disabled && !locked && (
  <ul className="ss-list" role="listbox">
            {options.length > 0 ? (
              options.map((option, index) => (
                <li
                  key={option.key}
                  role="option"
                  aria-selected={index === active}
                  className={index === active ? "active" : ""}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(option);
                  }}
                >
                  <span className="ss-label">
                    <Highlight text={option.label} query={highlightQuery} />
                  </span>
                  {option.sub && <span className="ss-sub">{option.sub}</span>}
                </li>
              ))
            ) : (
              <li className="ss-empty">{emptyText}</li>
            )}
          </ul>
        )}
      </div>

      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

function Highlight({ text, query }) {
  const q = query.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;

  if (i < 0) return text;

  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/* Auto-filled, read-only field */
function ReadOnlyField({ label, value }) {
  return (
    <label className="form-field">
      <span className="field-label">{label}</span>

      <input
        type="text"
        value={value}
        placeholder="Filled automatically"
        readOnly
        tabIndex={-1}
        autoComplete="off"
      />
    </label>
  );
}

/* Reusable feature component */
function Feature({ icon: Icon, title, description }) {
  return (
    <div className="feature">

      <div className="feature-icon">
        <Icon size={22} />
      </div>

      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>

    </div>
  );
}
