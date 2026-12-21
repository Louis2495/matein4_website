import { useEffect } from "react";
import { useOnlineSession, useRecoveryState } from "../lib/online";
import { useApp } from "../lib/context";
import OnlineAccount from "../components/OnlineAccount";

export default function SignIn() {
  const { session } = useOnlineSession();
  const recovery = useRecoveryState();
  const { navigate, detail } = useApp();
  useEffect(() => {
    if (session && detail !== "forgot" && detail !== "setup" &&
        !recovery.active && !recovery.checking && !recovery.error) {
      navigate("profile");
    }
  }, [session?.user.id, detail, recovery.active, recovery.checking, recovery.error]);
  return <div className="sign-in-page"><OnlineAccount /></div>;
}
