import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerOfflineApp } from '@/lib/offlineRegistration';

void registerOfflineApp().catch(() => console.warn('A abertura offline não pôde ser preparada.'));

// Initialize app
const rootEl = document.getElementById("root")!;
const root = createRoot(rootEl);
root.render(<App />);
