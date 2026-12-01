/**
 * AuthContext — JLB Analytics
 *
 * Provides: user, session, loading, signIn, signInWithGoogle,
 *           signUp, signOut, resetPassword
 *
 * Wraps Supabase Auth with a clean React context so any component
 * can call useAuth() without touching Supabase directly.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { type User, type Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { destinoAposLoginSocial, recuperacaoForaDaTela } from "@/lib/retornoLogin";
import { awardPoints } from "@/lib/userProgress";
import { resolverAceitePendente } from "@/lib/aceite";

// ─── Types ─────────────────────────────────────────────────────────────────

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
}

// ─── Context ───────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Lido UMA vez, na carga do módulo: o supabase-js apaga o `#access_token` do
 * endereço assim que consome a sessão, então esperar o evento para olhar o hash
 * seria olhar tarde demais. Ver lib/retornoLogin.ts.
 */
const destinoPosLogin = typeof window === "undefined"
  ? null
  : destinoAposLoginSocial(window.location.hash, window.location.pathname);

// Antes da primeira tela, pelo mesmo motivo: o token precisa estar no endereço
// quando a página de senha nova abrir. Ver `recuperacaoForaDaTela`.
if (typeof window !== "undefined" && recuperacaoForaDaTela(window.location.hash, window.location.pathname)) {
  window.history.replaceState(null, "", `/reset-password${window.location.hash}`);
}

// ─── Provider ──────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load existing session on mount
    supabase.auth.getSession()
      .then(({ data }) => {
        setSession(data.session);
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      // Sem este catch, uma rejeição (rede fora, renovação de token falhando)
      // deixava `loading` em true PARA SEMPRE: toda página protegida ficava no
      // esqueleto, e para quem usa o site isso é "o login não conclui". Sem
      // sessão legível, o estado honesto é deslogado — a tela oferece entrar.
      .catch(() => {
        setSession(null);
        setUser(null);
        setLoading(false);
      });

    // Listen for auth state changes (login, logout, token refresh)
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setLoading(false);
      if (event === "SIGNED_IN") {
        // Volta do Google que caiu na raiz (Supabase ignorou o /dashboard pedido):
        // termina o caminho. `replaceState` + `popstate` para o wouter trocar de
        // tela sem recarregar e sem deixar a raiz no botão Voltar.
        if (destinoPosLogin && window.location.pathname === "/") {
          window.history.replaceState(null, "", destinoPosLogin);
          window.dispatchEvent(new PopStateEvent("popstate"));
        }
        awardPoints("first_login", "Primeiro acesso à plataforma", "first_login");
        // O aceite marcado no cadastro só pode ser GRAVADO agora: antes da
        // sessão existir, a RLS recusa a escrita — e recusaria em silêncio,
        // deixando justamente o usuário sem o registro que o aceite existe para
        // garantir. Falhar aqui não trava nada: a marca fica e tenta de novo.
        void resolverAceitePendente();
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    // `emailRedirectTo` explícito, como o login com Google e a troca de senha
    // já fazem. Sem ele, o link de confirmação do e-mail volta para o "Site URL"
    // do projeto — que em 16/09 era http://localhost:3000: quem se cadastrasse
    // no site publicado e clicasse no e-mail seria mandado para o próprio
    // computador. Com ele, volta para o site onde a pessoa se cadastrou.
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    return { error: error?.message ?? null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
    return { error: error?.message ?? null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error?.message ?? null };
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, session, loading, signUp, signIn, signInWithGoogle, signOut, resetPassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────────────────────

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
