import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useSyncExternalStore } from "react";
import { rnAppState } from "../features/use-saved-clock";
import { Text } from "react-native";
import { PantryScreen } from "../features/pantry/PantryScreen";
import { ShoppingScreen } from "../features/shopping/ShoppingScreen";
import { SuggestionsScreen } from "../features/suggestions/SuggestionsScreen";
import {
  AccountScreen,
  AccountSetupScreen,
  LaunchScreen,
  NeedsSetupScreen,
  OfflineLaunchScreen,
  SignInScreen,
} from "../screens/screens";
import { touchTarget, usePalette } from "../ui/theme";
import { useSessionContext, useSessionState } from "./session-context";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function TabLabel({ title }: { title: string }) {
  return function Label({ focused, color }: { focused: boolean; color: string }) {
    // Selected state is a weight and underline as well as color.
    return (
      <Text
        style={{
          color,
          fontSize: 14,
          fontWeight: focused ? "700" : "400",
          textDecorationLine: focused ? "underline" : "none",
        }}
      >
        {title}
      </Text>
    );
  };
}

function TabsScreen() {
  const p = usePalette();
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: p.primary,
        tabBarInactiveTintColor: p.textMuted,
        tabBarStyle: { backgroundColor: p.background, borderTopColor: p.border },
        tabBarItemStyle: { minHeight: touchTarget, minWidth: touchTarget },
        tabBarIcon: () => null,
      }}
    >
      <Tabs.Screen
        name="Pantry"
        component={PantryScreen}
        options={{ tabBarLabel: TabLabel({ title: "Pantry" }), tabBarAccessibilityLabel: "Pantry" }}
      />
      <Tabs.Screen
        name="Suggestions"
        component={SuggestionsScreen}
        options={{
          tabBarLabel: TabLabel({ title: "Suggestions" }),
          tabBarAccessibilityLabel: "Suggestions",
        }}
      />
      <Tabs.Screen
        name="Shopping list"
        component={ShoppingScreen}
        options={{
          tabBarLabel: TabLabel({ title: "Shopping list" }),
          tabBarAccessibilityLabel: "Shopping list",
        }}
      />
    </Tabs.Navigator>
  );
}

/** Auth screens are conditional, so sign-in never sits in the back stack and back from a tab root leaves the app. */
export function RootNavigator() {
  const state = useSessionState();
  const { saved, appState } = useSessionContext();
  // Retention does not depend on what is displayed: every foreground sweeps and re-judges (T013-D2, D10).
  useEffect(
    () =>
      (appState ?? rnAppState).addListener((s) => {
        if (s === "active") void saved.onForeground();
      }),
    [saved, appState],
  );
  useSyncExternalStore(saved.subscribe, saved.getVersion);
  // Offline at launch (and the reconnect attempt that follows it) shows the saved tabs while any snapshot
  // is eligible; it is re-judged on every change, so expired data returns to the plain offline screen.
  const launch = saved.launchView(saved.now());
  const savedTabs =
    launch === "some" &&
    (state.tag === "offline-at-launch" || (state.tag === "booting" && saved.isReconnecting()));
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {savedTabs ? (
          <Stack.Screen name="Tabs" component={TabsScreen} />
        ) : state.tag === "booting" || state.tag === "signing-out" ? (
          <Stack.Screen name="Launch">
            {() => (
              <LaunchScreen text={state.tag === "signing-out" ? "Signing out…" : "Opening…"} />
            )}
          </Stack.Screen>
        ) : state.tag === "offline-at-launch" ? (
          launch === "preparing" ? (
            <Stack.Screen name="Launch">{() => <LaunchScreen text="Opening…" />}</Stack.Screen>
          ) : (
            <Stack.Screen name="OfflineLaunch" component={OfflineLaunchScreen} />
          )
        ) : state.tag === "signed-out" || state.tag === "signing-in" ? (
          <Stack.Screen name="SignIn">
            {() => <SignInScreen reason={state.tag === "signed-out" ? state.reason : "none"} />}
          </Stack.Screen>
        ) : state.tag === "setting-up" || state.tag === "setup-failed" ? (
          <Stack.Screen name="AccountSetup" component={AccountSetupScreen} />
        ) : state.tag === "needs-setup" ? (
          <Stack.Screen name="NeedsSetup" component={NeedsSetupScreen} />
        ) : (
          <>
            <Stack.Screen name="Tabs" component={TabsScreen} />
            <Stack.Screen
              name="Account"
              component={AccountScreen}
              options={{ presentation: "modal" }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
