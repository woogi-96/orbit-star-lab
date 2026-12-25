import { createRoot } from "react-dom/client";
import "./design-system/index.css";
import { boot } from "./app/boot.js";
import { App } from "./app/ui/App.jsx";

boot();
createRoot(document.getElementById("app")).render(<App />);
