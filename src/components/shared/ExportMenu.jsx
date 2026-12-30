import { useEffect, useRef, useState } from 'react';
import { copyText } from '../../lib/clipboard.js';
import { saveFile } from '../../lib/saveFile.js';
import { CopyButton, Dialog } from './ui.jsx';

const ICONS = {
  download: 'M10 3v9m-3.5-3.5L10 12l3.5-3.5M4 16h12',
  copy: 'M7 4H5v13h10V4h-2M7 3h6v3H7z',
  markdown: 'M2.5 5h15v10h-15zM5 12V8l2 2.5L9 8v4M13.5 8v4M12 10.5l1.5 1.5 1.5-1.5',
  claude: 'M10 3v14M3 10h14M5 5l10 10M15 5 5 15',
};
const Icon = ({ name }) => (
  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
const LONGEST_LINK = 8000; // characters, once encoded; browsers can refuse longer addresses

/** One place to copy the page, open it in Claude, or download it. `files` is [label, make] pairs. */
export default function ExportMenu({ getMarkdown, files }) {
  const [problem, setProblem] = useState(null);
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (
        event.key === 'Escape' ||
        (event.type === 'pointerdown' && !box.current.contains(event.target))
      )
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const copy = async () => {
    setOpen(false);
    if ((await copyText(getMarkdown())) === false) return setViewing(true);
    setCopied(true);
    return setTimeout(() => setCopied(false), 1800);
  };
  const download = async (make) => {
    setOpen(false);
    try {
      const { filename, blob } = await make();
      setProblem(await saveFile(filename, blob));
    } catch {
      setProblem('Couldn’t create the file. Try another format.');
    }
  };
  /** The page goes in the link, and on the clipboard too, in case Claude opens with an empty box. */
  const openInClaude = () => {
    copyText(questionPrompt(getMarkdown()));
    setOpen(false);
    setNotice(true);
    setTimeout(() => setNotice(false), 8000);
  };
  return (
    <div className="copy-page" ref={box}>
      <button
        type="button"
        className="button"
        aria-expanded={open}
        onClick={() => {
          setProblem(null);
          setOpen(!open);
        }}
      >
        {copied ? 'Copied' : 'Export'}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d={open ? 'M2.5 7.5 6 4l3.5 3.5' : 'M2.5 4.5 6 8l3.5-3.5'} />
        </svg>
      </button>
      {open && (
        <div className="copy-menu">
          {files.map(([label, make]) => (
            <button key={label} type="button" onClick={() => download(make)}>
              <Icon name="download" />
              <span>{label}</span>
            </button>
          ))}
          <button type="button" onClick={copy}>
            <Icon name="copy" />
            <span>
              Copy page<small>As Markdown</small>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setViewing(true);
            }}
          >
            <Icon name="markdown" />
            <span>
              View as Markdown<small>View this page as plain text</small>
            </span>
          </button>
          <a href={chatLink(getMarkdown())} target="_blank" rel="noreferrer" onClick={openInClaude}>
            <Icon name="claude" />
            <span>
              Open in Claude ↗<small>Ask Claude about this page</small>
            </span>
          </a>
        </div>
      )}
      {problem && (
        <p className="copy-notice" role="status">
          {problem}
        </p>
      )}
      {notice && (
        <p className="copy-notice" role="status">
          Claude is opening in a new tab. If the message is empty, paste it. This page is on your
          clipboard.
        </p>
      )}
      {viewing && (
        <Dialog title="This page as Markdown" onClose={() => setViewing(false)}>
          <pre className="page-text">{getMarkdown()}</pre>
          <div className="fields">
            <CopyButton className="button" onCopy={() => copyText(getMarkdown())}>
              Copy
            </CopyButton>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const questionPrompt = (markdown) =>
  `I have questions about this Claude spend page. Read it, tell me in one sentence what it shows, and then ask what I’d like to know. Answer only from these numbers, and say so if they can’t answer something.\n\n${markdown}`;

/** Shortens the page to fit in a link, at the end of a line. */
function chatLink(markdown) {
  const link = (text) => `https://claude.ai/new?q=${encodeURIComponent(text)}`;
  let text = questionPrompt(markdown);
  if (link(text).length <= LONGEST_LINK) return link(text);
  const lines = text.split('\n');
  const ending = '\n\n(This is the start of the page. The full page is on my clipboard.)';
  while (link(lines.join('\n') + ending).length > LONGEST_LINK) lines.pop();
  text = lines.join('\n') + ending;
  return link(text);
}
