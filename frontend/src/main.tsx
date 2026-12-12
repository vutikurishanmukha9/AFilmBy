import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/courier-prime/latin-400.css'
import '@fontsource/courier-prime/latin-700.css'
import '@fontsource/noto-sans-telugu/400.css'
import '@fontsource/noto-sans-telugu/700.css'
import '@fontsource/noto-sans-devanagari/400.css'
import '@fontsource/noto-sans-devanagari/700.css'
import { App } from './App'
import './styles.css'
import './studio.css'
import './home.css'

createRoot(document.getElementById('root')!).render(<App />)
