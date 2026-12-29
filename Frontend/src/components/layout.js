import { Outlet } from "react-router-dom";
import Sidebar from "./sidebar";

// Uses .app-shell / .main-column from your register.css
export default function Layout() {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-column">
        <Outlet />
      </div>
    </div>
  );
}