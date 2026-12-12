import { Dashboard } from "./Dashboard";
import { ScheduleForm } from "./ScheduleForm";

export function App() {
  return (
    <div className="min-h-screen bg-gray-100 p-6 text-gray-900">
      <div className="max-w-5xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">Notification & Fallback Engine</h1>
        <ScheduleForm />
        <Dashboard />
      </div>
    </div>
  );
}

export default App;
