import { Component, type ReactNode } from "react";
import { Button, Message } from "../ui/components";
import { ERROR_TEXT } from "./use-resource";

interface Props {
  resetKey: unknown;
  onRetry: () => void;
  children: ReactNode;
}

/**
 * A well-formed response with an unexpected shape (for example a deploy skew) must show the plain
 * error with Retry (AC19), never crash the app. A new `resetKey` (every reload) clears the failure.
 */
export class ViewBoundary extends Component<Props, { failed: boolean; key: unknown }> {
  override state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromProps(props: Props, state: { failed: boolean; key: unknown }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) {
      return (
        <>
          <Message kind="alert">{ERROR_TEXT}</Message>
          <Button label="Retry" onPress={this.props.onRetry} />
        </>
      );
    }
    return this.props.children;
  }
}
