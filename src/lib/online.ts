import { createClient } from "@supabase/supabase-js";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const online = url && key ? createClient(url, key, {auth:{flowType:"pkce"}}) : null;
// Register before async auth initialization finishes; recovery must not race mounting.
const recoveryKey="novachess-password-recovery";
type RecoveryState={active:boolean;checking:boolean;error:string};
let recoveryState:RecoveryState={active:false,checking:false,error:""};
try { recoveryState.active=Number(sessionStorage.getItem(recoveryKey))>Date.now(); } catch {}
const recoveryListeners=new Set<(state:RecoveryState)=>void>();
function setRecovery(patch:Partial<RecoveryState>){
 recoveryState={...recoveryState,...patch};
 if(patch.active!==undefined)try {if(patch.active)sessionStorage.setItem(recoveryKey,String(Date.now()+15*60*1000));else sessionStorage.removeItem(recoveryKey);}catch{}
 for(const listener of recoveryListeners)listener(recoveryState);
}
// Supabase emits INITIAL_SESSION after restoring storage, then publishes changes.
// Share that stream so mounting another page never starts a competing session read.
let snapshot: {session: Session | null; ready: boolean} = {session: null, ready: !online};
const readSession = () => snapshot;
const sessionListeners = new Set<() => void>();
function subscribeSession(listener: () => void) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}
online?.auth.onAuthStateChange((event, session)=>{
 snapshot = {session, ready: true};
 if(event==="PASSWORD_RECOVERY")setRecovery({active:true,error:""});
 else if(event==="SIGNED_OUT")setRecovery({active:false});
 for (const listener of sessionListeners) listener();
});
// A suspended tab can miss the SDK's cross-tab notifications. Reconcile with
// its persisted session without overwriting a newer sign-in or sign-out.
if (online) {
  const client = online;
  const reconcile = async () => {
    const before = snapshot;
    if (!before.ready) return;
    try {
      const { data: {session}, error } = await client.auth.getSession();
      if (error || before !== snapshot || before.session?.access_token === session?.access_token) return;
      snapshot = {session, ready: true};
      if (!session) setRecovery({active:false});
      for (const listener of sessionListeners) listener();
    } catch { /* Let the SDK retry when connectivity returns. */ }
  };
  const storageKey = "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
  window.addEventListener("storage", e => {
    if (e.key === storageKey || e.key === null) void reconcile();
  });
  window.addEventListener("pageshow", e => { if (e.persisted) void reconcile(); });
  window.addEventListener("online", reconcile);
}
const recoveryParams=new URLSearchParams(location.search),recoveryToken=recoveryParams.get('token_hash');
if(recoveryToken && recoveryParams.get('type')==='recovery'){
 recoveryParams.delete('token_hash');recoveryParams.delete('type');
 const rest=recoveryParams.toString();history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
 setRecovery({active:false,checking:true,error:""});
 if(online)void online.auth.verifyOtp({token_hash:recoveryToken,type:'recovery'}).then(({error})=>{
  setRecovery(error?{active:false,checking:false,error:'This link is invalid or expired.'}:{active:true,checking:false,error:''});
 }).catch(()=>setRecovery({active:false,checking:false,error:'This link could not be verified. Request another.'}));
 else setRecovery({checking:false,error:'Online play is not connected yet.'});
}
export function finishPasswordRecovery(){setRecovery({active:false,checking:false,error:""});}
export function useRecoveryState(){
 const [state,setState]=useState(recoveryState);
 useEffect(()=>{recoveryListeners.add(setState);setState(recoveryState);return()=>{recoveryListeners.delete(setState);};},[]);
 return state;
}
export function usePasswordRecovery(){return useRecoveryState().active;}
export function passwordResetRedirect(){return location.origin+location.pathname;}
export async function requestPasswordReset(email:string){
 if(!online)throw Error("Online play is not connected yet.");
 const {error}=await online.auth.resetPasswordForEmail(email.trim(),{redirectTo:passwordResetRedirect()});
 if(error)throw error;
}
export async function signInWithIdentifier(identifier: string, password: string) {
  if (!online) throw Error("Sign-in is unavailable.");
  const login = identifier.trim();
  if (/^[^@\s]+@[^@\s]+$/.test(login)) {
    const { error } = await online.auth.signInWithPassword({ email: login, password });
    if (error) throw error;
    return;
  }
  const { data, error, response } = await online.functions.invoke("username-login", {
    body: { username: login, password },
  });
  if (error || !data?.access_token || !data?.refresh_token) {
    if (response?.status === 429) throw Error("Too many attempts. Please try again later.");
    if (!response || response.status >= 500) throw Error("Username sign-in is unavailable. Try your email.");
    throw Error("Check your username and password, or sign in with your email.");
  }
  const { error: sessionError } = await online.auth.setSession(data);
  if (sessionError) throw sessionError;
}

// Consume the email link once, outside React's repeated mounts. The fragment
// stays out of HTTP requests and is removed before any page tracking runs.
function verifySignupLink() {
  if (!location.hash.startsWith("#verify/")) {
    // Supabase's hosted confirmation emails redirect with a one-use code.
    // Let the SDK exchange it first. Another browser won't have the verifier.
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.get("error_code") === "otp_expired" || recoveryParams.get("error_code") === "otp_expired")
      return Promise.resolve("#signin/verify");
    if (!online || !recoveryParams.has("code")) return null;
    return online.auth.getSession().then(({data}) =>
      data.session ? "#home" : "#signin/continue"
    ).catch(() => "#signin/continue");
  }
  const token = location.hash.slice("#verify/".length);
  history.replaceState(null, "", location.pathname);
  const client = online;
  if (!client || !token) return Promise.resolve("#signin/verify");
  return client.auth.getSession().then(async ({data}) => {
    // Never replace a signed-in player's session with a different account.
    if (data.session) return "#home";
    const result = await client.auth.verifyOtp({token_hash: token, type: "signup"});
    return result.data.session && !result.error ? "#home" : "#signin/verify";
  }).catch(() => "#signin/verify");
}
export const signupVerification = verifySignupLink();

export function useOnlineSession() {
  return useSyncExternalStore(subscribeSession, readSession);
}
export async function onlineAction(body: Record<string, unknown>, timeout?: number) {
  if (!online) throw Error("Online play is not connected yet.");
  const { data, error } = await online.functions.invoke("chess", { body, timeout });
  if (error) {
    let message = error.message;
    try {
      message = (await error.context.json()).error || message;
    } catch {}
    throw Error(message);
  }
  if (data?.error) throw Error(data.error);
  return data;
}

export function finishThroneOnPageExit(room: string, token: string) {
  if (!url || !key) return;
  void fetch(`${url.replace(/\/$/, "")}/functions/v1/chess`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "finish", room }),
    keepalive: true,
  }).catch(() => {});
}

// Keep this handoff in memory only, across the guest-to-account remount.
let pendingWelcome: { owner: string; name: string } | undefined;
export function useSignupWelcome(owner?: string) {
  const [name, setName] = useState(() => owner && pendingWelcome?.owner === owner ? pendingWelcome.name : "");
  useEffect(() => {
    if (!name) return;
    pendingWelcome = undefined;
    const leave = () => setName("");
    const visibility = () => { if (document.hidden) leave(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
    };
  }, [name]);
  return name;
}

// Immediate signup returns tokens directly. Keep PKCE for OAuth, recovery and legacy links.
export async function instantSignup(email: string, password: string, screenName: string, country: string) {
  if (!online) throw Error("Sign-up is unavailable.");
  const signupClient = createClient(url, key, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false, storageKey: "matein4-signup" },
  });
  const { data, error } = await signupClient.auth.signUp({
    email, password, options: { data: { screen_name: screenName, country } },
  });
  if (error) throw error;
  if (!data.session) throw Error("Couldn’t start a session. Try signing in or resetting your password.");
  const { access_token, refresh_token } = data.session;
  pendingWelcome = { owner: data.session.user.id, name: screenName };
  try {
    const result = await online.auth.setSession({ access_token, refresh_token });
    if (result.error) throw result.error;
  } catch (error) {
    pendingWelcome = undefined;
    throw error;
  }
}

export async function onlineAuthOptions(){
 if(!url || !key)return {providers:[],emailEnabled:true};
 const response=await fetch(`${url.replace(/\/$/,"")}/auth/v1/settings`,{headers:{apikey:key},signal:AbortSignal.timeout(10000)});
 if(!response.ok)return {providers:[],emailEnabled:true};
 const settings=await response.json();
 const providers=["google","github"].filter(provider=>settings.external?.[provider]===true) as ("google"|"github")[];
 return {providers,emailEnabled:settings.external?.email!==false, confirmationRequired:settings.mailer_autoconfirm === false};
}

export function useSiteAdmin() {
  const {session, ready} = useOnlineSession();
  const userId = session?.user.id;
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<{id:string; allowed:boolean | null}>();
  useEffect(() => {
    const client = online;
    if (!client || !userId) { setChecked(undefined); return; }
    let active = true;
    let timer: number | undefined;
    async function check(retry: boolean) {
      try {
        const {data, error} = await client!.rpc("is_site_admin").abortSignal(AbortSignal.timeout(8000));
        if (!error && typeof data === "boolean") {
          if (active) setChecked({id:userId!, allowed:data});
          return;
        }
      } catch { /* A failed check is not an authorization decision. */ }
      if (!active) return;
      if (retry) timer = window.setTimeout(() => void check(false), 600);
      else setChecked({id:userId!, allowed:null});
    }
    void check(true);
    const reconnect = () => setAttempt(n => n + 1);
    window.addEventListener("online", reconnect);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", reconnect);
    };
  }, [userId, session?.access_token, attempt]);
  const decision = userId && checked?.id === userId ? checked.allowed : undefined;
  return {isAdmin: decision === true, ready: ready && (!userId || decision !== undefined), userId,
    failed: decision === null, retry: () => { setChecked(undefined); setAttempt(n => n + 1); }};
}
let broadcastReady:Promise<boolean>|null=null;
export function roomBroadcastReady(){
 if (!online) return Promise.resolve(false);
 // A transient failure must not disable private broadcasts for every later game.
 return broadcastReady ||= Promise.resolve(online.rpc('room_broadcast_ready')
   .abortSignal(AbortSignal.timeout(2500)))
   .then(({data,error}) => !error && data === true)
   .catch(() => false)
   .then(ready => {
     if (!ready) broadcastReady = null;
     return ready;
   });
}
let clockOffset=0,lastClockSync=0,clockSync:Promise<void>|null=null;
export function onlineNow(){return Date.now()+clockOffset;}
export function syncOnlineClock(){
 if(!online || Date.now()-lastClockSync<300000)return Promise.resolve();
 if(clockSync)return clockSync;
 const start=Date.now();clockSync=Promise.resolve(online.rpc('server_time_ms')).then(({data,error})=>{const end=Date.now();if(!error && Number(data)>0){clockOffset=Number(data)-(start+end)/2;lastClockSync=end;}}).finally(()=>{clockSync=null;});return clockSync;
}
