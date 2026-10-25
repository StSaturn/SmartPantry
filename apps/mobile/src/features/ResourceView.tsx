import type { ReactNode } from "react";
import { useNavigation } from "@react-navigation/native";
import { RefreshControl, ScrollView, View } from "react-native";
import { Body, Button, Heading, Message } from "../ui/components";
import { ViewBoundary } from "./ViewBoundary";
import { useScreenPadding, usePalette } from "../ui/theme";
import { RECONNECT_HINT, RECONNECT_LABEL } from "../cache/policy";
import { useSessionContext } from "../navigation/session-context";
import { SavedBanner } from "./SavedBanner";
import type { SavedView } from "./use-saved-resource";
import { ERROR_TEXT, OFFLINE_TEXT, type ResourceState } from "./use-resource";

/** Shared frame for the three tabs: heading, Refresh control, pull to refresh, and the state matrix. */
export function ResourceView<T>({
  title,
  loadingText,
  state,
  onReload,
  saved = null,
  savedOnly = false,
  onReconnect,
  exportSlot,
  children,
}: {
  title: string;
  loadingText: string;
  state: ResourceState<T>;
  onReload: () => void;
  /** A saved view replaces the state matrix (Task 013). */
  saved?: SavedView<T> | null;
  /** Offline launch: no API call is made, every refresh control becomes Try to reconnect, no Account button. */
  savedOnly?: boolean;
  onReconnect?: () => void;
  /** Always mounted (survives a reload, which unmounts the children); rendered after the refresh buttons. */
  exportSlot?: ReactNode;
  children: (data: T, isSaved: boolean) => ReactNode;
}) {
  const { saved: service } = useSessionContext();
  const refresh = savedOnly && onReconnect ? onReconnect : onReload;
  const refreshLabel = savedOnly ? RECONNECT_LABEL : "Refresh";
  const p = usePalette();
  const padding = useScreenPadding(false);
  const navigation = useNavigation<{ navigate(name: string): void }>();
  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={padding}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
    >
      <Heading>{title}</Heading>
      {saved ? (
        <>
          <SavedBanner
            savedAt={saved.savedAt}
            now={saved.now}
            when={service.when}
            line={saved.line}
          />
          {savedOnly ? <Body muted>{RECONNECT_HINT}</Body> : null}
        </>
      ) : null}
      {savedOnly ? null : <Button label="Account" onPress={() => navigation.navigate("Account")} />}
      <Button label={refreshLabel} onPress={refresh} busy={state.status === "loading"} />
      {saved && !savedOnly ? <Button label="Retry" onPress={refresh} /> : null}
      {exportSlot}
      {saved ? (
        <ViewBoundary resetKey={saved.data} onRetry={refresh}>
          <Render render={(d: T) => children(d, true)} data={saved.data} />
        </ViewBoundary>
      ) : null}
      {!saved && state.status === "loading" ? <Message kind="status">{loadingText}</Message> : null}
      {!saved && state.status === "failed" ? (
        <View>
          {state.failure.kind === "offline" ? (
            <Message kind="alert">{OFFLINE_TEXT}</Message>
          ) : state.failure.kind === "unknown" || state.failure.kind === "rejected" ? (
            <Message kind="alert">{ERROR_TEXT}</Message>
          ) : null}
          {state.failure.kind === "offline" ||
          state.failure.kind === "unknown" ||
          state.failure.kind === "rejected" ? (
            <Button label={savedOnly ? RECONNECT_LABEL : "Retry"} onPress={refresh} />
          ) : null}
        </View>
      ) : null}
      {!saved && state.status === "ready" ? (
        <ViewBoundary resetKey={state} onRetry={onReload}>
          <Render render={(d: T) => children(d, false)} data={state.data} />
        </ViewBoundary>
      ) : null}
    </ScrollView>
  );
}

export { Body };

/** Calls the view function inside the boundary, so a throw while building rows is caught there. */
function Render<T>({ render, data }: { render: (data: T) => ReactNode; data: T }) {
  return <>{render(data)}</>;
}
