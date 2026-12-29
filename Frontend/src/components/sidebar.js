// import { useNavigate, useLocation } from "react-router-dom";
// import companyLogo from "./assests/company-logo.png";

// // Adjust the paths to match your routes
// const navItems = [
//   { label: "Student registration", icon: "R", path: "/" },
//   { label: "Exam instructions", icon: "I", path: "/examInstructions" },

//   { label: "Exam in progress", icon: "E", path: "/examLobby" },

// ];

// export default function Sidebar() {
//   const navigate = useNavigate();
//   const { pathname } = useLocation();

//   return (
//     <aside className="sidebar">
//       <div className="brand-frame">
//         <img src={companyLogo} alt="Kosmos Software and Data Tech" />
//       </div>

//       <div className="sidebar-caption">ASSESSMENT PREVIEW</div>

//       <nav className="side-nav" aria-label="Assessment preview">
//         {navItems.map((item) => (
//           <button
//             type="button"
//             key={item.label}
//             className={`nav-item ${pathname === item.path ? "active" : ""}`}
//             onClick={() => navigate(item.path)}
//           >
//             <span className="nav-letter">{item.icon}</span>
//             <span>{item.label}</span>
//           </button>
//         ))}
//       </nav>
//     </aside>
//   );
// }
import { useLocation } from "react-router-dom";
import { Check, HelpCircle } from "lucide-react";
import companyLogo from "./assests/company-logo.png";
import './sidebar.css'
const steps = [
  { label: "Registration", hint: "Verify your details", path: "/" },
  { label: "Instructions", hint: "Read the rules", path: "/examInstructions" },
  { label: "Exam", hint: "Four timed sections", path: "/examLobby" },
];

export default function Sidebar() {
  const { pathname } = useLocation();

  const found = steps.findIndex((s) => s.path === pathname);
  const current = found === -1 ? 0 : found;

  return (
    <aside className="sidebar">
      <div className="brand-frame">
        <img src={companyLogo} alt="Kosmos Software and Data Tech" />
      </div>

      <div className="sidebar-caption">ASSESSMENT</div>

      <ol className="steps" aria-label="Assessment progress">
        {steps.map((step, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          return (
            <li
              key={step.path}
              className={`step ${state}`}
              aria-current={state === "active" ? "step" : undefined}
            >
              <span className="step-dot">
                {state === "done" ? <Check size={13} strokeWidth={3} /> : i + 1}
              </span>
              <span className="step-text">
                {step.label}
                <small>{state === "done" ? "Completed" : step.hint}</small>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="help-card">
        <strong>
          <HelpCircle size={15} /> Need help?
        </strong>
        <p>Ask your invigilator before you start the exam.</p>
      </div>
    </aside>
  );
}
