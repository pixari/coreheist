import { Component } from 'preact';
import type { ComponentChildren } from 'preact';

interface Props {
  readonly children?: ComponentChildren;
}
interface State {
  readonly error: Error | null;
}

/**
 * The Preact root. For now it only guards the interface: if a component throws, the person sees a
 * short message and a reload button instead of a broken screen. Screens move in here one by one
 * (docs/architecture/client.md, migration steps 3–5).
 */
export class App extends Component<Props, State> {
  override state: State = { error: null };

  override componentDidCatch(error: Error): void {
    console.error(error);
    this.setState({ error });
  }

  override render(): ComponentChildren {
    if (!this.state.error) return this.props.children ?? null;
    return (
      <div role="alert" class="app-error">
        <p>Something went wrong on this screen.</p>
        <button type="button" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
