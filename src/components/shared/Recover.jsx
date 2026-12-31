import { Component, Fragment } from 'react';
import { clearStored } from '../../lib/storage.js';

/**
 * If a page can't be shown, this offers to try again, which keeps what's saved, and only then the original sample data,
 * instead of a blank page.
 */
export default class Recover extends Component {
  state = { failed: false, tries: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    // A new key starts the page again from what's saved.
    if (!this.state.failed)
      return <Fragment key={this.state.tries}>{this.props.children}</Fragment>;
    return (
      <main className="recover">
        <h1>Couldn’t load this page</h1>
        <p>
          Something went wrong showing this page. Try again keeps your changes. If it happens again,
          the data saved in this browser may be out of date: reset to restore the sample data, which
          deletes your changes.
        </p>
        <button
          type="button"
          className="button primary"
          onClick={() => this.setState(({ tries }) => ({ failed: false, tries: tries + 1 }))}
        >
          Try again
        </button>{' '}
        <button
          type="button"
          className="button"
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
