import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { wire, type Wiring } from "./src/app-wiring";
import { nativeAppVersion } from "./src/auth/native-bindings";
import { readConfig } from "./src/config/env";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { SessionProvider } from "./src/navigation/session-context";
import { ConfigMissingScreen, LaunchScreen } from "./src/screens/screens";

const config = readConfig();

export default function App() {
  const [wiring, setWiring] = useState<Wiring | null>(null);
  useEffect(() => {
    if (!config) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void wire(config).then((w) => {
      if (cancelled) return;
      stop = w.auth.startLifecycle();
      w.controller.start();
      setWiring(w);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <SafeAreaProvider>
      {!config ? (
        <ConfigMissingScreen />
      ) : !wiring ? (
        <LaunchScreen />
      ) : (
        <SessionProvider
          value={{
            controller: wiring.controller,
            api: wiring.controller.api,
            auth: wiring.auth,
            tokensAllowed: wiring.tokensAllowed,
            appVersion: nativeAppVersion(),
          }}
        >
          <RootNavigator />
        </SessionProvider>
      )}
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
