import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './App.css'
import AudioUploader from './AudioUploader.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AudioUploader />
  </StrictMode>,
)
