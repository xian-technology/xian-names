import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { typeCommasAsPoints } from "@xian-tech/client";
import { enableWalletConnect, ToastProvider, WalletProvider } from "@xian-tech/web-kit";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { WALLET_DOCS } from "./components/Shell";
import { getClient } from "./lib/chain";
import { labelAt } from "./lib/address";
import { routesAt } from "./pages";
import "./styles/base.css";
import "./styles/pages.css";

// The address of a name only shows its page, so no wallet connects there.
const shows = labelAt(location.host) !== null;

// The project ID is public. An empty VITE_WALLETCONNECT_PROJECT_ID leaves only the browser extension.
if (!shows) enableWalletConnect({
  projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? "5b4c41698ebed6e52ba745b9111eada9",
  name: "Xian Names",
  description: "A name for your account",
  network: getClient,
  walletUrl: WALLET_DOCS
});

typeCommasAsPoints(document);

const page = <RouterProvider router={createBrowserRouter(routesAt(location.host))} />;
const queries = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 3_000 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <ToastProvider>
        {shows ? page : <WalletProvider>{page}</WalletProvider>}
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>
);
