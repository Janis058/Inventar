import { Redirect, Route, Switch, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { Shell } from "@/components/layout/Shell";

import { lazy, Suspense } from "react";
const Settings = lazy(() => import("@/pages/Settings"));
import Home from "@/pages/Home";
const BoxDetail = lazy(() => import("@/pages/BoxDetail"));
import NotFound from "@/pages/NotFound";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchInterval: 15000,
      retry: 1,
    },
  },
});

function Router() {
  return (
    <Shell>
      <Switch>
        <Route path="/admin">
          <Redirect to="/einstellungen" replace />
        </Route>
        <Route path="/einstellungen">
          <Suspense
            fallback={
              <p className="p-8 text-center">Einstellungen werden geladen …</p>
            }
          >
            <Settings />
          </Suspense>
        </Route>
        <Route path="/">
          <Home key="/" />
        </Route>
        <Route path="/werkzeuge">
          <Home key="/werkzeuge" />
        </Route>
        <Route path="/ausleihen">
          <Home key="/ausleihen" />
        </Route>
        <Route path="/boxes/:id">
          <Suspense
            fallback={
              <p className="blank" role="status">
                Kiste wird geladen …
              </p>
            }
          >
            <BoxDetail />
          </Suspense>
        </Route>
        <Route component={NotFound} />
      </Switch>
    </Shell>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Router />
      </WouterRouter>
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
