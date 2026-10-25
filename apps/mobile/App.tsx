import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { wire, type Wiring } from "./src/app-wiring";
import { nativeAppVersion } from "./src/auth/native-bindings";
import { readConfig } from "./src/config/env";
import { nativePorts } from "./src/export/native-ports";
import { ExportPortsContext } from "./src/export/ports-context";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { SessionProvider } from "./src/navigation/session-context";
import { ConfigMissingScreen, LaunchScreen, StartupFailedScreen } from "./src/screens/screens";

export default function App() {
  const [config] = useState(readConfig);
  const [wiring, setWiring] = useState<Wiring | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!config) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void wire(config)
      .then((w) => {
        if (cancelled) return;
        stop = w.auth.startLifecycle();
        w.controller.start();
        setWiring(w);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [config]);

  return (
    <SafeAreaProvider>
      {!config ? (
        <ConfigMissingScreen />
      ) : failed ? (
        <StartupFailedScreen />
      ) : !wiring ? (
        <LaunchScreen />
      ) : (
        <SessionProvider
          value={{
            controller: wiring.controller,
            api: wiring.controller.api,
            auth: wiring.auth,
            saved: wiring.saved,
            tokensAllowed: wiring.tokensAllowed,
            appVersion: nativeAppVersion(),
          }}
        >
          <ExportPortsContext.Provider value={nativePorts}>
            <RootNavigator />
          </ExportPortsContext.Provider>
        </SessionProvider>
      )}
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
