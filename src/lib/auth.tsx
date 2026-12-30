import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { schoolIdToAuthEmail } from "../../supabase/functions/_shared/schoolId";
import { loadCurrentProfile } from "./api";
import { describeError, friendlyLoginError } from "./errors";
import { getSupabase } from "./supabase";
import type { CurrentProfile } from "./types";

type AuthStatus = "loading" | "ready" | "error";

interface AuthContextValue {
  status: AuthStatus;
  profile: CurrentProfile | null;
  error: string | null;
  signIn: (schoolId: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  reloadProfile: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [profile, setProfile] = useState<CurrentProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(true);
  const requestId = useRef(0);

  const clear = useCallback(() => {
    if (!active.current) return;
    setProfile(null);
    setStatus("ready");
  }, []);

  const hydrate = useCallback(async (userId: string) => {
    const currentRequest = ++requestId.current;
    try {
      const next = await loadCurrentProfile(userId);
      if (!active.current || currentRequest !== requestId.current) return;
      if (!next) {
        await getSupabase().auth.signOut();
        clear();
        setError(
          "This account is inactive or is not linked to a school record. Contact the school office.",
        );
        return;
      }
      setProfile(next);
      setError(null);
      setStatus("ready");
    } catch (loadError) {
      if (!active.current || currentRequest !== requestId.current) return;
      setError(describeError(loadError));
      setStatus("error");
    }
  }, [clear]);

  useEffect(() => {
    active.current = true;
    const supabase = getSupabase();

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active.current) return;
        if (sessionError) {
          setError(describeError(sessionError));
          setStatus("error");
          return;
        }
        if (data.session?.user.id) {
          void hydrate(data.session.user.id);
        } else {
          setStatus("ready");
        }
      })
      .catch((sessionError) => {
        if (!active.current) return;
        setError(describeError(sessionError));
        setStatus("error");
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clear();
        return;
      }
      if (session?.user.id && event !== "INITIAL_SESSION") {
        void hydrate(session.user.id);
      }
    });

    return () => {
      active.current = false;
      listener.subscription.unsubscribe();
    };
  }, [clear, hydrate]);

  const signIn = useCallback(async (schoolId: string, password: string) => {
    const supabase = getSupabase();
    let email: string;
    try {
      email = schoolIdToAuthEmail(schoolId);
    } catch (validationError) {
      throw new Error(describeError(validationError));
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) throw new Error(friendlyLoginError(signInError));
    if (!data.user) throw new Error("Sign-in failed. Please try again.");

    const next = await loadCurrentProfile(data.user.id);
    if (!next) {
      await supabase.auth.signOut();
      throw new Error(
        "This account is inactive or is not linked to a school record. Contact the school office.",
      );
    }

    setProfile(next);
    setError(null);
    setStatus("ready");
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut();
    setProfile(null);
    setStatus("ready");
    setError(null);
  }, []);

  const reloadProfile = useCallback(async () => {
    const { data, error: userError } = await getSupabase().auth.getUser();
    if (userError || !data.user) {
      setStatus("ready");
      setProfile(null);
      return;
    }
    setStatus("loading");
    await hydrate(data.user.id);
  }, [hydrate]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!profile) throw new Error("You are not signed in.");
      const supabase = getSupabase();
      const email = schoolIdToAuthEmail(profile.school_id);

      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (verifyError) throw new Error("Your current password is incorrect.");

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(describeError(updateError));
    },
    [profile],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      profile,
      error,
      signIn,
      signOut,
      reloadProfile,
      changePassword,
    }),
    [status, profile, error, signIn, signOut, reloadProfile, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
