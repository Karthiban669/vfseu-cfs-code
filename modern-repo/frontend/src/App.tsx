import { Route, Routes } from "react-router-dom";

// Route table from the legacy bundle (inventory PG-01..PG-05; flows/FND-foundation.md §2).
// Screens are not implemented yet: each route renders nothing until its feature
// (FND-09, FORM-01..07) is implemented. Do not add placeholder UI here.
function NotImplemented() {
  return null;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<NotImplemented />} />
      <Route path="/login" element={<NotImplemented />} />
      <Route path="/success" element={<NotImplemented />} />
      <Route path="/session-expired" element={<NotImplemented />} />
      <Route path="/access-denied" element={<NotImplemented />} />
    </Routes>
  );
}
