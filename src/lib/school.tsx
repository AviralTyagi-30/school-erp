import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchSettings } from "./api";
import { useAuth } from "./auth";

interface SchoolContextValue {
  schoolName: string;
  timezone: string;
  reload: () => Promise<void>;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [schoolName, setSchoolName] = useState("School ERP");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    fetchSettings()
      .then((settings) => {
        if (!active) return;
        setSchoolName(settings.school_name?.trim() || "School ERP");
        setTimezone(settings.school_timezone || "Asia/Kolkata");
      })
      .catch(() => {
        // The fallback name is safe; page-level requests show connection errors.
      });
    return () => {
      active = false;
    };
  }, [profile, version]);

  const reload = useCallback(async () => {
    setVersion((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({ schoolName, timezone, reload }),
    [schoolName, timezone, reload],
  );

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
}

export function useSchool(): SchoolContextValue {
  const context = useContext(SchoolContext);
  if (!context) throw new Error("useSchool must be used inside SchoolProvider.");
  return context;
}
