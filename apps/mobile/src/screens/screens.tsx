import { useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { announce } from "../a11y/announce";
import type { AccountInfo } from "../auth/ports";
import type { SignedOutReason } from "../auth/session-machine";
import { useDispatch, useSessionContext, useSessionState } from "../navigation/session-context";
import { Body, Button, Heading, Message } from "../ui/components";
import { spacing, usePalette, useScreenPadding } from "../ui/theme";

export const SIGN_IN_TEXT =
  "Use Apple or Google to see your pantry, what you can cook, and your shopping list. To change items, use the web for now.";
// T012-D6 wording: the auth service stores more than email for Google.
export const PRIVACY_TEXT =
  "Signing in shares your email with our sign-in service. With Google, your name and profile photo link are also shared with that service; this app never shows, copies, or stores them.";
export const SETUP_FAILED_TEXT =
  "We signed you in but could not finish setting up your account. Try again.";
export const SIGN_IN_FAILED_TEXT = "Sign-in did not complete. Try again.";
export const EXPIRED_TEXT = "Your session expired. Sign in again to continue.";
export const NEEDS_SETUP_TEXT =
  "You do not have access to this household. Try setting up your account again.";
export const OFFLINE_SIGN_IN_TEXT = "No connection. Check your connection and try again.";
export const TRANSPORT_BLOCKED_TEXT =
  "Sign-in is turned off in this build because the API address would send your sign-in over an unencrypted network. Use localhost or an https address.";
export const SEPARATE_ACCOUNT_TEXT =
  "This is a separate account from any account you use on the web";
export const WEB_NOTE =
  "Edit items, exclusions, and recipe details on the web. Per-ingredient match details are on the web too.";

function Screen({ children }: { children: React.ReactNode }) {
  const p = usePalette();
  const padding = useScreenPadding(true);
  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={{ ...padding, flexGrow: 1 }}
    >
      {children}
    </ScrollView>
  );
}

export function LaunchScreen({ text = "Opening…" }: { text?: string }) {
  useEffect(() => announce(text, "polite"), [text]);
  return (
    <Screen>
      <Heading>Pantry (internal)</Heading>
      <Message kind="status">{text}</Message>
    </Screen>
  );
}

export function OfflineLaunchScreen() {
  const dispatch = useDispatch();
  useEffect(() => announce(OFFLINE_SIGN_IN_TEXT, "assertive"), []);
  return (
    <Screen>
      <Heading>Pantry (internal)</Heading>
      <Message kind="alert">{OFFLINE_SIGN_IN_TEXT}</Message>
      <Body muted>If this keeps failing, close and reopen the app.</Body>
      <Button label="Retry" onPress={() => dispatch({ type: "RETRY_LAUNCH" })} />
    </Screen>
  );
}

export function StartupFailedScreen() {
  return (
    <Screen>
      <Heading>Pantry (internal)</Heading>
      <Message kind="alert">
        Something went wrong starting the app. Close it and open it again.
      </Message>
    </Screen>
  );
}

export function ConfigMissingScreen() {
  return (
    <Screen>
      <Heading>Pantry (internal)</Heading>
      <Message kind="alert">
        This build is missing its configuration. Set the three EXPO_PUBLIC values and rebuild.
      </Message>
    </Screen>
  );
}

const REASON_TEXT: Record<SignedOutReason, { kind: "alert" | "status"; text: string } | null> = {
  none: null,
  expired: { kind: "alert", text: EXPIRED_TEXT },
  "needs-sign-in": { kind: "alert", text: "Sign in to continue" },
  "signed-out-incomplete": {
    kind: "alert",
    text: "Signed out, but this device could not clear its saved sign-in. Close and reopen the app, then sign out again.",
  },
  "signed-out": { kind: "status", text: "You signed out." },
  "signed-out-offline": { kind: "status", text: "Signed out on this device" },
  "sign-in-failed": { kind: "alert", text: SIGN_IN_FAILED_TEXT },
  offline: { kind: "alert", text: OFFLINE_SIGN_IN_TEXT },
};

export function SignInScreen({ reason }: { reason: SignedOutReason }) {
  const state = useSessionState();
  const dispatch = useDispatch();
  const { auth, tokensAllowed } = useSessionContext();
  const [apple, setApple] = useState(false);
  useEffect(() => {
    let live = true;
    void auth.appleAvailable().then((ok) => live && setApple(ok));
    return () => {
      live = false;
    };
  }, [auth]);
  const r = REASON_TEXT[reason];
  useEffect(() => {
    if (r) announce(r.text, r.kind === "alert" ? "assertive" : "polite");
  }, [r]);
  const busy = state.tag === "signing-in";
  const off = busy || !tokensAllowed;
  return (
    <Screen>
      <Heading>Sign in</Heading>
      {r ? <Message kind={r.kind}>{r.text}</Message> : null}
      {!tokensAllowed ? <Message kind="alert">{TRANSPORT_BLOCKED_TEXT}</Message> : null}
      <Body>{SIGN_IN_TEXT}</Body>
      <View style={{ marginVertical: spacing.md }}>
        {apple ? (
          <Button
            label="Continue with Apple"
            primary
            busy={state.tag === "signing-in" && state.provider === "apple"}
            disabled={off}
            onPress={() => dispatch({ type: "CHOOSE_PROVIDER", provider: "apple" })}
          />
        ) : null}
        <Button
          label="Continue with Google"
          primary
          busy={state.tag === "signing-in" && state.provider === "google"}
          disabled={off}
          onPress={() => dispatch({ type: "CHOOSE_PROVIDER", provider: "google" })}
        />
      </View>
      <Body muted>{PRIVACY_TEXT}</Body>
    </Screen>
  );
}

export function AccountSetupScreen() {
  const state = useSessionState();
  const dispatch = useDispatch();
  const failed = state.tag === "setup-failed";
  // Offline setup uses the No connection wording (AC20); the session is kept either way.
  const failedText =
    state.tag === "setup-failed" && state.offline ? OFFLINE_SIGN_IN_TEXT : SETUP_FAILED_TEXT;
  useEffect(() => {
    announce(failed ? failedText : "Setting up your account…", failed ? "assertive" : "polite");
  }, [failed, failedText]);
  return (
    <Screen>
      <Heading>Account setup</Heading>
      {failed ? (
        <>
          <Message kind="alert">{failedText}</Message>
          <Button label="Try again" primary onPress={() => dispatch({ type: "RETRY_SETUP" })} />
          <Button label="Sign out" onPress={() => dispatch({ type: "SIGN_OUT" })} />
        </>
      ) : (
        <Message kind="status">Setting up your account…</Message>
      )}
    </Screen>
  );
}

export function NeedsSetupScreen() {
  const dispatch = useDispatch();
  useEffect(() => announce(NEEDS_SETUP_TEXT, "assertive"), []);
  return (
    <Screen>
      <Heading>Account setup</Heading>
      <Message kind="alert">{NEEDS_SETUP_TEXT}</Message>
      <Button label="Set up again" primary onPress={() => dispatch({ type: "RETRY_SETUP" })} />
      <Button label="Sign out" onPress={() => dispatch({ type: "SIGN_OUT" })} />
    </Screen>
  );
}

export function accountLines(info: AccountInfo): { signedInWith: string; separate: string | null } {
  const name =
    info.provider === "apple" ? "Apple" : info.provider === "google" ? "Google" : "your provider";
  return {
    signedInWith: info.privateEmail
      ? `Signed in with ${name} (private email)`
      : info.email
        ? `Signed in with ${name} as ${info.email}`
        : `Signed in with ${name}`,
    separate: info.separateAccount ? SEPARATE_ACCOUNT_TEXT : null,
  };
}

export function AccountScreen() {
  const dispatch = useDispatch();
  const { auth, appVersion } = useSessionContext();
  const navigation = useNavigation();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  useEffect(() => {
    let live = true;
    void auth.accountInfo().then((i) => live && setInfo(i));
    return () => {
      live = false;
    };
  }, [auth]);
  const lines = info ? accountLines(info) : null;
  return (
    <Screen>
      <Heading>Account</Heading>
      <Button label="Close" onPress={() => navigation.goBack()} />
      {lines ? <Body>{lines.signedInWith}</Body> : null}
      {lines?.separate ? <Message kind="notice">{lines.separate}</Message> : null}
      <Body muted>{WEB_NOTE}</Body>
      <Body muted>{`App version ${appVersion}`}</Body>
      <Button label="Sign out" onPress={() => dispatch({ type: "SIGN_OUT" })} />
    </Screen>
  );
}
