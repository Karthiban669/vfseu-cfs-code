import { Route, Routes } from "react-router-dom";
import { SessionGuard } from "./session/SessionGuard";

// Route table from the legacy bundle (inventory PG-01..PG-05; flows/FND-foundation.md §2).
// Screens are not implemented yet: each route renders nothing until its feature
// (FND-09, FORM-01..07) is implemented. Do not add placeholder UI here.
function NotImplemented() {
  return null;
}

export default function App() {
  // SessionGuard (bundle L29 `B4`) is a sibling of the routes and renders nothing (FND-09, FND-03).
  return (
    <>
      <SessionGuard />
      <Routes>
        <Route path="/" element={<NotImplemented />} />
        <Route path="/login" element={<NotImplemented />} />
        <Route path="/success" element={<NotImplemented />} />
        <Route path="/session-expired" element={<NotImplemented />} />
        <Route path="/access-denied" element={<NotImplemented />} />
      </Routes>
    </>
  );
}
