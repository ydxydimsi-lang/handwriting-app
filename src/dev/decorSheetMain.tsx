// 開發用：裝飾錨點比較圖 (npm run dev → http://localhost:5173/decor-sheet.html)
// 唔會包入正式 build (vite build 只用 index.html)
import { createRoot } from 'react-dom/client';
import '../index.css';
import { DecorSheet } from './DecorSheet';

createRoot(document.getElementById('root')!).render(<DecorSheet />);
