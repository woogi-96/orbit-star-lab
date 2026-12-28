import { createRoot } from "react-dom/client";
import "./design-system/index.css";
import { boot } from "./app/boot.js";
import { App } from "./app/ui/App.jsx";
import { keepTimersSteady } from "./platform/steady-timers.js";

keepTimersSteady();
boot();
createRoot(document.getElementById("app")).render(<App />);
