import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Recover from './components/shared/Recover.jsx';
import './styles/index.css';

const root = createRoot(document.getElementById('root'));
const render = (saved) =>
  root.render(
    <Recover onReset={() => render(null)}>
      <App saved={saved} />
    </Recover>,
  );

// Inside Claude, a page that updates while open hands its state to the new version.
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(render);
else render(hot?.data);
