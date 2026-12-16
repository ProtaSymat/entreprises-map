import React from "react";
import ReactDOM from "react-dom/client";
import "leaflet/dist/leaflet.css";
import "./styles.css";
import App from "./App";
import { ContactsProvider } from "./hooks/useContacts";
import { installPinStyles } from "./lib/pinStyles";
import { inject } from "@vercel/analytics";

installPinStyles();
inject();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ContactsProvider>
      <App />
    </ContactsProvider>
  </React.StrictMode>,
);
