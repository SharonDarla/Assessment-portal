// In production, frontend and API share one origin. Local development keeps
// the API on its separate FastAPI port.
const isLocalHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
export const API_BASE_URL = isLocalHost
  ? `${window.location.protocol}//${window.location.hostname}:8000`
  : window.location.origin;

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  if (!response.ok) {
    let body = null;
    try { body = await response.json(); } catch { /* response may have no JSON body */ }
    const error = new Error(`Request failed (${response.status})`);
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return response.json();
}

const postJson = (path, body) => request(path, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const getStudents = () => request("/students/");
export const getStudentsByCollege = (collegeName) =>
  request(`/students/?college_name=${encodeURIComponent(collegeName)}`);
export const createRegistration = (registration) => postJson("/registrations", registration);
export const submitAnswer = (answer) => postJson("/answers", answer);
export const autoSubmitExam = (payload) => postJson("/answers/auto-submit", payload);
console.log(API_BASE_URL)