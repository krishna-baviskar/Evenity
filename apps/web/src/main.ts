import { createRoot } from 'react-dom/client';
import './style.css';

const root = document.getElementById('root');

if (!root) throw new Error('Evenity is missing its React root element.');

createRoot(root).render(null);
