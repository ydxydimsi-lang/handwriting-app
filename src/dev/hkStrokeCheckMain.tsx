// 開發用：香港筆順核實工具 (npm run dev → http://localhost:5173/hk-stroke-check.html)
// 唔會包入正式 build (vite build 只用 index.html)
import { createRoot } from 'react-dom/client';
import '../index.css';
import { HkStrokeCheck } from './HkStrokeCheck';

createRoot(document.getElementById('root')!).render(<HkStrokeCheck />);
