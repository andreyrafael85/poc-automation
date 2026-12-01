import React from "react";
import ReactDOM from "react-dom/client";
import { AppRoot } from "@dynatrace/strato-components/core";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import { loadDevIdentity } from "./app/config/identity";
import "./app/engine/engine.css";
import "./app/engine/spectrum.css";
// Next release (Strato): loaded last — neutral surfaces on screen, the deck capture stage untouched.
import "./app/engine/strato-surfaces.css";

const root = ReactDOM.createRoot(document.getElementById("root")!);
// Local dev only: who is signed in comes from the SSO session when there is no platform shell (config/identity.ts).
void loadDevIdentity().finally(() => root.render(
  <AppRoot>
    <BrowserRouter basename="ui">
      <App />
    </BrowserRouter>
  </AppRoot>
));
