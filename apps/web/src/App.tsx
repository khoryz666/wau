/**
 * Routes and layout.
 *
 * Intent: every screen has its own URL so Back always works (UX-03). Tab screens show the tab bar;
 * focused flows (bite, review, session, exam, fix) hide it so nothing competes with the task.
 */
import {
  createBrowserRouter,
  createHashRouter,
  Navigate,
  Outlet,
  RouterProvider,
  ScrollRestoration,
} from "react-router";
import { TabBar } from "./components/Chrome";
import { ErrorNote, Loading } from "./components/Feedback";
import { AuthProvider, useAuth } from "./lib/auth";
import { BitePage } from "./pages/Bite";
import { CourseHome } from "./pages/CourseHome";
import { Courses } from "./pages/Courses";
import { Exam } from "./pages/Exam";
import { Fix } from "./pages/Fix";
import { Memory } from "./pages/Memory";
import { NewCourse } from "./pages/NewCourse";
import { Profile } from "./pages/Profile";
import { Results } from "./pages/Results";
import { ReviewPage } from "./pages/Review";
import { Session } from "./pages/Session";
import { Teach } from "./pages/Teach";
import { Today } from "./pages/Today";
import { Welcome } from "./pages/Welcome";

function RequireAuth() {
  const { me, ready, error, refresh } = useAuth();
  if (!ready)
    return (
      <main className="screen">
        <Loading label="Opening Wau" />
      </main>
    );
  if (!me && error)
    return (
      <main className="screen">
        <ErrorNote message={error} onRetry={() => void refresh()} />
      </main>
    );
  if (!me) return <Welcome />;
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

function WithTabs() {
  return (
    <>
      <Outlet />
      <TabBar />
    </>
  );
}

// The demo build is hosted as static files at an arbitrary path, so it routes by URL hash.
const createRouter = import.meta.env.VITE_DEMO === "true" ? createHashRouter : createBrowserRouter;

const router = createRouter([
  {
    element: <RequireAuth />,
    children: [
      {
        element: <WithTabs />,
        children: [
          { path: "/", element: <Today /> },
          { path: "/courses", element: <Courses /> },
          { path: "/courses/:courseId", element: <CourseHome /> },
          { path: "/profile", element: <Profile /> },
          { path: "/profile/memory", element: <Memory /> },
        ],
      },
      { path: "/courses/new", element: <NewCourse /> },
      { path: "/learn/:conceptId", element: <BitePage /> },
      { path: "/review/:conceptId", element: <ReviewPage /> },
      { path: "/teach/:conceptId", element: <Teach /> },
      { path: "/session", element: <Session /> },
      { path: "/exam/:examId", element: <Exam /> },
      { path: "/exam/:examId/results", element: <Results /> },
      { path: "/fix/:attemptId", element: <Fix /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
