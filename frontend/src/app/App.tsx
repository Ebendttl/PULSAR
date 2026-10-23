import { Component, lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Link, RouterProvider } from "react-router-dom";
import { Layout } from "../components/Layout.tsx";
import { Home } from "../pages/Home.tsx";

// Home ships in the main bundle; everything else loads on demand.
const Explore = lazy(() => import("../pages/Explore.tsx").then((m) => ({ default: m.Explore })));
const DropPage = lazy(() => import("../pages/DropPage.tsx").then((m) => ({ default: m.DropPage })));
const Create = lazy(() => import("../pages/Create.tsx").then((m) => ({ default: m.Create })));
const Studio = lazy(() => import("../pages/Studio.tsx").then((m) => ({ default: m.Studio })));
const Vault = lazy(() => import("../pages/Vault.tsx").then((m) => ({ default: m.Vault })));

const page = (node: ReactNode) => (
  <Suspense fallback={<div className="container page"><div className="skeleton" style={{ height: 420 }} /></div>}>
    {node}
  </Suspense>
);

function NotFound() {
  return (
    <div className="container page">
      <div className="empty">
        <h3>Signal lost</h3>
        <p>Nothing is orbiting at this address.</p>
        <Link to="/" className="btn">
          Back home
        </Link>
      </div>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="container page">
        <div className="empty">
          <h3>Something broke</h3>
          <p className="mono">{this.state.error.message}</p>
          <button className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/explore", element: page(<Explore />) },
      { path: "/drop/:id", element: page(<DropPage />) },
      { path: "/create", element: page(<Create />) },
      { path: "/studio", element: page(<Studio />) },
      { path: "/vault", element: page(<Vault />) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export function App() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  );
}
