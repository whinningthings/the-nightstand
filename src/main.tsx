import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

if (new URLSearchParams(window.location.search).has('desktop')) {
  document.documentElement.classList.add('desktop')
}

const root = document.getElementById('root')
if (!root) throw new Error('No root element. The page is having a quiet crisis.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
