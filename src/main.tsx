import { createRoot } from 'react-dom/client';
import './styles/base.css';
import './styles/book.css';
import './styles/views.css';
import { App } from './App.tsx';
import { loadSettings } from './store/app.ts';

void loadSettings().finally(() => createRoot(document.getElementById('root')!).render(<App />));
