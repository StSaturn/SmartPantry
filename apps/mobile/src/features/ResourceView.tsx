import type { ReactNode } from "react";
import { useNavigation } from "@react-navigation/native";
import { RefreshControl, ScrollView, View } from "react-native";
import { Body, Button, Heading, Message } from "../ui/components";
import { ViewBoundary } from "./ViewBoundary";
import { useScreenPadding, usePalette } from "../ui/theme";
import { ERROR_TEXT, OFFLINE_TEXT, type ResourceState } from "./use-resource";

/** Shared frame for the three tabs: heading, Refresh control, pull to refresh, and the state matrix. */
export function ResourceView<T>({
  title,
  loadingText,
  state,
  onReload,
  children,
}: {
  title: string;
  loadingText: string;
  state: ResourceState<T>;
  onReload: () => void;
  children: (data: T) => ReactNode;
}) {
  const p = usePalette();
  const padding = useScreenPadding(false);
  const navigation = useNavigation<{ navigate(name: string): void }>();
  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={padding}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onReload} />}
    >
      <Heading>{title}</Heading>
      <Button label="Account" onPress={() => navigation.navigate("Account")} />
      <Button label="Refresh" onPress={onReload} busy={state.status === "loading"} />
      {state.status === "loading" ? <Message kind="status">{loadingText}</Message> : null}
      {state.status === "failed" ? (
        <View>
          {state.failure.kind === "offline" ? (
            <Message kind="alert">{OFFLINE_TEXT}</Message>
          ) : state.failure.kind === "unknown" || state.failure.kind === "rejected" ? (
            <Message kind="alert">{ERROR_TEXT}</Message>
          ) : null}
          {state.failure.kind === "offline" ||
          state.failure.kind === "unknown" ||
          state.failure.kind === "rejected" ? (
            <Button label="Retry" onPress={onReload} />
          ) : null}
        </View>
      ) : null}
      {state.status === "ready" ? (
        <ViewBoundary resetKey={state} onRetry={onReload}>
          <Render render={children} data={state.data} />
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
