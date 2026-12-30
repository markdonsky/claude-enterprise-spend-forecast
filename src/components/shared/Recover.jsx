import { Component } from 'react';
import { clearStored } from '../../lib/storage.js';

/** If something saved can't be shown, this offers the original sample data instead of a blank page. */
export default class Recover extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="recover">
        <h1>Couldn’t load this page</h1>
        <p>
          The data saved in this browser may be out of date. Reset to restore the sample data. This
          deletes your changes.
        </p>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            clearStored();
            this.props.onReset();
            this.setState({ failed: false });
          }}
        >
          Reset
        </button>
      </main>
    );
  }
}
