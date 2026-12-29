import React, { useEffect } from 'react'
import { Route, Routes } from 'react-router-dom';
import Layout from './components/layout'
import Register from './components/register'
import ExamLobby from './components/exam_lobby'
import ExamInstructions  from './components/exam_instructions'
import {API_BASE_URL} from './api.js'

function App() {
// useEffect(()=>{
//     fetch("http://localhost:8000/students/")
//   .then((data)=>data.json()).then((data)=>console.log(data))
//   .catch(err=>console.log(err))
// },[])
  console.log(API_BASE_URL)
  return (
    <Routes>

      {/* Pages that show the sidebar */}
      <Route element={<Layout />}>
        <Route path="/" element={<Register />} />
        <Route path="/register" element={<Register />} />

        {/* Exam routes */}
        <Route path="/examLobby" element={<ExamLobby />} />
        
        <Route path="/examInstructions" element={<ExamInstructions />} />
        {/* <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/verbal" element={<Verbal />} />
        <Route path="/aptitude" element={<Aptitude />} />
        <Route path="/coding" element={<Coding />} />
        <Route path="/results" element={<Results />} /> */}
      </Route>

      {/* Pages without the sidebar, e.g. login */}
      {/* <Route path="/login" element={<Login />} /> */}

      {/* Invalid URL */}
      <Route path="*" element={<h2>404 - Page Not Found</h2>} />

    </Routes>
  );
}

export default App;