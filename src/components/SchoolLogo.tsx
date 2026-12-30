import { useState } from "react";

export function SchoolLogo({ className = "school-logo" }: { className?: string }) {
  const [available, setAvailable] = useState(true);
  if (!available) return null;
  return (
    <img
      src="/school-logo.png"
      alt="School logo"
      className={className}
      onError={() => setAvailable(false)}
    />
  );
}
