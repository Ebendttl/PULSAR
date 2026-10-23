import { DAppKitProvider } from "@mysten/dapp-kit-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { dAppKit } from "./app/dapp-kit.ts";
import { ToastProvider } from "./components/Toast.tsx";
import "./styles/global.css";
import "./styles/pages.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 4_000, retry: 2, refetchOnWindowFocus: true } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <DAppKitProvider dAppKit={dAppKit}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </DAppKitProvider>
    </QueryClientProvider>
  </StrictMode>,
);
