import React from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { TimePrintApp, browserStorage } from "@timeprint/ui";
import { createNativeStorage } from "./storage";
import "@timeprint/ui/styles.css";

const nativeStorage = createNativeStorage(invoke);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <TimePrintApp storage={isTauri() ? nativeStorage : browserStorage} native={isTauri()} />
  </React.StrictMode>,
);
